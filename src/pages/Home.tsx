import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Layout } from '../components/Layout'
import { PatientCard } from '../components/PatientCard'
import { ConsentView, getUrgencyLevel, getDaysUntilExpiry, isManualReconsentNeeded } from '../types'
import { usePatients } from '../hooks/usePatients'

interface SectionProps {
  title: string
  labelColor: string
  headerBg: string
  consents: ConsentView[]
}

function Section({ title, labelColor, headerBg, consents }: SectionProps) {
  if (consents.length === 0) return null
  return (
    <div className="mb-4">
      <div className={`flex items-center justify-between px-3 py-1.5 rounded-t-lg ${headerBg}`}>
        <span className={`text-sm font-bold ${labelColor}`}>{title}</span>
        <span className={`text-xs font-semibold ${labelColor} opacity-70`}>{consents.length}件</span>
      </div>
      <div className="space-y-2 pt-2">
        {consents.map((c) => (
          <PatientCard key={c.id} consent={c} />
        ))}
      </div>
    </div>
  )
}

function SummaryCard({
  count, label, bg, numColor, labelColor, to,
}: {
  count: number; label: string; bg: string; numColor: string; labelColor: string; to: string
}) {
  return (
    <Link to={to} className={`flex flex-col items-center justify-center rounded-xl p-3 ${bg} active:opacity-70`}>
      <span className={`text-3xl font-bold leading-none ${numColor}`}>{count}</span>
      <span className={`text-xs mt-1 font-medium ${labelColor}`}>{label}</span>
    </Link>
  )
}

export function Home() {
  const { consentViews, patients, loading, error } = usePatients()

  // 変形徒手: 再同意が必要（14日以内・期限切れ含む）
  const manualReconsent = useMemo(
    () =>
      consentViews
        .filter((c) => c.treatment_type === 'manual_therapy' && isManualReconsentNeeded(c.expiry_date))
        .sort((a, b) => getDaysUntilExpiry(a.expiry_date) - getDaysUntilExpiry(b.expiry_date)),
    [consentViews]
  )

  // マッサージ: 緊急度で分類
  const { expired, within7, within30 } = useMemo(() => {
    const expired: ConsentView[] = []
    const within7: ConsentView[] = []
    const within30: ConsentView[] = []
    for (const c of consentViews) {
      if (c.treatment_type !== 'massage') continue
      const level = getUrgencyLevel(c.expiry_date)
      if (level === 'expired') expired.push(c)
      else if (level === 'within7') within7.push(c)
      else if (level === 'within30') within30.push(c)
    }
    return { expired, within7, within30 }
  }, [consentViews])

  const totalMassageUrgent = expired.length + within7.length + within30.length

  const today = new Date().toLocaleDateString('ja-JP', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'short',
  })

  if (loading) {
    return (
      <Layout title="同意書管理">
        <div className="flex items-center justify-center h-40 text-gray-400">読み込み中...</div>
      </Layout>
    )
  }

  return (
    <Layout title="同意書管理">
      {error && <div className="mb-3 p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</div>}

      <p className="text-xs text-gray-400 mb-3">{today}</p>

      {/* ★ 最上部: 再同意が必要な変形徒手（14日以内） */}
      <div className="mb-5 rounded-xl border-2 border-fuchsia-300 bg-fuchsia-50 overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2 bg-fuchsia-100">
          <span className="text-sm font-bold text-fuchsia-800">
            🔁 再同意が必要な変形徒手
          </span>
          <span className="text-xs font-semibold text-fuchsia-700">
            14日以内 {manualReconsent.length}件
          </span>
        </div>
        <div className="p-2">
          {manualReconsent.length === 0 ? (
            <p className="text-center text-sm text-fuchsia-600 py-3">
              直近で再同意が必要な変形徒手はありません
            </p>
          ) : (
            <div className="space-y-2">
              {manualReconsent.map((c) => (
                <PatientCard key={c.id} consent={c} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* マッサージのサマリー */}
      <h2 className="text-sm font-bold text-gray-600 mb-2">マッサージ 期限一覧</h2>
      <div className="grid grid-cols-3 gap-2 mb-4">
        <SummaryCard count={expired.length} label="期限切れ" bg="bg-red-50 border border-red-200" numColor="text-red-600" labelColor="text-red-500" to="/patients?f=expired" />
        <SummaryCard count={within7.length} label="7日以内" bg="bg-orange-50 border border-orange-200" numColor="text-orange-500" labelColor="text-orange-400" to="/patients?f=within7" />
        <SummaryCard count={within30.length} label="30日以内" bg="bg-yellow-50 border border-yellow-200" numColor="text-yellow-600" labelColor="text-yellow-500" to="/patients?f=within30" />
      </div>

      {totalMassageUrgent === 0 ? (
        <div className="bg-green-50 border border-green-200 rounded-xl p-6 text-center">
          <div className="text-4xl mb-2">✅</div>
          <p className="text-green-700 font-semibold">マッサージの要対応はありません</p>
          <p className="text-green-500 text-sm mt-1">全員の同意書は30日以上有効です</p>
        </div>
      ) : (
        <>
          <Section title="期限切れ" labelColor="text-red-600" headerBg="bg-red-100" consents={expired} />
          <Section title="7日以内に期限切れ" labelColor="text-orange-600" headerBg="bg-orange-100" consents={within7} />
          <Section title="30日以内に期限切れ" labelColor="text-yellow-700" headerBg="bg-yellow-100" consents={within30} />
        </>
      )}

      <div className="mt-5 pt-4 border-t border-gray-200 flex justify-between items-center">
        <span className="text-xs text-gray-400">患者 {patients.length}名 / 同意 {consentViews.length}件</span>
        <Link to="/patients" className="text-sm text-blue-600 font-medium">患者一覧を見る →</Link>
      </div>
    </Layout>
  )
}
