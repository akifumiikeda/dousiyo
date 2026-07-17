-- ============================================================
-- Migration 002: 変形徒手矯正術対応（施術種類ごとの期限管理）
-- 実行環境: Supabase SQL Editor または supabase db push
-- 冪等性: 何度実行しても安全（IF NOT EXISTS / WHERE NOT EXISTS）
-- 非破壊: patients の旧カラム(consent_date/expiry_date/status)は削除しない
--          → ロールバック可能・再実行安全
--
-- ⚠️ 実行前に必ずバックアップを取ること（backup 手順は README_MIGRATION.md 参照）
-- ============================================================

BEGIN;

-- ============================================================
-- 1. consents テーブル（患者 × 施術種類ごとに1レコード）
-- ============================================================
CREATE TABLE IF NOT EXISTS public.consents (
  id             UUID        NOT NULL DEFAULT gen_random_uuid(),
  patient_id     UUID        NOT NULL,
  treatment_type TEXT        NOT NULL,
  consent_date   DATE        NOT NULL,
  expiry_date    DATE        NOT NULL,
  status         TEXT        NOT NULL DEFAULT 'pending',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT consents_pkey PRIMARY KEY (id),
  CONSTRAINT consents_patient_fk FOREIGN KEY (patient_id)
    REFERENCES public.patients (id) ON DELETE CASCADE,
  CONSTRAINT consents_treatment_type_check CHECK (
    treatment_type IN ('massage', 'manual_therapy')
  ),
  CONSTRAINT consents_status_check CHECK (
    status IN ('pending', 'doctor_asked', 'waiting_docs', 'completed')
  ),
  CONSTRAINT consents_expiry_after_consent CHECK (expiry_date >= consent_date),
  -- 患者 × 施術種類は1レコードに限定（現在有効な同意）
  CONSTRAINT consents_patient_type_unique UNIQUE (patient_id, treatment_type)
);

COMMENT ON TABLE  public.consents                IS '施術種類ごとの同意（患者×種類で1レコード）';
COMMENT ON COLUMN public.consents.treatment_type IS 'massage=マッサージ(6ヶ月) / manual_therapy=変形徒手矯正術(1ヶ月)';
COMMENT ON COLUMN public.consents.expiry_date    IS '有効期限（アプリ側で種類別ルールで計算して保存）';

CREATE INDEX IF NOT EXISTS idx_consents_patient_id     ON public.consents (patient_id);
CREATE INDEX IF NOT EXISTS idx_consents_expiry_date    ON public.consents (expiry_date ASC);
CREATE INDEX IF NOT EXISTS idx_consents_type_expiry    ON public.consents (treatment_type, expiry_date ASC);

-- updated_at 自動更新（001 で作成済みの set_updated_at() を再利用）
DROP TRIGGER IF EXISTS trg_consents_updated_at ON public.consents;
CREATE TRIGGER trg_consents_updated_at
  BEFORE UPDATE ON public.consents
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- RLS（001 と同じ方針: 認証なし運用のため全操作許可）
ALTER TABLE public.consents ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'consents'
      AND policyname = 'consents_open_access'
  ) THEN
    CREATE POLICY consents_open_access ON public.consents
      FOR ALL TO anon, authenticated
      USING (true) WITH CHECK (true);
  END IF;
END;
$$;

-- ============================================================
-- 2. consent_histories に treatment_type 列を追加
--    既存履歴は 'massage' として扱う
-- ============================================================
ALTER TABLE public.consent_histories
  ADD COLUMN IF NOT EXISTS treatment_type TEXT NOT NULL DEFAULT 'massage';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.constraint_column_usage
    WHERE constraint_name = 'consent_histories_treatment_type_check'
  ) THEN
    ALTER TABLE public.consent_histories
      ADD CONSTRAINT consent_histories_treatment_type_check
      CHECK (treatment_type IN ('massage', 'manual_therapy'));
  END IF;
END;
$$;

-- ============================================================
-- 3. データ移行: 既存 patients を「マッサージ」consent として複製
--    - 同意日・期限日・ステータスは patients の値をそのまま保持（無変更）
--    - 冪等: 既にマッサージ consent がある患者はスキップ
-- ============================================================
INSERT INTO public.consents
  (patient_id, treatment_type, consent_date, expiry_date, status, created_at, updated_at)
SELECT
  p.id, 'massage', p.consent_date, p.expiry_date, p.status, p.created_at, p.updated_at
FROM public.patients p
WHERE NOT EXISTS (
  SELECT 1 FROM public.consents c
  WHERE c.patient_id = p.id AND c.treatment_type = 'massage'
);

-- ============================================================
-- 3b. patients の旧カラムを NULL 許容に緩和
--     移行後、患者は氏名・医師名・メモのみを持つ。新規患者登録では
--     consent_date/expiry_date を渡さないため NOT NULL を外す。
--     （非破壊: カラム自体は残しロールバック可能。DROP NOT NULL は冪等）
-- ============================================================
ALTER TABLE public.patients ALTER COLUMN consent_date DROP NOT NULL;
ALTER TABLE public.patients ALTER COLUMN expiry_date  DROP NOT NULL;

COMMIT;

-- ============================================================
-- 4. 移行検証（COMMIT 後に実行して目視確認）
--    3つのクエリがすべて「一致/0件」であること。
-- ============================================================

-- (a) 患者数 = マッサージ同意数（全患者が移行済み）
SELECT
  (SELECT count(*) FROM public.patients)                                       AS patient_count,
  (SELECT count(*) FROM public.consents WHERE treatment_type = 'massage')      AS massage_consent_count,
  (SELECT count(*) FROM public.patients)
    = (SELECT count(*) FROM public.consents WHERE treatment_type = 'massage')  AS counts_match;

-- (b) 期限日・同意日が1件でも食い違っていないか（0件が正常）
SELECT p.id, p.name, p.consent_date, c.consent_date AS c_consent, p.expiry_date, c.expiry_date AS c_expiry
FROM public.patients p
JOIN public.consents c ON c.patient_id = p.id AND c.treatment_type = 'massage'
WHERE p.consent_date <> c.consent_date
   OR p.expiry_date  <> c.expiry_date;

-- (c) マッサージ consent を持たない患者（0件が正常）
SELECT p.id, p.name
FROM public.patients p
WHERE NOT EXISTS (
  SELECT 1 FROM public.consents c
  WHERE c.patient_id = p.id AND c.treatment_type = 'massage'
);
