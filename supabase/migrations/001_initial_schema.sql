-- ============================================================
-- Migration 001: 初期スキーマ
-- 実行環境: Supabase SQL Editor または supabase db push
-- 冪等性: 何度実行しても安全（IF NOT EXISTS / OR REPLACE）
-- ============================================================

-- ============================================================
-- patients テーブル
-- ============================================================

CREATE TABLE IF NOT EXISTS public.patients (
  id           UUID        NOT NULL DEFAULT gen_random_uuid(),
  name         TEXT        NOT NULL,
  doctor_name  TEXT        NOT NULL,
  consent_date DATE        NOT NULL,
  expiry_date  DATE        NOT NULL,
  status       TEXT        NOT NULL DEFAULT 'pending',
  memo         TEXT        NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT patients_pkey PRIMARY KEY (id),
  CONSTRAINT patients_status_check CHECK (
    status IN ('pending', 'doctor_asked', 'waiting_docs', 'completed')
  ),
  -- アプリ側で計算した expiry_date の整合性チェック
  -- consent_date より後であることを保証する
  CONSTRAINT patients_expiry_after_consent CHECK (expiry_date > consent_date)
);

COMMENT ON TABLE  public.patients               IS '訪問マッサージ患者の同意書管理';
COMMENT ON COLUMN public.patients.consent_date  IS '同意日（医師同意書の署名日）';
COMMENT ON COLUMN public.patients.expiry_date   IS '有効期限（アプリ側で計算して保存）';
COMMENT ON COLUMN public.patients.status        IS 'pending=未対応 / doctor_asked=医師依頼済み / waiting_docs=書類回収待ち / completed=更新完了';

-- ============================================================
-- consent_histories テーブル（更新履歴）
-- ============================================================

CREATE TABLE IF NOT EXISTS public.consent_histories (
  id           UUID        NOT NULL DEFAULT gen_random_uuid(),
  patient_id   UUID        NOT NULL,
  consent_date DATE        NOT NULL,
  expiry_date  DATE        NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT consent_histories_pkey       PRIMARY KEY (id),
  CONSTRAINT consent_histories_patient_fk FOREIGN KEY (patient_id)
    REFERENCES public.patients (id) ON DELETE CASCADE
);

COMMENT ON TABLE public.consent_histories IS '同意書の更新履歴（患者削除時に連鎖削除）';

-- ============================================================
-- インデックス
-- ============================================================

-- 期限切れ・期限間近の絞り込みで毎回使うカラム
CREATE INDEX IF NOT EXISTS idx_patients_expiry_date
  ON public.patients (expiry_date ASC);

-- ステータスフィルタ用
CREATE INDEX IF NOT EXISTS idx_patients_status
  ON public.patients (status);

-- 月次一覧: 期限の年月で絞る（to_char(expiry_date, 'YYYY-MM') のような用途）
CREATE INDEX IF NOT EXISTS idx_patients_expiry_yearmonth
  ON public.patients ( date_trunc('month', expiry_date) );

-- 履歴の患者別取得
CREATE INDEX IF NOT EXISTS idx_consent_histories_patient_id
  ON public.consent_histories (patient_id);

-- ============================================================
-- updated_at 自動更新トリガー
-- ============================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 既存トリガーを削除してから再作成（冪等）
DROP TRIGGER IF EXISTS trg_patients_updated_at ON public.patients;

CREATE TRIGGER trg_patients_updated_at
  BEFORE UPDATE ON public.patients
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- Row Level Security
--
-- このアプリは認証なし運用（スコープ外）のため、
-- anon キーで全操作を許可する。
--
-- 代わりにネットワーク層でアクセス制限を行うこと:
--   Supabase Dashboard → Settings → Network → Allowed IP ranges
--   に業務端末のIPアドレスのみ許可することを強く推奨する。
-- ============================================================

ALTER TABLE public.patients          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_histories ENABLE ROW LEVEL SECURITY;

-- anon・authenticated ロールに全操作を許可
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'patients'
      AND policyname = 'patients_open_access'
  ) THEN
    CREATE POLICY patients_open_access ON public.patients
      FOR ALL TO anon, authenticated
      USING (true)
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'consent_histories'
      AND policyname = 'consent_histories_open_access'
  ) THEN
    CREATE POLICY consent_histories_open_access ON public.consent_histories
      FOR ALL TO anon, authenticated
      USING (true)
      WITH CHECK (true);
  END IF;
END;
$$;
