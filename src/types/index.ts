// ─────────────────────────────────────────────
// ステータス（施術種類ごとの更新ワークフロー）
// ─────────────────────────────────────────────
export type PatientStatus =
  | 'pending'        // 未対応
  | 'doctor_asked'   // 医師依頼済み
  | 'waiting_docs'   // 書類回収待ち
  | 'completed'      // 更新完了

export const STATUS_LABELS: Record<PatientStatus, string> = {
  pending: '未対応',
  doctor_asked: '医師依頼済み',
  waiting_docs: '書類回収待ち',
  completed: '更新完了',
}

export const STATUS_ORDER: PatientStatus[] = [
  'pending',
  'doctor_asked',
  'waiting_docs',
  'completed',
]

// ─────────────────────────────────────────────
// 施術種類
// ─────────────────────────────────────────────
export type TreatmentType =
  | 'massage'         // マッサージ（同意 6ヶ月ルール）
  | 'manual_therapy'  // 変形徒手矯正術（起算日から厳密1ヶ月）

export const TREATMENT_TYPES: TreatmentType[] = ['massage', 'manual_therapy']

/** 正式名称 */
export const TREATMENT_LABELS: Record<TreatmentType, string> = {
  massage: 'マッサージ',
  manual_therapy: '変形徒手矯正術',
}

/** バッジ・一覧用の短縮名 */
export const TREATMENT_SHORT_LABELS: Record<TreatmentType, string> = {
  massage: 'マッサージ',
  manual_therapy: '変形徒手',
}

/** 期限管理サイクル（月数）。UI 説明用。 */
export const TREATMENT_CYCLE_LABELS: Record<TreatmentType, string> = {
  massage: '6ヶ月',
  manual_therapy: '1ヶ月',
}

// ─────────────────────────────────────────────
// エンティティ
//
// 期限・同意日・ステータスは「患者」ではなく
// 「施術種類ごとの同意（Consent）」が持つ。
// 同一患者がマッサージ同意と変形徒手同意を並行して持てる。
// ─────────────────────────────────────────────
export interface Patient {
  id: string
  name: string
  doctor_name: string
  memo: string
  created_at: string
  updated_at: string
}

/** 患者 × 施術種類ごとに 1 レコード（現在有効な同意） */
export interface Consent {
  id: string
  patient_id: string
  treatment_type: TreatmentType
  consent_date: string   // YYYY-MM-DD（起算日）
  expiry_date: string    // YYYY-MM-DD
  status: PatientStatus
  created_at: string
  updated_at: string
}

/** 同意の更新履歴（種類ごとに追記） */
export interface ConsentHistory {
  id: string
  patient_id: string
  treatment_type: TreatmentType
  consent_date: string
  expiry_date: string
  created_at: string
}

/** 患者＋その全同意（詳細画面などで利用） */
export interface PatientWithConsents extends Patient {
  consents: Consent[]
}

/** 同意＋患者情報（一覧・ダッシュボードで利用） */
export interface ConsentView extends Consent {
  patient: Patient
}

// ─────────────────────────────────────────────
// 期限までの日数・緊急度
// ─────────────────────────────────────────────
export type UrgencyLevel = 'expired' | 'within7' | 'within30' | 'safe'

export function getUrgencyLevel(expiryDate: string): UrgencyLevel {
  const diffDays = getDaysUntilExpiry(expiryDate)
  if (diffDays < 0) return 'expired'
  if (diffDays <= 7) return 'within7'
  if (diffDays <= 30) return 'within30'
  return 'safe'
}

export function getDaysUntilExpiry(expiryDate: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const expiry = new Date(expiryDate)
  expiry.setHours(0, 0, 0, 0)
  return Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
}

// ─────────────────────────────────────────────
// 変形徒手の再同意アラート
//
// 月次サイクルのため「14日前 / 7日前 / 当日」で通知する。
// ダッシュボードの「再同意が必要な変形徒手」枠は 14日以内
// （期限切れ含む）を対象にする。
// ─────────────────────────────────────────────
export type ManualAlertLevel = 'expired' | 'due' | 'within7' | 'within14' | null

export function getManualAlertLevel(expiryDate: string): ManualAlertLevel {
  const days = getDaysUntilExpiry(expiryDate)
  if (days < 0) return 'expired'
  if (days === 0) return 'due'      // 期限当日
  if (days <= 7) return 'within7'   // 7日前
  if (days <= 14) return 'within14' // 14日前
  return null
}

/** 変形徒手の再同意対象か（14日以内・期限切れ含む） */
export function isManualReconsentNeeded(expiryDate: string): boolean {
  return getDaysUntilExpiry(expiryDate) <= 14
}
