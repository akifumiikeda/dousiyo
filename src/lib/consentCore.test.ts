import { describe, it, expect } from 'vitest'
import {
  upsertConsents,
  shouldWarnManualWithoutMassage,
  type Clock,
} from './consentCore'
import type { Consent, ConsentHistory } from '../types'

// 決定的な Clock（テスト用）
function makeClock(): Clock {
  let n = 0
  return {
    now: () => '2026-07-17T00:00:00.000Z',
    uuid: () => `id-${++n}`,
  }
}

describe('upsertConsents — 両種類を1回で登録', () => {
  it('マッサージ＋変形徒手の両方選択で2レコード生成、各ルールで期限計算', () => {
    const { consents, histories, affected } = upsertConsents(
      [],
      [],
      { patientId: 'p1', treatmentTypes: ['massage', 'manual_therapy'], consentDate: '2026-06-15' },
      makeClock()
    )

    expect(consents).toHaveLength(2)
    expect(affected).toHaveLength(2)
    expect(histories).toHaveLength(2)

    const massage = consents.find((c) => c.treatment_type === 'massage')!
    const manual = consents.find((c) => c.treatment_type === 'manual_therapy')!

    // 6/15: massage は 6ヶ月後の月末(≤15 → 5ヶ月... 実は15日は5ヶ月ルール)
    expect(massage.expiry_date).toBe('2026-11-30') // 6/15 → 5ヶ月後(11月)末
    expect(manual.expiry_date).toBe('2026-07-14')  // 6/15 → 厳密1ヶ月
    expect(massage.status).toBe('pending')
    expect(manual.status).toBe('pending')
  })
})

describe('upsertConsents — 既存マッサージ同意がある患者に両方○で追加', () => {
  it('マッサージ期限が新同意日基準で更新される（再計算）', () => {
    const existing: Consent[] = [
      {
        id: 'c-old',
        patient_id: 'p1',
        treatment_type: 'massage',
        consent_date: '2026-01-10',
        expiry_date: '2026-06-30',
        status: 'completed',
        created_at: '2026-01-10T00:00:00.000Z',
        updated_at: '2026-01-10T00:00:00.000Z',
      },
    ]
    const { consents, affected } = upsertConsents(
      existing,
      [],
      { patientId: 'p1', treatmentTypes: ['massage', 'manual_therapy'], consentDate: '2026-06-20' },
      makeClock()
    )

    // massage は同じ1レコードを更新（新規追加しない）
    const massage = consents.filter((c) => c.treatment_type === 'massage')
    expect(massage).toHaveLength(1)
    expect(massage[0].id).toBe('c-old') // 同一レコードを更新
    expect(massage[0].consent_date).toBe('2026-06-20')
    expect(massage[0].expiry_date).toBe('2026-12-31') // 6/20(≥16) → 6ヶ月後(12月)末
    expect(massage[0].status).toBe('pending') // 再同意で pending に戻る

    // 変形徒手は新規で追加
    const manual = consents.filter((c) => c.treatment_type === 'manual_therapy')
    expect(manual).toHaveLength(1)
    expect(manual[0].expiry_date).toBe('2026-07-19') // 6/20 → 厳密1ヶ月

    expect(affected).toHaveLength(2)
  })
})

describe('upsertConsents — 冪等性・不変性', () => {
  it('入力配列を破壊しない', () => {
    const consents: Consent[] = []
    const histories: ConsentHistory[] = []
    upsertConsents(consents, histories, {
      patientId: 'p1', treatmentTypes: ['massage'], consentDate: '2026-06-15',
    }, makeClock())
    expect(consents).toHaveLength(0)
    expect(histories).toHaveLength(0)
  })

  it('同一種類が重複選択されても1レコード', () => {
    const { consents } = upsertConsents([], [], {
      patientId: 'p1',
      treatmentTypes: ['massage', 'massage'],
      consentDate: '2026-06-15',
    }, makeClock())
    expect(consents).toHaveLength(1)
  })
})

describe('shouldWarnManualWithoutMassage — 変形徒手のみ選択の警告', () => {
  it('変形徒手のみ → 警告する', () => {
    expect(shouldWarnManualWithoutMassage(['manual_therapy'])).toBe(true)
  })
  it('マッサージ併選 → 警告しない', () => {
    expect(shouldWarnManualWithoutMassage(['massage', 'manual_therapy'])).toBe(false)
  })
  it('マッサージのみ → 警告しない', () => {
    expect(shouldWarnManualWithoutMassage(['massage'])).toBe(false)
  })
})
