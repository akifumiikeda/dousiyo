import { describe, it, expect, beforeEach } from 'vitest'
import {
  migrateLocalStorageIfNeeded,
  verifyLocalMigration,
  exportBackupJSON,
  LS_PATIENTS,
  LS_CONSENTS,
  LS_HISTORIES,
  LS_SCHEMA_VERSION,
} from './migration'
import type { Consent } from '../types'

// ── localStorage / crypto の最小スタブ（node 環境用）─────────
class MemStorage {
  private store = new Map<string, string>()
  getItem(k: string) { return this.store.has(k) ? this.store.get(k)! : null }
  setItem(k: string, v: string) { this.store.set(k, String(v)) }
  removeItem(k: string) { this.store.delete(k) }
  clear() { this.store.clear() }
}

beforeEach(() => {
  ;(globalThis as any).localStorage = new MemStorage()
  if (!(globalThis as any).crypto?.randomUUID) {
    ;(globalThis as any).crypto = require('node:crypto').webcrypto
  }
})

// v1 の患者データ（移行元）
const LEGACY_PATIENTS = [
  { id: 'p1', name: '田中 花子', doctor_name: '山田医師', consent_date: '2026-03-10', expiry_date: '2026-08-31', status: 'pending', memo: '', created_at: 't', updated_at: 't' },
  { id: 'p2', name: '佐藤 一郎', doctor_name: '鈴木医師', consent_date: '2025-10-20', expiry_date: '2026-04-30', status: 'doctor_asked', memo: 'x', created_at: 't', updated_at: 't' },
  { id: 'p3', name: '鈴木 幸子', doctor_name: '山田医師', consent_date: '2025-10-05', expiry_date: '2026-03-31', status: 'waiting_docs', memo: '', created_at: 't', updated_at: 't' },
]
const LEGACY_HISTORIES = [
  { id: 'h1', patient_id: 'p2', consent_date: '2025-10-20', expiry_date: '2026-04-30', created_at: 't' },
]

function seedLegacy() {
  localStorage.setItem(LS_PATIENTS, JSON.stringify(LEGACY_PATIENTS))
  localStorage.setItem(LS_HISTORIES, JSON.stringify(LEGACY_HISTORIES))
  // schema_version 未設定 = v1
}

describe('移行 — 既存レコードは全てマッサージとして移行', () => {
  it('患者数・同意書件数が保たれ、各期限日・同意日が1日も変わらない', () => {
    seedLegacy()
    const result = migrateLocalStorageIfNeeded()

    expect(result.migrated).toBe(true)
    expect(result.patientCount).toBe(3)
    expect(result.consentCount).toBe(3) // 全員マッサージ1件ずつ

    const consents = JSON.parse(localStorage.getItem(LS_CONSENTS)!) as Consent[]
    for (const lp of LEGACY_PATIENTS) {
      const c = consents.find((x) => x.patient_id === lp.id)!
      expect(c.treatment_type).toBe('massage')
      expect(c.expiry_date).toBe(lp.expiry_date)   // ★ 期限日不変
      expect(c.consent_date).toBe(lp.consent_date) // ★ 同意日不変
      expect(c.status).toBe(lp.status)
    }
  })

  it('検証関数 verifyLocalMigration が ok=true を返す', () => {
    seedLegacy()
    migrateLocalStorageIfNeeded()
    const report = verifyLocalMigration()
    expect(report.ok).toBe(true)
    expect(report.expiryMismatches).toHaveLength(0)
    expect(report.consentDateMismatches).toHaveLength(0)
    expect(report.massageConsentCount).toBe(3)
  })
})

describe('移行 — 冪等性', () => {
  it('2回実行しても重複や破壊が起きない', () => {
    seedLegacy()
    migrateLocalStorageIfNeeded()
    const afterFirst = localStorage.getItem(LS_CONSENTS)

    const second = migrateLocalStorageIfNeeded()
    expect(second.migrated).toBe(false) // 既に移行済み
    expect(second.reason).toBe('already_migrated')
    expect(localStorage.getItem(LS_CONSENTS)).toBe(afterFirst) // 変化なし
    expect(JSON.parse(localStorage.getItem(LS_CONSENTS)!)).toHaveLength(3)
  })

  it('バージョンをリセットして再実行しても consents が重複しない', () => {
    seedLegacy()
    migrateLocalStorageIfNeeded()
    // 誤って version を落として再実行しても、massage は既存判定でスキップ
    localStorage.setItem(LS_SCHEMA_VERSION, '1')
    migrateLocalStorageIfNeeded()
    const consents = JSON.parse(localStorage.getItem(LS_CONSENTS)!) as Consent[]
    expect(consents).toHaveLength(3) // 重複なし
  })
})

describe('移行 — バックアップ', () => {
  it('エクスポートJSONに patients/consents/histories が含まれる', () => {
    seedLegacy()
    migrateLocalStorageIfNeeded()
    const json = JSON.parse(exportBackupJSON())
    expect(json.schema_version).toBe(2)
    expect(json.patients).toHaveLength(3)
    expect(json.consents).toHaveLength(3)
  })
})
