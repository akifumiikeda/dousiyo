import { useMemo, useState } from 'react'
import { Layout } from '../components/Layout'
import { PatientCard } from '../components/PatientCard'
import { ConsentView, PatientStatus, STATUS_LABELS, STATUS_ORDER } from '../types'
import { usePatients } from '../hooks/usePatients'

function getYearMonth(dateStr: string): string {
  return dateStr.slice(0, 7) // YYYY-MM
}

export function MonthlyList() {
  const { consentViews, loading } = usePatients()

  const today = new Date()
  const currentYM = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
  const nextYM = (() => {
    const d = new Date(today.getFullYear(), today.getMonth() + 1, 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })()

  const [selectedYM, setSelectedYM] = useState(currentYM)

  const grouped = useMemo(() => {
    const inMonth = consentViews.filter((c) => getYearMonth(c.expiry_date) === selectedYM)
    const result: Record<PatientStatus, ConsentView[]> = {
      pending: [], doctor_asked: [], waiting_docs: [], completed: [],
    }
    for (const c of inMonth) result[c.status].push(c)
    return result
  }, [consentViews, selectedYM])

  const totalInMonth = Object.values(grouped).flat().length

  const SECTION_COLORS: Record<PatientStatus, string> = {
    pending: 'text-gray-700', doctor_asked: 'text-blue-600',
    waiting_docs: 'text-purple-600', completed: 'text-green-600',
  }
  const SECTION_BG: Record<PatientStatus, string> = {
    pending: 'bg-gray-50', doctor_asked: 'bg-blue-50',
    waiting_docs: 'bg-purple-50', completed: 'bg-green-50',
  }

  const formatYM = (ym: string) => {
    const [y, m] = ym.split('-')
    return `${y}年${Number(m)}月`
  }

  return (
    <Layout title="月次更新一覧">
      <div className="flex gap-2 mb-4">
        {[currentYM, nextYM].map((ym) => (
          <button
            key={ym}
            onClick={() => setSelectedYM(ym)}
            className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
              selectedYM === ym ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200'
            }`}
          >
            {formatYM(ym)}
            {ym === currentYM && <span className="ml-1 text-xs opacity-75">（今月）</span>}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-40 text-gray-400">読み込み中...</div>
      ) : totalInMonth === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <p>{formatYM(selectedYM)}に期限を迎える同意はありません</p>
        </div>
      ) : (
        <>
          <p className="text-sm text-gray-500 mb-3">
            {formatYM(selectedYM)}が期限の同意: <strong>{totalInMonth}件</strong>
          </p>
          <div className="space-y-4">
            {STATUS_ORDER.map((status) => {
              const list = grouped[status]
              if (list.length === 0) return null
              return (
                <div key={status}>
                  <div className={`flex items-center gap-2 px-3 py-1.5 rounded-t-lg ${SECTION_BG[status]}`}>
                    <span className={`text-sm font-bold ${SECTION_COLORS[status]}`}>{STATUS_LABELS[status]}</span>
                    <span className="text-xs text-gray-400">{list.length}件</span>
                  </div>
                  <div className="space-y-2 pt-2">
                    {list.map((c) => (
                      <PatientCard key={c.id} consent={c} />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </Layout>
  )
}
