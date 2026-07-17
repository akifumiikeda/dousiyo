import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { StatusBadge } from '../components/StatusBadge'
import { UrgencyBadge } from '../components/UrgencyBadge'
import { TreatmentBadge } from '../components/TreatmentBadge'
import {
  PatientStatus,
  TreatmentType,
  ConsentHistory,
  STATUS_LABELS,
  STATUS_ORDER,
  TREATMENT_TYPES,
  TREATMENT_LABELS,
  TREATMENT_CYCLE_LABELS,
} from '../types'
import { usePatients } from '../hooks/usePatients'
import { todayString, calculateExpiryForType } from '../lib/consentDate'
import { fetchConsentHistories } from '../lib/storage'
import {
  shouldWarnManualWithoutMassage,
  MANUAL_WITHOUT_MASSAGE_WARNING,
} from '../lib/consentCore'

export function PatientDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const {
    patients,
    loading,
    editPatientInfo,
    removePatient,
    registerForPatient,
    setConsentStatus,
  } = usePatients()

  const patient = patients.find((p) => p.id === id)

  const [isEditing, setIsEditing] = useState(false)
  const [isRenewing, setIsRenewing] = useState(false)
  const [renewDate, setRenewDate] = useState(todayString())
  const [renewTypes, setRenewTypes] = useState<TreatmentType[]>([])
  const [editForm, setEditForm] = useState<{ name: string; doctor_name: string; memo: string } | null>(null)
  const [histories, setHistories] = useState<ConsentHistory[]>([])
  const [saving, setSaving] = useState(false)

  const loadHistories = useCallback(async () => {
    if (!id) return
    try {
      setHistories(await fetchConsentHistories(id))
    } catch {
      /* 履歴取得失敗は致命的でない */
    }
  }, [id])

  useEffect(() => {
    loadHistories()
  }, [loadHistories])

  if (loading && !patient) {
    return (
      <Layout title="患者詳細">
        <div className="text-center py-12 text-gray-400">読み込み中...</div>
      </Layout>
    )
  }
  if (!patient) {
    return (
      <Layout title="患者詳細">
        <div className="text-center py-12 text-gray-400">患者が見つかりません</div>
      </Layout>
    )
  }

  const existingTypes = patient.consents.map((c) => c.treatment_type)

  const startEdit = () => {
    setEditForm({ name: patient.name, doctor_name: patient.doctor_name, memo: patient.memo })
    setIsEditing(true)
  }

  const handleSaveEdit = async () => {
    if (!editForm) return
    setSaving(true)
    try {
      await editPatientInfo(patient.id, editForm)
      setIsEditing(false)
      setEditForm(null)
    } finally {
      setSaving(false)
    }
  }

  const startRenew = () => {
    // 既存の種類を初期選択（毎月の変形徒手再同意にマッサージも○、等に対応）
    setRenewTypes(existingTypes.length ? existingTypes : ['massage'])
    setRenewDate(todayString())
    setIsRenewing(true)
  }

  const toggleRenewType = (t: TreatmentType) =>
    setRenewTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))

  const handleRenew = async () => {
    if (!renewDate || renewTypes.length === 0) return
    setSaving(true)
    try {
      await registerForPatient(patient.id, renewTypes, renewDate)
      setIsRenewing(false)
      await loadHistories()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm(`${patient.name}さんを削除しますか？（すべての同意・履歴も削除されます）`)) return
    await removePatient(patient.id)
    navigate('/patients')
  }

  const handleStatusChange = async (consentId: string, status: PatientStatus) => {
    await setConsentStatus(consentId, status)
  }

  const warnManualOnly = shouldWarnManualWithoutMassage(renewTypes)

  return (
    <Layout
      title={patient.name}
      headerRight={
        <button onClick={handleDelete} className="text-xs text-red-200 hover:text-white px-2 py-1">
          削除
        </button>
      }
    >
      {/* 基本情報 */}
      {!isEditing ? (
        <div className="bg-white rounded-lg shadow-sm p-4 mb-4">
          <div className="flex items-start justify-between mb-2">
            <div>
              <h2 className="text-xl font-bold text-gray-900">{patient.name}</h2>
              <p className="text-sm text-gray-500 mt-0.5">{patient.doctor_name}</p>
            </div>
            <button
              onClick={startEdit}
              className="text-sm text-blue-600 border border-blue-200 rounded px-3 py-1 hover:bg-blue-50"
            >
              編集
            </button>
          </div>
          {patient.memo && <p className="text-sm text-gray-600 mt-1">{patient.memo}</p>}
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-sm p-4 mb-4">
          <h3 className="font-bold text-gray-700 mb-3">基本情報を編集</h3>
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">患者名</label>
              <input
                type="text"
                value={editForm?.name ?? ''}
                onChange={(e) => setEditForm((f) => (f ? { ...f, name: e.target.value } : f))}
                className="w-full border border-gray-200 rounded px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">医師名</label>
              <input
                type="text"
                value={editForm?.doctor_name ?? ''}
                onChange={(e) => setEditForm((f) => (f ? { ...f, doctor_name: e.target.value } : f))}
                className="w-full border border-gray-200 rounded px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">メモ</label>
              <textarea
                value={editForm?.memo ?? ''}
                onChange={(e) => setEditForm((f) => (f ? { ...f, memo: e.target.value } : f))}
                rows={2}
                className="w-full border border-gray-200 rounded px-3 py-2 text-sm resize-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleSaveEdit}
                disabled={saving}
                className="flex-1 bg-blue-600 text-white rounded py-2 text-sm font-medium disabled:opacity-50"
              >
                {saving ? '保存中...' : '保存'}
              </button>
              <button
                onClick={() => { setIsEditing(false); setEditForm(null) }}
                className="flex-1 border border-gray-200 text-gray-600 rounded py-2 text-sm"
              >
                キャンセル
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 施術種類ごとの現在の期限・ステータス */}
      <div className="space-y-3 mb-4">
        <h3 className="text-sm font-bold text-gray-700">施術種類ごとの同意</h3>
        {patient.consents.length === 0 ? (
          <div className="bg-white rounded-lg shadow-sm p-4 text-sm text-gray-400 text-center">
            有効な同意がありません。下部の「同意書を登録／更新」から登録してください。
          </div>
        ) : (
          patient.consents.map((c) => (
            <div key={c.id} className="bg-white rounded-lg shadow-sm p-4">
              <div className="flex items-center justify-between mb-2">
                <TreatmentBadge type={c.treatment_type} />
                <UrgencyBadge expiryDate={c.expiry_date} />
              </div>
              <div className="text-sm space-y-1">
                <div className="flex gap-3">
                  <span className="text-gray-400 w-16 shrink-0">同意日</span>
                  <span className="text-gray-800">{c.consent_date}</span>
                </div>
                <div className="flex gap-3">
                  <span className="text-gray-400 w-16 shrink-0">有効期限</span>
                  <span className="text-gray-800 font-medium">{c.expiry_date}</span>
                </div>
              </div>
              {/* ステータス（種類ごと） */}
              <div className="mt-3">
                <div className="grid grid-cols-2 gap-2">
                  {STATUS_ORDER.map((s) => (
                    <button
                      key={s}
                      onClick={() => handleStatusChange(c.id, s)}
                      className={`px-2 py-1.5 rounded text-xs font-medium border transition-colors ${
                        c.status === s
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                      }`}
                    >
                      {STATUS_LABELS[s]}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-xs text-gray-400">現在:</span>
                  <StatusBadge status={c.status} size="sm" />
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* 同意書の登録／更新（再同意） */}
      <div className="bg-white rounded-lg shadow-sm p-4 mb-4">
        <h3 className="text-sm font-bold text-gray-700 mb-3">同意書を登録／更新する</h3>
        {!isRenewing ? (
          <button
            onClick={startRenew}
            className="w-full bg-green-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-green-700 active:bg-green-800"
          >
            登録／更新する
          </button>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">
                同意日（起算日）
                <span className="text-gray-400 ml-1">（実際の同意日を入力）</span>
              </label>
              <input
                type="date"
                value={renewDate}
                onChange={(e) => setRenewDate(e.target.value)}
                className="w-full border border-gray-200 rounded px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">施術種類</label>
              <div className="space-y-2">
                {TREATMENT_TYPES.map((t) => {
                  const checked = renewTypes.includes(t)
                  const expiry = renewDate ? calculateExpiryForType(renewDate, t) : ''
                  const isExisting = existingTypes.includes(t)
                  return (
                    <label
                      key={t}
                      className={`flex items-center gap-3 rounded-lg border px-3 py-2 cursor-pointer ${
                        checked ? 'border-blue-400 bg-blue-50' : 'border-gray-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRenewType(t)}
                        className="w-5 h-5 accent-blue-600 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-sm text-gray-800">{TREATMENT_LABELS[t]}</span>
                          <span className="text-xs text-gray-400">（{TREATMENT_CYCLE_LABELS[t]}）</span>
                          {isExisting && <span className="text-[11px] text-green-600">更新</span>}
                        </div>
                        {checked && expiry && (
                          <div className="text-xs text-blue-600 mt-0.5">→ 期限 {expiry}</div>
                        )}
                      </div>
                    </label>
                  )
                })}
              </div>
              {warnManualOnly && (
                <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-xs flex gap-2">
                  <span aria-hidden>⚠️</span>
                  <span>{MANUAL_WITHOUT_MASSAGE_WARNING}</span>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleRenew}
                disabled={saving || !renewDate || renewTypes.length === 0}
                className="flex-1 bg-green-600 text-white rounded py-2 text-sm font-medium disabled:opacity-50"
              >
                {saving ? '保存中...' : '保存する'}
              </button>
              <button
                onClick={() => setIsRenewing(false)}
                className="flex-1 border border-gray-200 text-gray-600 rounded py-2 text-sm"
              >
                キャンセル
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 同意履歴（種類ごと） */}
      <div className="bg-white rounded-lg shadow-sm p-4">
        <h3 className="text-sm font-bold text-gray-700 mb-3">同意履歴</h3>
        {histories.length === 0 ? (
          <p className="text-sm text-gray-400">履歴はありません</p>
        ) : (
          <ul className="space-y-2">
            {histories.map((h) => (
              <li key={h.id} className="flex items-center gap-2 text-sm border-b border-gray-100 pb-2 last:border-0">
                <TreatmentBadge type={h.treatment_type} size="sm" />
                <span className="text-gray-700">{h.consent_date}</span>
                <span className="text-gray-300">→</span>
                <span className="text-gray-500">{h.expiry_date}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Layout>
  )
}
