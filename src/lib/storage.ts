/**
 * データ永続化レイヤー
 *
 * supabase が null（環境変数未設定）→ localStorage
 * supabase が non-null                → Supabase
 *
 * 期限・同意日・ステータスは施術種類ごとの Consent が持つ。
 * 患者(Patient)は氏名・医師名・メモのみを持つ。
 */
import type { PostgrestError } from '@supabase/supabase-js'
import {
  Patient,
  Consent,
  ConsentHistory,
  ConsentView,
  PatientWithConsents,
  PatientStatus,
  TreatmentType,
} from '../types'
import { calculateExpiryForType } from './consentDate'
import { upsertConsents } from './consentCore'
import { supabase } from './supabase'
import { migrateLocalStorageIfNeeded } from './migration'
import type { PatientInsert, ConsentInsert, ConsentHistoryInsert } from './database.types'

// ─────────────────────────────────────────────
// エラーハンドリング
// ─────────────────────────────────────────────
function toAppError(err: PostgrestError): Error {
  const map: Record<string, string> = {
    '23505': 'すでに同じデータが存在します',
    '23503': '関連するデータが見つかりません',
    '42501': 'アクセス権限がありません',
    PGRST116: 'データが見つかりません',
  }
  const msg = map[err.code] ?? err.message
  return new Error(`データベースエラー: ${msg}`)
}

// ─────────────────────────────────────────────
// localStorage（Supabase 未使用時のフォールバック）
// ─────────────────────────────────────────────
export const LS_PATIENTS = 'dousiyo_patients'
export const LS_CONSENTS = 'dousiyo_consents'
export const LS_HISTORIES = 'dousiyo_histories'

function lsRead<T>(key: string): T[] {
  const raw = localStorage.getItem(key)
  if (!raw) return []
  try {
    return JSON.parse(raw) as T[]
  } catch {
    return []
  }
}

function lsWrite<T>(key: string, value: T[]): void {
  localStorage.setItem(key, JSON.stringify(value))
}

/** localStorage 利用時は読み書き前に必ず移行を通す（冪等） */
function ensureLocalMigrated(): void {
  migrateLocalStorageIfNeeded()
}

// ─────────────────────────────────────────────
// 患者＋同意の取得
// ─────────────────────────────────────────────
export async function fetchPatientsWithConsents(): Promise<PatientWithConsents[]> {
  if (supabase) {
    const [{ data: patients, error: pErr }, { data: consents, error: cErr }] =
      await Promise.all([
        supabase.from('patients').select('*').order('name', { ascending: true }),
        supabase.from('consents').select('*'),
      ])
    if (pErr) throw toAppError(pErr)
    if (cErr) throw toAppError(cErr)
    return joinPatients(patients as Patient[], consents as Consent[])
  }

  ensureLocalMigrated()
  const patients = lsRead<Patient>(LS_PATIENTS)
  const consents = lsRead<Consent>(LS_CONSENTS)
  return joinPatients(patients, consents)
}

/** 一覧・ダッシュボード用: 同意ごとに患者情報を結合した平坦なリスト */
export async function fetchConsentViews(): Promise<ConsentView[]> {
  const patients = await fetchPatientsWithConsents()
  const views: ConsentView[] = []
  for (const p of patients) {
    const { consents, ...patient } = p
    for (const c of consents) {
      views.push({ ...c, patient })
    }
  }
  return views.sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
}

function joinPatients(patients: Patient[], consents: Consent[]): PatientWithConsents[] {
  const byPatient = new Map<string, Consent[]>()
  for (const c of consents) {
    const arr = byPatient.get(c.patient_id) ?? []
    arr.push(c)
    byPatient.set(c.patient_id, arr)
  }
  return patients.map((p) => ({
    ...p,
    consents: (byPatient.get(p.id) ?? []).sort((a, b) =>
      a.treatment_type.localeCompare(b.treatment_type)
    ),
  }))
}

// ─────────────────────────────────────────────
// 患者の作成／新規登録（患者＋選択された種類の同意）
// ─────────────────────────────────────────────
export interface PatientInput {
  name: string
  doctor_name: string
  memo: string
}

export interface RegisterInput extends PatientInput {
  treatment_types: TreatmentType[]
  consent_date: string
}

export async function createPatientWithConsents(
  input: RegisterInput
): Promise<PatientWithConsents> {
  const { treatment_types, consent_date, ...patientInput } = input

  if (supabase) {
    const row: PatientInsert = patientInput
    const { data: patient, error } = await supabase
      .from('patients')
      .insert(row)
      .select()
      .single()
    if (error) throw toAppError(error)
    const consents = await supabaseRegisterConsents(
      (patient as Patient).id,
      treatment_types,
      consent_date
    )
    return { ...(patient as Patient), consents }
  }

  ensureLocalMigrated()
  const now = new Date().toISOString()
  const patient: Patient = {
    ...patientInput,
    id: crypto.randomUUID(),
    created_at: now,
    updated_at: now,
  }
  lsWrite(LS_PATIENTS, [...lsRead<Patient>(LS_PATIENTS), patient])

  const consents = await registerConsents(patient.id, treatment_types, consent_date)
  return { ...patient, consents }
}

/**
 * 既存患者に対して、選択された種類の同意を upsert する。
 * 同種の有効な同意があれば新しい同意日で更新（再同意）。
 */
export async function registerConsents(
  patientId: string,
  treatmentTypes: TreatmentType[],
  consentDate: string
): Promise<Consent[]> {
  if (supabase) {
    return supabaseRegisterConsents(patientId, treatmentTypes, consentDate)
  }

  ensureLocalMigrated()
  const consents = lsRead<Consent>(LS_CONSENTS)
  const histories = lsRead<ConsentHistory>(LS_HISTORIES)
  const result = upsertConsents(consents, histories, {
    patientId,
    treatmentTypes,
    consentDate,
  })
  lsWrite(LS_CONSENTS, result.consents)
  lsWrite(LS_HISTORIES, result.histories)
  return result.affected
}

/** Supabase 版の upsert（consentCore と同じ規則を SQL で再現） */
async function supabaseRegisterConsents(
  patientId: string,
  treatmentTypes: TreatmentType[],
  consentDate: string
): Promise<Consent[]> {
  if (!supabase) throw new Error('supabase 未初期化')
  const types = Array.from(new Set(treatmentTypes))
  const affected: Consent[] = []

  for (const type of types) {
    const expiry = calculateExpiryForType(consentDate, type)

    // 既存の同種同意を検索
    const { data: existing, error: selErr } = await supabase
      .from('consents')
      .select('*')
      .eq('patient_id', patientId)
      .eq('treatment_type', type)
      .maybeSingle()
    if (selErr) throw toAppError(selErr)

    let saved: Consent
    if (existing) {
      const { data, error } = await supabase
        .from('consents')
        .update({
          consent_date: consentDate,
          expiry_date: expiry,
          status: 'pending' as PatientStatus,
        })
        .eq('id', (existing as Consent).id)
        .select()
        .single()
      if (error) throw toAppError(error)
      saved = data as Consent
    } else {
      const row: ConsentInsert = {
        patient_id: patientId,
        treatment_type: type,
        consent_date: consentDate,
        expiry_date: expiry,
        status: 'pending',
      }
      const { data, error } = await supabase
        .from('consents')
        .insert(row)
        .select()
        .single()
      if (error) throw toAppError(error)
      saved = data as Consent
    }
    affected.push(saved)

    // 履歴を追記（失敗してもメイン処理は止めない）
    const historyRow: ConsentHistoryInsert = {
      patient_id: patientId,
      treatment_type: type,
      consent_date: consentDate,
      expiry_date: expiry,
    }
    const { error: hErr } = await supabase.from('consent_histories').insert(historyRow)
    if (hErr) console.error('履歴保存エラー:', hErr.message)
  }

  return affected
}

// ─────────────────────────────────────────────
// 患者情報の編集・削除
// ─────────────────────────────────────────────
export async function updatePatient(
  id: string,
  updates: Partial<PatientInput>
): Promise<Patient> {
  if (supabase) {
    const { data, error } = await supabase
      .from('patients')
      .update(updates)
      .eq('id', id)
      .select()
      .single()
    if (error) throw toAppError(error)
    return data as Patient
  }

  ensureLocalMigrated()
  const all = lsRead<Patient>(LS_PATIENTS)
  const index = all.findIndex((p) => p.id === id)
  if (index === -1) throw new Error('患者が見つかりません')
  const updated: Patient = { ...all[index], ...updates, updated_at: new Date().toISOString() }
  all[index] = updated
  lsWrite(LS_PATIENTS, all)
  return updated
}

export async function deletePatient(id: string): Promise<void> {
  if (supabase) {
    // consents / consent_histories は ON DELETE CASCADE
    const { error } = await supabase.from('patients').delete().eq('id', id)
    if (error) throw toAppError(error)
    return
  }

  ensureLocalMigrated()
  lsWrite(LS_PATIENTS, lsRead<Patient>(LS_PATIENTS).filter((p) => p.id !== id))
  lsWrite(LS_CONSENTS, lsRead<Consent>(LS_CONSENTS).filter((c) => c.patient_id !== id))
  lsWrite(LS_HISTORIES, lsRead<ConsentHistory>(LS_HISTORIES).filter((h) => h.patient_id !== id))
}

// ─────────────────────────────────────────────
// 同意ステータスの更新
// ─────────────────────────────────────────────
export async function updateConsentStatus(
  consentId: string,
  status: PatientStatus
): Promise<Consent> {
  if (supabase) {
    const { data, error } = await supabase
      .from('consents')
      .update({ status })
      .eq('id', consentId)
      .select()
      .single()
    if (error) throw toAppError(error)
    return data as Consent
  }

  ensureLocalMigrated()
  const all = lsRead<Consent>(LS_CONSENTS)
  const index = all.findIndex((c) => c.id === consentId)
  if (index === -1) throw new Error('同意が見つかりません')
  const updated: Consent = { ...all[index], status, updated_at: new Date().toISOString() }
  all[index] = updated
  lsWrite(LS_CONSENTS, all)
  return updated
}

// ─────────────────────────────────────────────
// 同意履歴の取得（種類別）
// ─────────────────────────────────────────────
export async function fetchConsentHistories(patientId: string): Promise<ConsentHistory[]> {
  if (supabase) {
    const { data, error } = await supabase
      .from('consent_histories')
      .select('*')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false })
    if (error) throw toAppError(error)
    return data as ConsentHistory[]
  }

  ensureLocalMigrated()
  return lsRead<ConsentHistory>(LS_HISTORIES)
    .filter((h) => h.patient_id === patientId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
}
