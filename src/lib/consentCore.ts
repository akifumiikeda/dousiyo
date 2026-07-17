/**
 * 同意登録・再同意のコアロジック（純粋関数）
 *
 * localStorage / Supabase どちらのアダプタからも同じ規則で
 * 呼べるよう、副作用（DB・時計・UUID採番）を Clock 経由で注入する。
 * これによりストレージ非依存でユニットテストできる。
 *
 * ── ルール ─────────────────────────────────
 * - 患者 × 施術種類ごとに Consent は 1 レコード（現在有効な同意）。
 * - 登録時、選択された種類ごとに期限レコードを作成/更新する。
 * - 同種の同意が既にあれば「新しい同意日」で期限を再計算して更新し、
 *   ステータスを 'pending' に戻す（再同意）。
 * - 種類ごとに履歴（ConsentHistory）を追記する。
 */
import type { Consent, ConsentHistory, TreatmentType } from '../types'
import { calculateExpiryForType } from './consentDate'

export interface Clock {
  now(): string
  uuid(): string
}

export const defaultClock: Clock = {
  now: () => new Date().toISOString(),
  uuid: () => crypto.randomUUID(),
}

export interface RegisterParams {
  patientId: string
  treatmentTypes: TreatmentType[]
  consentDate: string // YYYY-MM-DD
}

export interface UpsertResult {
  consents: Consent[]
  histories: ConsentHistory[]
  /** 今回作成/更新された同意（UI通知用） */
  affected: Consent[]
}

/**
 * 選択された施術種類ごとに、患者の同意を upsert する。
 * 入力配列は変更せず、新しい配列を返す（イミュータブル）。
 */
export function upsertConsents(
  consents: Consent[],
  histories: ConsentHistory[],
  params: RegisterParams,
  clock: Clock = defaultClock
): UpsertResult {
  const { patientId, treatmentTypes, consentDate } = params

  // 重複種類を除去（同じ種類が2回チェックされても1レコード）
  const types = Array.from(new Set(treatmentTypes))

  const nextConsents = [...consents]
  const nextHistories = [...histories]
  const affected: Consent[] = []
  const now = clock.now()

  for (const type of types) {
    const expiry = calculateExpiryForType(consentDate, type)
    const idx = nextConsents.findIndex(
      (c) => c.patient_id === patientId && c.treatment_type === type
    )

    let consent: Consent
    if (idx === -1) {
      // 新規
      consent = {
        id: clock.uuid(),
        patient_id: patientId,
        treatment_type: type,
        consent_date: consentDate,
        expiry_date: expiry,
        status: 'pending',
        created_at: now,
        updated_at: now,
      }
      nextConsents.push(consent)
    } else {
      // 既存を新しい同意日で更新（再同意）
      consent = {
        ...nextConsents[idx],
        consent_date: consentDate,
        expiry_date: expiry,
        status: 'pending',
        updated_at: now,
      }
      nextConsents[idx] = consent
    }
    affected.push(consent)

    nextHistories.push({
      id: clock.uuid(),
      patient_id: patientId,
      treatment_type: type,
      consent_date: consentDate,
      expiry_date: expiry,
      created_at: now,
    })
  }

  return { consents: nextConsents, histories: nextHistories, affected }
}

/**
 * 変形徒手のみ選択（マッサージ無し）を警告すべきか。
 * 登録自体はブロックしない（警告のみ）。
 */
export function shouldWarnManualWithoutMassage(
  treatmentTypes: TreatmentType[]
): boolean {
  return (
    treatmentTypes.includes('manual_therapy') &&
    !treatmentTypes.includes('massage')
  )
}

export const MANUAL_WITHOUT_MASSAGE_WARNING =
  '変形徒手矯正術はマッサージ同意が併せて必要です'
