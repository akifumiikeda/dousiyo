import { useState, useMemo, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { StatusBadge } from '../components/StatusBadge'
import { UrgencyBadge } from '../components/UrgencyBadge'
import { TreatmentBadge } from '../components/TreatmentBadge'
import { ConsentView, Patient, PatientStatus, TreatmentType, STATUS_LABELS, getUrgencyLevel } from '../types'
import { usePatients } from '../hooks/usePatients'

type FilterType =
  | 'all' | 'expired' | 'within7' | 'within30'
  | PatientStatus | TreatmentType

// 同一患者の同意をまとめた表示単位（データは分離のまま）
type PatientGroup = { patient: Patient; consents: ConsentView[] }

const FILTERS: { value: FilterType; label: string }[] = [
  { value: 'all', label: '全件' },
  { value: 'massage', label: 'マッサージ' },
  { value: 'manual_therapy', label: '変形徒手' },
  { value: 'expired', label: '期限切れ' },
  { value: 'within7', label: '7日以内' },
  { value: 'within30', label: '30日以内' },
  { value: 'pending', label: STATUS_LABELS.pending },
  { value: 'doctor_asked', label: STATUS_LABELS.doctor_asked },
  { value: 'waiting_docs', label: STATUS_LABELS.waiting_docs },
]

const FILTER_ACTIVE: Partial<Record<FilterType, string>> = {
  expired: 'bg-red-500 text-white border-red-500',
  within7: 'bg-orange-400 text-white border-orange-400',
  within30: 'bg-yellow-500 text-white border-yellow-500',
}
const FILTER_ACTIVE_DEFAULT = 'bg-blue-600 text-white border-blue-600'

export function PatientList() {
  const { consentViews, loading } = usePatients()
  const [searchParams] = useSearchParams()

  const initialFilter = (searchParams.get('f') as FilterType) ?? 'all'
  const [filter, setFilter] = useState<FilterType>(initialFilter)

  useEffect(() => {
    const f = searchParams.get('f') as FilterType | null
    if (f) setFilter(f)
  }, [searchParams])

  const counts = useMemo(() => {
    const c: Record<FilterType, number> = {
      all: consentViews.length,
      massage: 0, manual_therapy: 0,
      expired: 0, within7: 0, within30: 0,
      pending: 0, doctor_asked: 0, waiting_docs: 0, completed: 0,
    }
    for (const v of consentViews) {
      c[v.treatment_type]++
      const level = getUrgencyLevel(v.expiry_date)
      if (level === 'expired') c.expired++
      else if (level === 'within7') c.within7++
      else if (level === 'within30') c.within30++
      c[v.status]++
    }
    return c
  }, [consentViews])

  const filtered = useMemo(() => {
    if (filter === 'all') return consentViews
    if (filter === 'massage' || filter === 'manual_therapy')
      return consentViews.filter((v) => v.treatment_type === filter)
    if (filter === 'expired' || filter === 'within7' || filter === 'within30')
      return consentViews.filter((v) => getUrgencyLevel(v.expiry_date) === filter)
    return consentViews.filter((v) => v.status === filter)
  }, [consentViews, filter])

  // 同一患者の同意（マッサージ＋変形徒手など）を1枚のカードにまとめる。
  // データは分離のまま — 表示だけをグループ化する。
  // グループ順は各患者の中で最も期限が近い同意の期限日で決める。
  const groups = useMemo<PatientGroup[]>(() => {
    const byPatient = new Map<string, PatientGroup>()
    for (const v of filtered) {
      const g = byPatient.get(v.patient_id)
      if (g) g.consents.push(v)
      else byPatient.set(v.patient_id, { patient: v.patient, consents: [v] })
    }
    const list = Array.from(byPatient.values())
    for (const g of list) g.consents.sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
    return list.sort((a, b) =>
      a.consents[0].expiry_date.localeCompare(b.consents[0].expiry_date)
    )
  }, [filtered])

  return (
    <Layout
      title="同意一覧"
      headerRight={
        <Link to="/add" className="text-sm bg-white text-blue-700 px-3 py-1 rounded font-medium active:opacity-70">
          ＋ 登録
        </Link>
      }
    >
      <div className="sticky top-12 z-30 bg-gray-50 -mx-4 px-4 pt-2 pb-2 border-b border-gray-200 shadow-sm">
        <div className="overflow-x-auto">
          <div className="flex gap-1.5 w-max pb-0.5">
            {FILTERS.map((f) => {
              const isActive = filter === f.value
              const activeStyle = FILTER_ACTIVE[f.value] ?? FILTER_ACTIVE_DEFAULT
              const count = counts[f.value]
              return (
                <button
                  key={f.value}
                  onClick={() => setFilter(f.value)}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                    isActive ? activeStyle : 'bg-white text-gray-600 border-gray-200'
                  }`}
                >
                  {f.label}
                  {count > 0 && (
                    <span className={`text-xs rounded-full px-1 min-w-[16px] text-center leading-tight ${
                      isActive ? 'bg-white/30' : 'bg-gray-100 text-gray-500'
                    }`}>
                      {count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="mt-3">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-gray-400">読み込み中...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-base">該当する同意はありません</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl overflow-hidden shadow-sm border border-gray-100 divide-y divide-gray-100">
            {groups.map((g) =>
              g.consents.length === 1 ? (
                <ConsentRow key={g.consents[0].id} consent={g.consents[0]} />
              ) : (
                <PatientGroupRow key={g.patient.id} group={g} />
              )
            )}
          </div>
        )}

        {!loading && <p className="text-xs text-gray-400 mt-3 text-center">{filtered.length}件</p>}
      </div>
    </Layout>
  )
}

function ConsentRow({ consent }: { consent: ConsentView }) {
  const urgency = getUrgencyLevel(consent.expiry_date)
  const rowBorder =
    urgency === 'expired' ? 'border-l-4 border-l-red-500'
    : urgency === 'within7' ? 'border-l-4 border-l-orange-400'
    : urgency === 'within30' ? 'border-l-4 border-l-yellow-400'
    : ''

  return (
    <Link
      to={`/patients/${consent.patient_id}`}
      className={`flex items-center px-3 py-3.5 min-h-[60px] hover:bg-gray-50 active:bg-gray-100 ${rowBorder}`}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span className="font-semibold text-gray-900 text-[15px] truncate">{consent.patient.name}</span>
          <TreatmentBadge type={consent.treatment_type} size="sm" />
          <span className="text-xs text-gray-400 shrink-0">{consent.patient.doctor_name}</span>
        </div>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          <UrgencyBadge expiryDate={consent.expiry_date} />
          <span className="text-xs text-gray-400">{consent.expiry_date}</span>
        </div>
      </div>
      <div className="flex items-center gap-2 ml-2 shrink-0">
        <StatusBadge status={consent.status} size="sm" />
        <span className="text-gray-300 text-sm">›</span>
      </div>
    </Link>
  )
}

// マッサージ・変形徒手など複数の同意を持つ患者を1枚にまとめて表示する。
// 左端の緊急度ラインは最も期限が近い同意に合わせる。
function PatientGroupRow({ group }: { group: PatientGroup }) {
  const { patient, consents } = group
  const topUrgency = getUrgencyLevel(consents[0].expiry_date)
  const rowBorder =
    topUrgency === 'expired' ? 'border-l-4 border-l-red-500'
    : topUrgency === 'within7' ? 'border-l-4 border-l-orange-400'
    : topUrgency === 'within30' ? 'border-l-4 border-l-yellow-400'
    : ''

  return (
    <Link
      to={`/patients/${patient.id}`}
      className={`block px-3 py-3 hover:bg-gray-50 active:bg-gray-100 ${rowBorder}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-semibold text-gray-900 text-[15px] truncate">{patient.name}</span>
        <span className="shrink-0 text-[10px] font-medium text-gray-500 bg-gray-100 rounded-full px-1.5 py-0.5">
          {consents.length}件
        </span>
        <span className="text-xs text-gray-400 shrink-0 ml-auto">{patient.doctor_name}</span>
        <span className="text-gray-300 text-sm shrink-0">›</span>
      </div>

      <div className="mt-2 space-y-1.5">
        {consents.map((c) => (
          <div key={c.id} className="flex items-center gap-2 flex-wrap">
            <TreatmentBadge type={c.treatment_type} size="sm" />
            <UrgencyBadge expiryDate={c.expiry_date} />
            <span className="text-xs text-gray-400">{c.expiry_date}</span>
            <StatusBadge status={c.status} size="sm" />
          </div>
        ))}
      </div>
    </Link>
  )
}
