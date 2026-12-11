'use client'

import { Check, LoaderCircle } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import {
  type FormEvent,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import LoggingFieldLabel from '@/app/[locale]/admin/panels/logging-field-label'
import { useLoggingDateFormatter } from '@/app/[locale]/admin/panels/use-logging-date-formatter'
import { useConfirmModal } from '@/components/ConfirmModal'
import { dispatchAuthReauthRequired } from '@/lib/auth/client-events'
import { apiFetch } from '@/lib/http/api-fetch'
import {
  MAX_LOG_RETENTION_DAYS,
  PLATFORM_LOGGING_API,
  type PlatformLogPage,
  type PlatformLogRetentionPreview,
  type PlatformLogRow,
  type PlatformLogSettings,
} from '@/lib/observability/platform-logging-contract'

const LoggingTests = dynamic(() => import('./logging-tests'))

const controlClass =
  'rounded border border-gray-300 bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800'
const buttonClass =
  'rounded border border-gray-300 px-3 py-2 font-medium disabled:opacity-50 dark:border-gray-600'

function platformLoggingRequest<T>(
  query = '',
  options?: RequestInit,
): Promise<T> {
  return apiFetch(`${PLATFORM_LOGGING_API}${query}`, options).then(response => {
    if (!response.ok) throw new Error('Platform logging request failed')
    return response.json() as Promise<T>
  })
}

// A dispatched save can commit after navigation. Its response settles before
// a reopened settings view reads the policies again.
let pendingRetentionSave: Promise<Response> | undefined

type JournalLoad =
  | {
      kind: 'journalLoading' | 'loadingOlder' | 'loadingNewest'
      cursor: string | null
    }
  | { kind: 'openingRecord'; recordId: string }

function Journal() {
  const t = useTranslations('adminLogging')
  const dates = useLoggingDateFormatter()
  const captionId = useId()
  const detailsId = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const detailRef = useRef<HTMLHeadingElement>(null)
  const detailFocusOrigin = useRef<Element | null>(null)
  const request = useRef<AbortController | null>(null)
  const [page, setPage] = useState<
    (PlatformLogPage & { cursor: string | null }) | null
  >(null)
  const [detail, setDetail] = useState<
    (PlatformLogRow & { payload: unknown }) | null
  >(null)
  const [error, setError] = useState(false)
  const [pending, setPending] = useState<JournalLoad | null>({
    kind: 'journalLoading',
    cursor: null,
  })
  const busy = pending !== null
  const pendingLabel = pending ? t(pending.kind) : undefined
  const showEmpty = page?.rows.length === 0
  const showStatus = pending?.kind === 'journalLoading' || showEmpty
  const openingRecordId = pending?.kind === 'openingRecord' && pending.recordId
  const journalButtonClass = `${buttonClass} aria-disabled:opacity-50`

  const load = useCallback(
    async (target: JournalLoad, trigger?: HTMLButtonElement) => {
      if (request.current) return
      const controller = new AbortController()
      request.current = controller
      const activeElement = document.activeElement
      const { signal } = controller
      setPending(target)
      setDetail(null)
      setError(false)
      try {
        if (target.kind === 'openingRecord') {
          const query = new URLSearchParams({ record: target.recordId })
          const result = await platformLoggingRequest<
            PlatformLogRow & { payload: unknown }
          >(`?${query}`, { signal })
          if (signal.aborted) return
          if (result.id !== target.recordId) {
            throw new Error('Unexpected log record')
          }
          if (activeElement === trigger || activeElement === document.body) {
            detailFocusOrigin.current = activeElement
          }
          setDetail(result)
        } else {
          const query = new URLSearchParams({ view: 'journal' })
          if (target.cursor) query.set('before', target.cursor)
          const result = await platformLoggingRequest<PlatformLogPage>(
            `?${query}`,
            { signal },
          )
          if (signal.aborted) return
          setPage({ ...result, cursor: target.cursor })
          if (trigger === document.activeElement) headingRef.current?.focus()
        }
      } catch {
        if (!signal.aborted) setError(true)
      } finally {
        if (!signal.aborted) {
          request.current = null
          setPending(null)
        }
      }
    },
    [],
  )

  useEffect(() => {
    void load({ kind: 'journalLoading', cursor: null })
    return () => {
      request.current?.abort()
      request.current = null
    }
  }, [load])

  useEffect(() => {
    if (!detail) return
    if (detailFocusOrigin.current === document.activeElement) {
      detailRef.current?.focus()
    }
    detailFocusOrigin.current = null
  }, [detail])

  return (
    <section aria-labelledby={captionId} className="space-y-3">
      <h3
        className="font-semibold"
        id={captionId}
        ref={headingRef}
        tabIndex={-1}
      >
        {t('journal')}
      </h3>
      {error && <p role="alert">{t('journalFailed')}</p>}
      <p
        aria-atomic={false}
        className={showStatus ? undefined : 'sr-only'}
        role="status"
      >
        <span className={showEmpty ? 'sr-only' : undefined}>
          {pendingLabel}
        </span>
        {showEmpty && <span key={page.cursor}>{t('journalEmpty')}</span>}
      </p>
      {!!page?.rows.length && (
        <div className="overflow-x-auto">
          <table className="w-full table-fixed wrap-break-word text-left text-sm">
            <thead>
              <tr>
                <th className="p-2" scope="col">
                  {t('timeUtc')}
                </th>
                <th className="p-2" scope="col">
                  {t('source')}
                </th>
                <th className="p-2" scope="col">
                  {t('channel')}
                </th>
                <th className="p-2" scope="col">
                  {t('record')}
                </th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map(row => (
                <tr
                  className="border-t border-gray-200 dark:border-gray-700"
                  key={row.id}
                >
                  <th className="p-2 font-normal" scope="row">
                    <time dateTime={row.time}>
                      {dates.format(new Date(row.time))}
                    </time>
                    {row.timeSource === 'received' && (
                      <span className="ms-2">{t('receivedTime')}</span>
                    )}
                  </th>
                  <td className="p-2">{row.source}</td>
                  <td className="p-2">{row.channel ?? t('missingChannel')}</td>
                  <td className="p-2">
                    <button
                      aria-controls={
                        detail?.id === row.id ? detailsId : undefined
                      }
                      aria-disabled={openingRecordId === row.id || undefined}
                      className={journalButtonClass}
                      disabled={busy && openingRecordId !== row.id}
                      onClick={event =>
                        void load(
                          { kind: 'openingRecord', recordId: row.id },
                          event.currentTarget,
                        )
                      }
                      title={pendingLabel}
                      type="button"
                    >
                      {t(
                        openingRecordId === row.id
                          ? 'openingRecord'
                          : 'openRecord',
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {page?.cursor && (
          <button
            aria-disabled={pending?.kind === 'loadingNewest' || undefined}
            className={journalButtonClass}
            disabled={busy && pending.kind !== 'loadingNewest'}
            onClick={event =>
              void load(
                { kind: 'loadingNewest', cursor: null },
                event.currentTarget,
              )
            }
            title={pendingLabel}
            type="button"
          >
            {t(pending?.kind === 'loadingNewest' ? 'loadingNewest' : 'newest')}
          </button>
        )}
        {page?.next && (
          <button
            aria-disabled={pending?.kind === 'loadingOlder' || undefined}
            className={journalButtonClass}
            disabled={busy && pending.kind !== 'loadingOlder'}
            onClick={event =>
              void load(
                { kind: 'loadingOlder', cursor: page.next },
                event.currentTarget,
              )
            }
            title={pendingLabel}
            type="button"
          >
            {t(pending?.kind === 'loadingOlder' ? 'loadingOlder' : 'older')}
          </button>
        )}
      </div>
      {detail && (
        <section
          aria-labelledby={`${detailsId}-title`}
          className="max-w-full overflow-auto rounded border border-gray-300 p-3 dark:border-gray-600"
          id={detailsId}
        >
          <h4
            className="font-semibold"
            id={`${detailsId}-title`}
            ref={detailRef}
            tabIndex={-1}
          >
            {t('record')}
          </h4>
          <pre className="whitespace-pre-wrap wrap-break-word text-sm">
            {typeof detail.payload === 'string'
              ? detail.payload
              : JSON.stringify(detail.payload, null, 2)}
          </pre>
        </section>
      )}
    </section>
  )
}

function LoggingSettings() {
  const t = useTranslations('adminLogging')
  const dates = useLoggingDateFormatter('milliseconds')
  const { confirm } = useConfirmModal()
  const streamId = useId()
  const daysId = useId()
  const request = useRef<AbortController | null>(null)
  const [settings, setSettings] = useState<PlatformLogSettings | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [loadError, setLoadError] = useState(false)
  const [revision, setRevision] = useState(0)
  const [pending, setPending] = useState<
    'previewing' | 'confirming' | 'saving' | null
  >(null)
  const [status, setStatus] = useState<'saved' | 'failed' | null>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const selected =
    settings?.rules.find(rule => rule.id === selectedId) ?? settings?.rules[0]
  const days = draft ?? String(selected?.retentionDays ?? '')
  const pendingLabel =
    pending === 'previewing' || pending === 'saving' ? t(pending) : undefined
  const pendingReason =
    pending === 'confirming' ? t('confirmBeforeSaving') : pendingLabel
  const unchanged = Number(days) === selected?.retentionDays
  const saveDisabledReason =
    pendingReason ?? (unchanged ? t('changeRetentionToSave') : undefined)
  const statusText = pendingLabel ?? (status === 'saved' ? t('saved') : '')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      if (pendingRetentionSave) await pendingRetentionSave.catch(() => {})
      if (signal.aborted) return
      try {
        const result = await platformLoggingRequest<PlatformLogSettings>('', {
          signal,
        })
        if (!signal.aborted) setSettings(result)
      } catch {
        if (!signal.aborted) setLoadError(true)
      }
    }
    void load()
    return () => {
      controller.abort()
      request.current?.abort()
    }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || request.current || Number(days) === selected.retentionDays)
      return

    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    const anchorEl = event.currentTarget.querySelector<HTMLButtonElement>(
      'button[type=submit]',
    )
    setStatus(null)
    try {
      const retention = { id: selected.id, days: Number(days) }
      const headers = { 'Content-Type': 'application/json' }
      let confirmation: string | undefined
      if (retention.days < selected.retentionDays) {
        setPending('previewing')
        const preview =
          await platformLoggingRequest<PlatformLogRetentionPreview>('', {
            method: 'POST',
            body: JSON.stringify(retention),
            headers,
            signal,
          })
        if (signal.aborted) return
        setPending('confirming')
        const approved = await confirm({
          title: t('confirmTitle'),
          message: t('confirmCutoff', {
            cutoff: dates.format(new Date(preview.cutoff)),
          }),
          confirmText: t('save'),
          cancelText: t('cancel'),
          variant: 'danger',
          icon: 'caution',
          anchorEl,
        })
        if (!approved || signal.aborted) return
        confirmation = preview.confirmation
      }

      setPending('saving')
      pendingRetentionSave = apiFetch(
        PLATFORM_LOGGING_API,
        {
          method: 'PATCH',
          body: JSON.stringify({ ...retention, confirmation }),
          headers,
        },
        { handleResponse: false },
      )
      const response = await pendingRetentionSave.finally(() => {
        pendingRetentionSave = undefined
      })
      if (signal.aborted) return
      if (response.status === 401) {
        dispatchAuthReauthRequired('api_unauthorized')
      }
      if (!response.ok) throw new Error('Platform logging request failed')
      const result = (await response.json()) as PlatformLogSettings
      if (signal.aborted) return
      setSettings(result)
      setDraft(null)
      setRevision(previous => previous + 1)
      setStatus('saved')
    } catch {
      if (!signal.aborted) setStatus('failed')
    } finally {
      if (!signal.aborted) {
        request.current = null
        setPending(null)
      }
    }
  }

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold">{t('settings')}</h2>
      {loadError && <p role="alert">{t('loadFailed')}</p>}
      {!settings && !loadError && <p role="status">{t('loading')}</p>}
      {settings && selected && (
        <>
          <div className="space-y-2">
            <LoggingFieldLabel
              fieldId={streamId}
              help={t('streamHelp')}
              label={t('stream')}
            />
            <select
              aria-describedby={`${streamId}-help`}
              className={`${controlClass} max-w-full disabled:opacity-50`}
              disabled={pending !== null}
              id={streamId}
              onChange={event => {
                if (request.current) return
                setSelectedId(event.target.value)
                setDraft(null)
                setStatus(null)
              }}
              title={pendingReason}
              value={selected.id}
            >
              {settings.rules.map(rule => (
                <option key={rule.id} value={rule.id}>
                  {rule.source} / {rule.channel ?? t('unclassified')}
                </option>
              ))}
            </select>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ['environment', settings.environment],
                ['source', selected.source],
                ['channel', selected.channel ?? t('unclassified')],
                ['receivers', selected.destinations.join(', ')],
                ['allowedFields', selected.allowedFields.join(', ')],
                ['readerRoles', selected.readerRoles.join(', ')],
              ] as const
            ).map(([label, value]) => (
              <div className="min-w-0" key={label}>
                <dt className="font-medium">{t(label)}</dt>
                <dd className="wrap-break-word">{value}</dd>
              </div>
            ))}
          </dl>
          <form
            action={PLATFORM_LOGGING_API}
            aria-labelledby={`${daysId}-label`}
            className="space-y-2"
            method="post"
            onSubmit={submit}
          >
            <LoggingFieldLabel
              fieldId={daysId}
              help={t('retentionHelp', { max: MAX_LOG_RETENTION_DAYS })}
              label={t('retentionDays')}
            />
            <div className="flex flex-wrap items-baseline gap-2">
              <input
                aria-describedby={`${daysId}-help`}
                className={`${controlClass} w-32 read-only:opacity-50`}
                id={daysId}
                max={MAX_LOG_RETENTION_DAYS}
                min={1}
                name="days"
                onChange={event => {
                  if (request.current) return
                  setDraft(event.target.value)
                  setStatus(null)
                }}
                readOnly={pending !== null}
                required
                title={pendingReason}
                type="number"
                value={days}
              />
              <button
                aria-disabled={Boolean(saveDisabledReason) || undefined}
                className={`${buttonClass} aria-disabled:opacity-50`}
                title={saveDisabledReason}
                type="submit"
              >
                {pendingLabel ?? t('save')}
              </button>
            </div>
            {unchanged && pending === null && status !== 'saved' && (
              <p className="text-sm text-gray-700 dark:text-gray-300">
                {saveDisabledReason}
              </p>
            )}
            {status === 'failed' && <p role="alert">{t('saveFailed')}</p>}
            <p
              className={status === 'saved' ? undefined : 'sr-only'}
              role="status"
            >
              {statusText}
            </p>
          </form>
          <Journal key={revision} />
        </>
      )}
    </div>
  )
}

export default function LoggingPanel() {
  const t = useTranslations('adminLogging')
  const admin = useTranslations('admin')
  const [view, setView] = useState<'settings' | 'tests'>('settings')

  return (
    <section
      aria-labelledby="logging-tab"
      className="space-y-5"
      id="logging-panel"
      role="tabpanel"
    >
      <div className="flex flex-wrap gap-2">
        {(['settings', 'tests'] as const).map(option => (
          <button
            aria-pressed={view === option}
            className={`${buttonClass} inline-flex min-h-11 items-center gap-2 aria-pressed:bg-secondary-100 dark:aria-pressed:bg-secondary-900`}
            key={option}
            onClick={() => setView(option)}
            type="button"
          >
            <span className="size-4 shrink-0">
              {view === option && (
                <Check aria-hidden="true" className="size-4" />
              )}
            </span>
            {t(option)}
          </button>
        ))}
      </div>
      {view === 'settings' ? (
        <LoggingSettings />
      ) : (
        <Suspense
          fallback={
            <p
              className="flex items-center gap-2 text-secondary-600 dark:text-secondary-300"
              role="status"
            >
              <LoaderCircle
                aria-hidden="true"
                className="size-4 shrink-0 motion-safe:animate-spin"
              />
              {admin('panelLoading', { tab: t('tests') })}
            </p>
          }
        >
          <LoggingTests />
        </Suspense>
      )}
    </section>
  )
}
