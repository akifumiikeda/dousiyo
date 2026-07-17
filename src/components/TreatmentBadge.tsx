import { TreatmentType, TREATMENT_SHORT_LABELS } from '../types'

interface Props {
  type: TreatmentType
  size?: 'sm' | 'md'
}

// 施術種類がひと目で分かる色分けバッジ
const STYLES: Record<TreatmentType, string> = {
  massage: 'bg-sky-100 text-sky-700 border border-sky-200',
  manual_therapy: 'bg-fuchsia-100 text-fuchsia-700 border border-fuchsia-200',
}

export function TreatmentBadge({ type, size = 'md' }: Props) {
  const sizeClass = size === 'sm' ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs'
  return (
    <span
      className={`inline-flex items-center rounded font-semibold whitespace-nowrap ${sizeClass} ${STYLES[type]}`}
    >
      {TREATMENT_SHORT_LABELS[type]}
    </span>
  )
}
