'use client'

import { AlertTriangle } from 'lucide-react'
import { useTranslations } from 'next-intl'

export default function DeviationFollowup({
  closed = false,
}: {
  closed?: boolean
}) {
  const t = useTranslations('deviation')
  return (
    <span
      className="inline-flex items-center gap-1.5 text-sm text-amber-800 dark:text-amber-200"
      role="status"
    >
      <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
      {t(closed ? 'closedFollowup' : 'endedFollowup')}
    </span>
  )
}
