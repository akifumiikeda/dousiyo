import { UrgencyLevel, getDaysUntilExpiry } from '../types'

interface Props {
  expiryDate: string
}

const URGENCY_STYLES: Record<UrgencyLevel, string> = {
  expired: 'bg-red-100 text-red-700 font-bold',
  within7: 'bg-orange-100 text-orange-700 font-bold',
  within30: 'bg-yellow-100 text-yellow-700 font-medium',
  safe: 'bg-gray-100 text-gray-500',
}

export function UrgencyBadge({ expiryDate }: Props) {
  const days = getDaysUntilExpiry(expiryDate)

  let level: UrgencyLevel
  let label: string

  if (days < 0) {
    level = 'expired'
    label = `${Math.abs(days)}日超過`
  } else if (days === 0) {
    level = 'within7'
    label = '本日期限'
  } else if (days <= 7) {
    level = 'within7'
    label = `残${days}日`
  } else if (days <= 30) {
    level = 'within30'
    label = `残${days}日`
  } else {
    level = 'safe'
    label = `残${days}日`
  }

  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs ${URGENCY_STYLES[level]}`}>
      {label}
    </span>
  )
}
