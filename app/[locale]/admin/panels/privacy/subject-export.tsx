'use client'

import { AlertCircle, FileJson, FileText } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useDataSubjectExportDownload } from '@/components/privacy/useDataSubjectExportDownload'

const outputs = [
  {
    delivery: 'json',
    Icon: FileJson,
    label: 'privacy.exportJson',
    pendingLabel: 'privacy.exportingJson',
  },
  {
    delivery: 'pdf',
    Icon: FileText,
    label: 'privacy.exportPdf',
    pendingLabel: 'privacy.exportingPdf',
  },
] as const

export default function PrivacySubjectExport({
  disabled,
  locale,
  targetHsaId,
}: {
  disabled: boolean
  locale: string
  targetHsaId: string
}) {
  const t = useTranslations('admin')
  const { dialog, download, downloading, error } = useDataSubjectExportDownload(
    {
      locale,
      targetHsaId,
    },
  )
  const activeOutput = outputs.find(output => output.delivery === downloading)
  const operationInProgress = disabled
    ? t('privacy.exportBlockedByOperation')
    : undefined
  const disabledReason = activeOutput
    ? t(activeOutput.pendingLabel)
    : operationInProgress

  return (
    <div className="flex flex-wrap items-center gap-2">
      {outputs.map(({ delivery, Icon, label, pendingLabel }) => (
        <button
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-secondary-200 bg-white px-4 py-2 text-sm font-medium text-secondary-700 transition-colors hover:bg-secondary-100 disabled:opacity-60 dark:border-secondary-700 dark:bg-secondary-900 dark:text-secondary-200 dark:hover:bg-secondary-800"
          disabled={disabled || downloading !== null}
          key={delivery}
          onClick={() => void download({ delivery })}
          title={disabledReason}
          type="button"
        >
          <Icon aria-hidden="true" className="h-4 w-4" />
          {t(downloading === delivery ? pendingLabel : label)}
        </button>
      ))}
      <span
        className={
          operationInProgress && !activeOutput
            ? 'w-full text-sm text-secondary-700 dark:text-secondary-200'
            : 'sr-only'
        }
        role="status"
      >
        {operationInProgress && !activeOutput && operationInProgress}
      </span>
      {error ? (
        <span
          className="inline-flex min-w-0 items-start gap-2 text-sm font-medium text-red-700 dark:text-red-300"
          role="alert"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 wrap-anywhere">
            {t('privacy.exportError', { detail: error })}
          </span>
        </span>
      ) : null}
      {dialog}
    </div>
  )
}
