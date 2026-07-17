import { Patient, Consent } from '../types'
import {
  LS_PATIENTS,
  LS_CONSENTS,
  LS_SCHEMA_VERSION,
  CURRENT_SCHEMA_VERSION,
} from '../lib/migration'

const now = new Date().toISOString()

/**
 * ダミーデータ（v2: 施術種類対応）
 * 初回起動時に localStorage が空の場合に投入する。
 */
const DUMMY_PATIENTS: Patient[] = [
  { id: 'dummy-1', name: '田中 花子',   doctor_name: '山田医師', memo: '',           created_at: now, updated_at: now },
  { id: 'dummy-2', name: '佐藤 一郎',   doctor_name: '鈴木医師', memo: '次回訪問時に確認', created_at: now, updated_at: now },
  { id: 'dummy-3', name: '鈴木 幸子',   doctor_name: '山田医師', memo: '',           created_at: now, updated_at: now },
  { id: 'dummy-4', name: '高橋 正男',   doctor_name: '田中医師', memo: '変形徒手も併施', created_at: now, updated_at: now },
  { id: 'dummy-5', name: '伊藤 まさ子', doctor_name: '田中医師', memo: '',           created_at: now, updated_at: now },
]

const DUMMY_CONSENTS: Consent[] = [
  { id: 'dc-1', patient_id: 'dummy-1', treatment_type: 'massage',        consent_date: '2026-03-10', expiry_date: '2026-08-31', status: 'pending',      created_at: now, updated_at: now },
  { id: 'dc-2', patient_id: 'dummy-2', treatment_type: 'massage',        consent_date: '2025-10-20', expiry_date: '2026-04-30', status: 'doctor_asked', created_at: now, updated_at: now },
  { id: 'dc-3', patient_id: 'dummy-3', treatment_type: 'massage',        consent_date: '2025-10-05', expiry_date: '2026-03-31', status: 'waiting_docs', created_at: now, updated_at: now },
  { id: 'dc-4', patient_id: 'dummy-4', treatment_type: 'massage',        consent_date: '2026-07-05', expiry_date: '2026-12-31', status: 'pending',      created_at: now, updated_at: now },
  { id: 'dc-5', patient_id: 'dummy-4', treatment_type: 'manual_therapy', consent_date: '2026-07-05', expiry_date: '2026-08-04', status: 'pending',      created_at: now, updated_at: now },
  { id: 'dc-6', patient_id: 'dummy-5', treatment_type: 'massage',        consent_date: '2025-11-01', expiry_date: '2026-04-30', status: 'pending',      created_at: now, updated_at: now },
]

const INITIALIZED_KEY = 'dousiyo_initialized'

export function initializeDummyData(): void {
  if (localStorage.getItem(INITIALIZED_KEY)) return
  localStorage.setItem(LS_PATIENTS, JSON.stringify(DUMMY_PATIENTS))
  localStorage.setItem(LS_CONSENTS, JSON.stringify(DUMMY_CONSENTS))
  // 新スキーマで投入するので移行は不要
  localStorage.setItem(LS_SCHEMA_VERSION, String(CURRENT_SCHEMA_VERSION))
  localStorage.setItem(INITIALIZED_KEY, 'true')
}
