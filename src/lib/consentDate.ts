import type { TreatmentType } from '../types'

/**
 * 医師同意書の有効期限計算
 *
 * ── マッサージ（現行ルール・変更しない）─────────────
 * - 同意日が 1日〜15日  → 5ヶ月後の月末
 * - 同意日が 16日〜月末 → 6ヶ月後の月末
 * 例:
 * - 2026-01-10 → 2026-06-30
 * - 2026-01-20 → 2026-07-31
 *
 * ── 変形徒手矯正術（新規）───────────────────────
 * - 起算日から厳密に1ヶ月。「1ヶ月加算して1日引く」。
 * - 月末起算の端数月は翌月末日にクランプしてから1日引く。
 * 例:
 * - 2026-06-15 → 2026-07-14
 * - 2026-02-28 → 2026-03-27
 * - 2026-06-01 → 2026-06-30
 * - 2026-01-31 → 2026-02-27（平年）
 * - 2028-01-31 → 2028-02-28（うるう年）
 */

// ─────────────────────────────────────────────
// マッサージ（現行ロジック・不変）
// ─────────────────────────────────────────────
export function calculateExpiryDate(consentDate: Date): Date {
  const day = consentDate.getDate()
  const monthsToAdd = day <= 15 ? 5 : 6

  // 同意月 + monthsToAdd ヶ月後の月を求める
  const targetYear = consentDate.getFullYear()
  const targetMonth = consentDate.getMonth() + monthsToAdd // 0-indexed

  // 月末 = 翌月の0日目
  const expiry = new Date(targetYear, targetMonth + 1, 0)
  return expiry
}

/**
 * 文字列 (YYYY-MM-DD) を受け取ってマッサージ有効期限文字列を返す
 */
export function calculateExpiryDateString(consentDateStr: string): string {
  const expiry = calculateExpiryDate(parseDate(consentDateStr))
  return formatDate(expiry)
}

// ─────────────────────────────────────────────
// 変形徒手矯正術（起算日から厳密1ヶ月）
// ─────────────────────────────────────────────
export function calculateManualTherapyExpiryDate(consentDate: Date): Date {
  const year = consentDate.getFullYear()
  const month = consentDate.getMonth() // 0-indexed
  const day = consentDate.getDate()

  // 起算日に1ヶ月加算。ただし翌月に同じ日が無い場合（1/31 → 2/31 等）は
  // 翌月末日にクランプする。
  const lastDayOfNextMonth = new Date(year, month + 2, 0).getDate()
  const clampedDay = Math.min(day, lastDayOfNextMonth)

  const oneMonthLater = new Date(year, month + 1, clampedDay)
  // 1日引く
  oneMonthLater.setDate(oneMonthLater.getDate() - 1)
  return oneMonthLater
}

export function calculateManualTherapyExpiryDateString(consentDateStr: string): string {
  const expiry = calculateManualTherapyExpiryDate(parseDate(consentDateStr))
  return formatDate(expiry)
}

// ─────────────────────────────────────────────
// 施術種類でディスパッチ
// ─────────────────────────────────────────────
export function calculateExpiryForType(
  consentDateStr: string,
  treatmentType: TreatmentType
): string {
  return treatmentType === 'manual_therapy'
    ? calculateManualTherapyExpiryDateString(consentDateStr)
    : calculateExpiryDateString(consentDateStr)
}

// ─────────────────────────────────────────────
// ユーティリティ
// ─────────────────────────────────────────────

/** "YYYY-MM-DD" → ローカルタイムの Date（UTC ずれ防止のため手動パース） */
export function parseDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** Date を YYYY-MM-DD 形式に変換 */
export function formatDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 今日の日付を YYYY-MM-DD で返す */
export function todayString(): string {
  return formatDate(new Date())
}
