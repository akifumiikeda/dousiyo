import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { usePatients } from '../hooks/usePatients'
import { todayString, calculateExpiryForType } from '../lib/consentDate'
import {
  TreatmentType,
  TREATMENT_TYPES,
  TREATMENT_LABELS,
  TREATMENT_CYCLE_LABELS,
} from '../types'
import {
  shouldWarnManualWithoutMassage,
  MANUAL_WITHOUT_MASSAGE_WARNING,
} from '../lib/consentCore'
import { downloadBackupJSON } from '../lib/migration'
import { supabase } from '../lib/supabase'

export function AddPatient() {
  const navigate = useNavigate()
  const { registerNewPatient } = usePatients()

  const [form, setForm] = useState({
    name: '',
    doctor_name: '',
    consent_date: todayString(),
    memo: '',
  })
  const [types, setTypes] = useState<TreatmentType[]>(['massage'])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleType = (t: TreatmentType) =>
    setTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))

  const warnManualOnly = shouldWarnManualWithoutMassage(types)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) { setError('患者名を入力してください'); return }
    if (!form.doctor_name.trim()) { setError('医師名を入力してください'); return }
    if (!form.consent_date) { setError('同意日を入力してください'); return }
    if (types.length === 0) { setError('施術種類を1つ以上選択してください'); return }

    setSaving(true)
    setError(null)
    try {
      await registerNewPatient({
        name: form.name.trim(),
        doctor_name: form.doctor_name.trim(),
        memo: form.memo.trim(),
        treatment_types: types,
        consent_date: form.consent_date,
      })
      navigate('/patients')
    } catch (e) {
      setError(e instanceof Error ? e.message : '登録に失敗しました')
    } finally {
      setSaving(false)
    }
  }

  const update = (key: keyof typeof form, value: string) =>
    setForm((f) => ({ ...f, [key]: value }))

  return (
    <Layout title="患者登録">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</div>
        )}

        <div className="bg-white rounded-lg shadow-sm p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              患者名 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => update('name', e.target.value)}
              placeholder="例: 田中 花子"
              className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-base focus:outline-none focus:border-blue-400"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              医師名 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={form.doctor_name}
              onChange={(e) => update('doctor_name', e.target.value)}
              placeholder="例: 山田医師"
              className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-base focus:outline-none focus:border-blue-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              同意日（起算日）<span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={form.consent_date}
              onChange={(e) => update('consent_date', e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-base focus:outline-none focus:border-blue-400"
            />
          </div>

          {/* 施術種類（○がついた種類を複数選択） */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              施術種類（○がついたものを選択）<span className="text-red-500">*</span>
            </label>
            <div className="space-y-2">
              {TREATMENT_TYPES.map((t) => {
                const checked = types.includes(t)
                const expiry = form.consent_date
                  ? calculateExpiryForType(form.consent_date, t)
                  : ''
                return (
                  <label
                    key={t}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                      checked ? 'border-blue-400 bg-blue-50' : 'border-gray-200 bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleType(t)}
                      className="w-5 h-5 accent-blue-600 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-sm font-medium text-gray-800">{TREATMENT_LABELS[t]}</span>
                        <span className="text-xs text-gray-400">（{TREATMENT_CYCLE_LABELS[t]}）</span>
                      </div>
                      {checked && expiry && (
                        <div className="text-xs text-blue-600 mt-0.5">
                          有効期限: <strong>{expiry}</strong>
                          <span className="text-gray-400 ml-1">（自動計算）</span>
                        </div>
                      )}
                    </div>
                  </label>
                )
              })}
            </div>

            {/* 変形徒手のみ選択の警告（登録はブロックしない） */}
            {warnManualOnly && (
              <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-xs flex gap-2">
                <span aria-hidden>⚠️</span>
                <span>{MANUAL_WITHOUT_MASSAGE_WARNING}</span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              メモ <span className="text-gray-400 text-xs font-normal">（任意）</span>
            </label>
            <textarea
              value={form.memo}
              onChange={(e) => update('memo', e.target.value)}
              placeholder="特記事項など"
              rows={2}
              className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-base focus:outline-none focus:border-blue-400 resize-none"
            />
          </div>
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 bg-blue-600 text-white rounded-lg py-3 text-base font-medium disabled:opacity-50 hover:bg-blue-700 active:bg-blue-800"
          >
            {saving ? '登録中...' : '登録する'}
          </button>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex-1 border border-gray-200 text-gray-600 rounded-lg py-3 text-base hover:bg-gray-50"
          >
            キャンセル
          </button>
        </div>
      </form>

      {/* localStorage 運用時のバックアップ手段 */}
      {!supabase && (
        <div className="mt-6 pt-4 border-t border-gray-200">
          <button
            type="button"
            onClick={downloadBackupJSON}
            className="text-sm text-gray-500 underline"
          >
            データをバックアップ（JSONダウンロード）
          </button>
        </div>
      )}
    </Layout>
  )
}
