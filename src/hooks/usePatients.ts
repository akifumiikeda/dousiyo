import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Patient,
  PatientWithConsents,
  ConsentView,
  PatientStatus,
  TreatmentType,
} from '../types'
import {
  fetchPatientsWithConsents,
  createPatientWithConsents,
  registerConsents,
  updatePatient,
  deletePatient,
  updateConsentStatus,
  type RegisterInput,
} from '../lib/storage'

export function usePatients() {
  const [patients, setPatients] = useState<PatientWithConsents[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      setPatients(await fetchPatientsWithConsents())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'データの読み込みに失敗しました')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // 一覧・ダッシュボード用: 同意ごとに平坦化して患者情報を結合
  const consentViews = useMemo<ConsentView[]>(() => {
    const views: ConsentView[] = []
    for (const p of patients) {
      const { consents, ...patient } = p
      for (const c of consents) views.push({ ...c, patient })
    }
    return views.sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
  }, [patients])

  // 新規患者＋選択された種類の同意を登録
  const registerNewPatient = useCallback(async (input: RegisterInput) => {
    const created = await createPatientWithConsents(input)
    await load()
    return created
  }, [load])

  // 既存患者に同意を追加/更新（再同意）
  const registerForPatient = useCallback(
    async (patientId: string, types: TreatmentType[], consentDate: string) => {
      const affected = await registerConsents(patientId, types, consentDate)
      await load()
      return affected
    },
    [load]
  )

  const editPatientInfo = useCallback(
    async (id: string, updates: Partial<Pick<Patient, 'name' | 'doctor_name' | 'memo'>>) => {
      const updated = await updatePatient(id, updates)
      await load()
      return updated
    },
    [load]
  )

  const removePatient = useCallback(async (id: string) => {
    await deletePatient(id)
    setPatients((prev) => prev.filter((p) => p.id !== id))
  }, [])

  const setConsentStatus = useCallback(
    async (consentId: string, status: PatientStatus) => {
      const updated = await updateConsentStatus(consentId, status)
      setPatients((prev) =>
        prev.map((p) => ({
          ...p,
          consents: p.consents.map((c) => (c.id === consentId ? updated : c)),
        }))
      )
      return updated
    },
    []
  )

  return {
    patients,
    consentViews,
    loading,
    error,
    reload: load,
    registerNewPatient,
    registerForPatient,
    editPatientInfo,
    removePatient,
    setConsentStatus,
  }
}
