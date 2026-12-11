import { AlertTriangle } from 'lucide-react'
import type { ReactNode } from 'react'

interface InlineErrorNoticeProps {
  children: ReactNode
  className?: string
}

export default function InlineErrorNotice({
  children,
  className = 'text-red-600 dark:text-red-400',
}: InlineErrorNoticeProps) {
  return (
    <p className={`flex items-start gap-2 text-sm ${className}`} role="alert">
      <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </p>
  )
}
