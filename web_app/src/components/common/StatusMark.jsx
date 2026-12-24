import { Check, CheckCheck, Clock3 } from 'lucide-react'

export default function StatusMark({ status }) {
  if (status === 'pending') return <Clock3 size={14} />
  if (status === 'delivered' || status === 'seen' || status === 'read') {
    return <CheckCheck size={16} className={status === 'seen' || status === 'read' ? 'read-mark' : ''} />
  }
  return <Check size={15} />
}
