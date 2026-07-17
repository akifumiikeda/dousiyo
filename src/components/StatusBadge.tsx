import { PatientStatus, STATUS_LABELS } from '../types'

interface Props {
  status: PatientStatus
  size?: 'sm' | 'md'
}

const STATUS_STYLES: Record<PatientStatus, string> = {
  pending: 'bg-gray-100 text-gray-700',
  doctor_asked: 'bg-blue-100 text-blue-700',
  waiting_docs: 'bg-purple-100 text-purple-700',
  completed: 'bg-green-100 text-green-700',
}

export function StatusBadge({ status, size = 'md' }: Props) {
  const sizeClass = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm'
  return (
    <span className={`inline-flex items-center rounded-full font-medium ${sizeClass} ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  )
}
