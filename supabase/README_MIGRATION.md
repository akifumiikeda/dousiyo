# 変形徒手矯正術対応 マイグレーション手順（v1 → v2）

期限・同意日・ステータスを患者行から切り離し、施術種類ごとの `consents`
（マッサージ／変形徒手矯正術）で管理する構成へ移行する。

**既存レコードはすべて施術種類「マッサージ」として移行する。同意日・期限日・
患者情報は一切変更しない。移行は冪等・非破壊。**

このアプリは Supabase / localStorage の2系統で動作する。**利用中の系統に対応する
手順のみ**実施すればよい。稼働系統は環境変数 `VITE_SUPABASE_URL` /
`VITE_SUPABASE_ANON_KEY` の有無で決まる（設定あり=Supabase / なし=localStorage）。

---

## A. Supabase（サーバーDB）を使っている場合

### 1. バックアップ（ダンプ）

いずれか一方でよい。

**方法1: pg_dump（推奨・完全ダンプ）**
```bash
# 接続文字列は Supabase Dashboard → Project Settings → Database → Connection string
pg_dump "postgresql://postgres:[PASSWORD]@db.[REF].supabase.co:5432/postgres" \
  --schema=public --no-owner --no-privileges \
  -f backup_pre_v2_$(date +%Y%m%d_%H%M%S).sql
```

**方法2: SQL Editor でテーブル退避（ダンプが使えない環境向け）**
```sql
CREATE TABLE public.patients_backup_pre_v2          AS TABLE public.patients;
CREATE TABLE public.consent_histories_backup_pre_v2 AS TABLE public.consent_histories;
-- 件数控え
SELECT count(*) AS patients FROM public.patients;
SELECT count(*) AS histories FROM public.consent_histories;
```

### 2. 移行実行
Supabase SQL Editor に `migrations/002_treatment_types.sql` を貼り付けて実行
（または `supabase db push`）。冪等なので再実行しても安全。

### 3. 検証
`002_treatment_types.sql` 末尾の検証クエリ (a)(b)(c) が自動で走る（SQL Editor では
最後の結果が表示される）。個別に確認するには以下を実行:

```sql
-- (a) 患者数 = マッサージ同意数 → counts_match が true
SELECT
  (SELECT count(*) FROM patients) AS patient_count,
  (SELECT count(*) FROM consents WHERE treatment_type='massage') AS massage_count,
  (SELECT count(*) FROM patients) = (SELECT count(*) FROM consents WHERE treatment_type='massage') AS ok;

-- (b) 期限日・同意日の食い違い → 0件が正常
SELECT p.id, p.name, p.consent_date, c.consent_date, p.expiry_date, c.expiry_date
FROM patients p JOIN consents c ON c.patient_id=p.id AND c.treatment_type='massage'
WHERE p.consent_date<>c.consent_date OR p.expiry_date<>c.expiry_date;

-- (c) マッサージ同意が無い患者 → 0件が正常
SELECT p.id, p.name FROM patients p
WHERE NOT EXISTS (SELECT 1 FROM consents c WHERE c.patient_id=p.id AND c.treatment_type='massage');
```

**合格条件**: (a) が `true`、(b)(c) が **0件**。

### 4. ロールバック（必要時）
`patients` の旧カラム（consent_date/expiry_date/status）は削除していないため、
`consents` テーブルを DROP すれば移行前の状態に戻る:
```sql
DROP TABLE IF EXISTS public.consents;
ALTER TABLE public.consent_histories DROP COLUMN IF EXISTS treatment_type;
```

---

## B. localStorage（ブラウザ側ストレージ）を使っている場合

移行はアプリ起動時に自動実行される（`src/main.tsx` → `migrateLocalStorageIfNeeded()`）。
冪等・非破壊で、**移行前の生スナップショットを自動でバックアップ**する
（キー `dousiyo_backup_pre_v2`）。

### 1. バックアップ（JSONエクスポート）
アプリの **新規登録画面フッターの「バックアップをダウンロード」** ボタン、または
ブラウザのコンソールで:
```js
// 現在のデータを JSON ダウンロード
import('/src/lib/migration.ts').then(m => m.downloadBackupJSON())
```
移行前の自動スナップショットはコンソールで確認可能:
```js
JSON.parse(localStorage.getItem('dousiyo_backup_pre_v2'))
```

### 2. 検証
ブラウザのコンソールで:
```js
// 移行前後で 患者数・同意書件数・各期限日・同意日 が一致するか検証
import('/src/lib/migration.ts').then(m => console.log(m.verifyLocalMigration()))
```
返り値 `ok: true`、`expiryMismatches` / `consentDateMismatches` が空配列なら合格。
`notes` に「✅ 移行前後で…完全一致」と表示される。

### 3. ロールバック（必要時）
```js
const b = JSON.parse(localStorage.getItem('dousiyo_backup_pre_v2'))
localStorage.setItem('dousiyo_patients', JSON.stringify(b.patients))
localStorage.setItem('dousiyo_histories', JSON.stringify(b.histories))
localStorage.removeItem('dousiyo_consents')
localStorage.removeItem('dousiyo_schema_version')
```

---

## 検証の合格基準（両系統共通）
- 患者数：移行前 = 移行後
- 同意書件数：移行後のマッサージ同意数 = 移行前の患者数
- 各期限日・同意日：移行前後で **1日も変わらない**
