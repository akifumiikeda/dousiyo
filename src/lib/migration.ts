/**
 * localStorage スキーマ移行（変形徒手対応 v1 → v2）
 *
 * v1: patients 行に consent_date / expiry_date / status が直付け（種類概念なし）
 * v2: 期限・同意日・ステータスを施術種類ごとの consents に分離
 *
 * 方針:
 *  - 既存レコードはすべて施術種類「マッサージ」として移行する。
 *  - 同意日・期限日・患者情報は一切変更しない（移行前後で完全一致）。
 *  - 冪等（何度実行しても重複や破壊が起きない）。
 *  - 移行前に生スナップショットを自動バックアップする。
 */
import type { Patient, Consent, ConsentHistory, PatientStatus } from '../types'

export const LS_PATIENTS = 'dousiyo_patients'
export const LS_CONSENTS = 'dousiyo_consents'
export const LS_HISTORIES = 'dousiyo_histories'
export const LS_SCHEMA_VERSION = 'dousiyo_schema_version'
export const LS_BACKUP_PRE_V2 = 'dousiyo_backup_pre_v2'

export const CURRENT_SCHEMA_VERSION = 2

// v1 の患者行（移行元）
interface LegacyPatient {
  id: string
  name: string
  doctor_name: string
  consent_date: string
  expiry_date: string
  status: PatientStatus
  memo: string
  created_at: string
  updated_at: string
}
interface LegacyHistory {
  id: string
  patient_id: string
  consent_date: string
  expiry_date: string
  created_at: string
}

function read<T>(key: string): T[] {
  const raw = localStorage.getItem(key)
  if (!raw) return []
  try {
    return JSON.parse(raw) as T[]
  } catch {
    return []
  }
}

function getVersion(): number {
  const v = localStorage.getItem(LS_SCHEMA_VERSION)
  return v ? Number(v) : 1 // 未設定 = v1（移行前）
}

export interface MigrationResult {
  migrated: boolean
  reason: string
  patientCount: number
  consentCount: number
  historyCount: number
}

/**
 * 必要なら v1 → v2 移行を実行。冪等。
 * localStorage 利用時、読み書きの前に毎回呼んでよい。
 */
export function migrateLocalStorageIfNeeded(): MigrationResult {
  if (getVersion() >= CURRENT_SCHEMA_VERSION) {
    return {
      migrated: false,
      reason: 'already_migrated',
      patientCount: read<Patient>(LS_PATIENTS).length,
      consentCount: read<Consent>(LS_CONSENTS).length,
      historyCount: read<ConsentHistory>(LS_HISTORIES).length,
    }
  }

  // ── 1. 移行前バックアップ（未取得の場合のみ）──────────
  backupPreV2()

  // ── 2. 移行 ──────────────────────────────────────
  const legacyPatients = read<LegacyPatient>(LS_PATIENTS)
  const legacyHistories = read<LegacyHistory>(LS_HISTORIES)

  // 冪等: 既に一部移行済みの可能性に備え、現在の consents をベースにする
  const existingConsents = read<Consent>(LS_CONSENTS)
  const hasMassageConsent = new Set(
    existingConsents
      .filter((c) => c.treatment_type === 'massage')
      .map((c) => c.patient_id)
  )

  const newPatients: Patient[] = []
  const newConsents: Consent[] = [...existingConsents]

  for (const lp of legacyPatients) {
    // 患者行から期限・同意日・ステータスを除去
    newPatients.push({
      id: lp.id,
      name: lp.name,
      doctor_name: lp.doctor_name,
      memo: lp.memo ?? '',
      created_at: lp.created_at,
      updated_at: lp.updated_at,
    })

    // マッサージ同意を作成（同意日・期限日・ステータスをそのまま保持）
    if (!hasMassageConsent.has(lp.id)) {
      newConsents.push({
        id: crypto.randomUUID(),
        patient_id: lp.id,
        treatment_type: 'massage',
        consent_date: lp.consent_date,
        expiry_date: lp.expiry_date, // 一切変更しない
        status: lp.status ?? 'pending',
        created_at: lp.created_at,
        updated_at: lp.updated_at,
      })
      hasMassageConsent.add(lp.id)
    }
  }

  // 履歴に treatment_type='massage' を付与
  const newHistories: ConsentHistory[] = legacyHistories.map((h) => ({
    id: h.id,
    patient_id: h.patient_id,
    treatment_type: 'massage',
    consent_date: h.consent_date,
    expiry_date: h.expiry_date,
    created_at: h.created_at,
  }))

  // ── 3. 書き戻し ─────────────────────────────────
  localStorage.setItem(LS_PATIENTS, JSON.stringify(newPatients))
  localStorage.setItem(LS_CONSENTS, JSON.stringify(newConsents))
  localStorage.setItem(LS_HISTORIES, JSON.stringify(newHistories))
  localStorage.setItem(LS_SCHEMA_VERSION, String(CURRENT_SCHEMA_VERSION))

  return {
    migrated: true,
    reason: 'v1_to_v2',
    patientCount: newPatients.length,
    consentCount: newConsents.length,
    historyCount: newHistories.length,
  }
}

// ─────────────────────────────────────────────
// 移行前バックアップ（生スナップショット）
// ─────────────────────────────────────────────
export function backupPreV2(): void {
  if (localStorage.getItem(LS_BACKUP_PRE_V2)) return // 冪等: 既にあれば上書きしない
  const snapshot = {
    schema_version: 1,
    backed_up_at: new Date().toISOString(),
    patients: read<LegacyPatient>(LS_PATIENTS),
    histories: read<LegacyHistory>(LS_HISTORIES),
  }
  localStorage.setItem(LS_BACKUP_PRE_V2, JSON.stringify(snapshot))
}

export function getPreV2Backup(): {
  schema_version: number
  backed_up_at: string
  patients: LegacyPatient[]
  histories: LegacyHistory[]
} | null {
  const raw = localStorage.getItem(LS_BACKUP_PRE_V2)
  return raw ? JSON.parse(raw) : null
}

// ─────────────────────────────────────────────
// JSON エクスポート（バックアップ手段）
// ─────────────────────────────────────────────
export function exportBackupJSON(): string {
  const payload = {
    app: 'dousiyo',
    schema_version: getVersion(),
    exported_at: new Date().toISOString(),
    patients: read<Patient>(LS_PATIENTS),
    consents: read<Consent>(LS_CONSENTS),
    histories: read<ConsentHistory>(LS_HISTORIES),
  }
  return JSON.stringify(payload, null, 2)
}

/** ブラウザでバックアップJSONをダウンロードさせる */
export function downloadBackupJSON(): void {
  const json = exportBackupJSON()
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  a.href = url
  a.download = `dousiyo-backup-${stamp}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// ─────────────────────────────────────────────
// 移行検証（前後で患者数・件数・各期限日が一致するか）
// ─────────────────────────────────────────────
export interface VerifyReport {
  ok: boolean
  legacyPatientCount: number
  currentPatientCount: number
  legacyHistoryCount: number
  currentHistoryCount: number
  massageConsentCount: number
  expiryMismatches: { patient_id: string; before: string; after: string | null }[]
  consentDateMismatches: { patient_id: string; before: string; after: string | null }[]
  notes: string[]
}

/**
 * 移行前バックアップと現在の consents を突き合わせて検証する。
 * ブラウザのコンソールで verifyLocalMigration() を実行して使う。
 */
export function verifyLocalMigration(): VerifyReport {
  const backup = getPreV2Backup()
  const notes: string[] = []
  const currentPatients = read<Patient>(LS_PATIENTS)
  const currentConsents = read<Consent>(LS_CONSENTS)
  const currentHistories = read<ConsentHistory>(LS_HISTORIES)
  const massageConsents = currentConsents.filter((c) => c.treatment_type === 'massage')

  if (!backup) {
    notes.push('移行前バックアップが見つかりません（新規インストール、または移行前スナップショット未取得）')
    return {
      ok: false,
      legacyPatientCount: 0,
      currentPatientCount: currentPatients.length,
      legacyHistoryCount: 0,
      currentHistoryCount: currentHistories.length,
      massageConsentCount: massageConsents.length,
      expiryMismatches: [],
      consentDateMismatches: [],
      notes,
    }
  }

  const expiryMismatches: VerifyReport['expiryMismatches'] = []
  const consentDateMismatches: VerifyReport['consentDateMismatches'] = []

  for (const lp of backup.patients) {
    const massage = massageConsents.find((c) => c.patient_id === lp.id) ?? null
    if (!massage) {
      expiryMismatches.push({ patient_id: lp.id, before: lp.expiry_date, after: null })
      consentDateMismatches.push({ patient_id: lp.id, before: lp.consent_date, after: null })
      continue
    }
    if (massage.expiry_date !== lp.expiry_date) {
      expiryMismatches.push({ patient_id: lp.id, before: lp.expiry_date, after: massage.expiry_date })
    }
    if (massage.consent_date !== lp.consent_date) {
      consentDateMismatches.push({ patient_id: lp.id, before: lp.consent_date, after: massage.consent_date })
    }
  }

  const patientCountOk = backup.patients.length === currentPatients.length
  const massageCountOk = backup.patients.length === massageConsents.length
  const historyCountOk = backup.histories.length === currentHistories.length

  if (!patientCountOk) notes.push(`患者数が不一致: ${backup.patients.length} → ${currentPatients.length}`)
  if (!massageCountOk) notes.push(`マッサージ同意数が旧患者数と不一致: ${backup.patients.length} → ${massageConsents.length}`)
  if (!historyCountOk) notes.push(`履歴件数が不一致: ${backup.histories.length} → ${currentHistories.length}`)

  const ok =
    patientCountOk &&
    massageCountOk &&
    historyCountOk &&
    expiryMismatches.length === 0 &&
    consentDateMismatches.length === 0

  if (ok) notes.push('✅ 移行前後で患者数・同意書件数・各期限日・同意日が完全一致')

  return {
    ok,
    legacyPatientCount: backup.patients.length,
    currentPatientCount: currentPatients.length,
    legacyHistoryCount: backup.histories.length,
    currentHistoryCount: currentHistories.length,
    massageConsentCount: massageConsents.length,
    expiryMismatches,
    consentDateMismatches,
    notes,
  }
}
