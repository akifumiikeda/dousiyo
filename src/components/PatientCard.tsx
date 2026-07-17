import { Link } from 'react-router-dom'
import { ConsentView, getDaysUntilExpiry, getUrgencyLevel } from '../types'
import { StatusBadge } from './StatusBadge'
import { TreatmentBadge } from './TreatmentBadge'

interface Props {
  consent: ConsentView
}

const URGENCY_STYLES: Record<string, { bg: string; border: string; days: string }> = {
  expired:  { bg: 'bg-red-50',    border: 'border-l-4 border-l-red-500',    days: 'text-red-600' },
  within7:  { bg: 'bg-orange-50', border: 'border-l-4 border-l-orange-400', days: 'text-orange-500' },
  within30: { bg: 'bg-yellow-50', border: 'border-l-4 border-l-yellow-400', days: 'text-yellow-600' },
  safe:     { bg: 'bg-white',     border: 'border-l-4 border-l-gray-200',   days: 'text-gray-400' },
}

export function PatientCard({ consent }: Props) {
  const urgency = getUrgencyLevel(consent.expiry_date)
  const days = getDaysUntilExpiry(consent.expiry_date)
  const style = URGENCY_STYLES[urgency]

  return (
    <Link to={`/patients/${consent.patient_id}`} className="block active:opacity-70">
      <div className={`rounded-lg shadow-sm ${style.bg} ${style.border}`}>
        <div className="flex items-center px-3 py-3 gap-3">
          {/* 残日数 */}
          <div className="shrink-0 w-14 text-center">
            <div className={`text-lg font-bold leading-tight ${style.days}`}>
              {days < 0 ? Math.abs(days) : days}
            </div>
            <div className={`text-xs ${style.days}`}>
              {days < 0 ? '日超過' : days === 0 ? '本日' : '日前'}
            </div>
          </div>

          <div className="w-px h-10 bg-gray-200 shrink-0" />

          {/* 患者情報 */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-gray-900 text-base leading-tight truncate">
                {consent.patient.name}
              </span>
              <TreatmentBadge type={consent.treatment_type} size="sm" />
            </div>
            <div className="text-xs text-gray-400 mt-0.5">
              {consent.patient.doctor_name}・期限 {consent.expiry_date}
            </div>
          </div>

          {/* ステータス */}
          <div className="shrink-0">
            <StatusBadge status={consent.status} size="sm" />
          </div>
        </div>
      </div>
    </Link>
  )
}
