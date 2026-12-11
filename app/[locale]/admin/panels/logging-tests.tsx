'use client'

import { useTranslations } from 'next-intl'
import {
  type FormEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import LoggingFieldLabel from '@/app/[locale]/admin/panels/logging-field-label'
import { useLoggingDateFormatter } from '@/app/[locale]/admin/panels/use-logging-date-formatter'
import { apiFetch } from '@/lib/http/api-fetch'
import {
  type TelemetryDeliveryStatus,
  type TelemetryLogProbeType,
  type TelemetryProbe,
  telemetryLogProbeTypes,
  telemetryTestPath,
} from '@/lib/observability/telemetry-delivery-contract'

const buttonClass =
  'min-h-11 rounded border border-gray-300 px-3 py-2 font-medium disabled:opacity-50 aria-disabled:opacity-50 dark:border-gray-600'

async function readStatus(reference?: string, signal?: AbortSignal) {
  const query = reference ? `?${new URLSearchParams({ reference })}` : ''
  const response = await apiFetch(`${telemetryTestPath}${query}`, { signal })
  if (!response.ok) throw new Error('Telemetry delivery evidence unavailable')
  return response.json() as Promise<TelemetryDeliveryStatus>
}

export default function LoggingTests() {
  const t = useTranslations('adminLoggingTests')
  const dates = useLoggingDateFormatter()
  const referenceId = useId()
  const probeTypeId = useId()
  const request = useRef<AbortController | null>(null)
  const [status, setStatus] = useState<TelemetryDeliveryStatus>()
  const [reference, setReference] = useState('')
  const [probeType, setProbeType] = useState<TelemetryLogProbeType>()
  const [pending, setPending] = useState<
    'initial' | 'load' | 'send' | 'check' | null
  >('initial')
  const [error, setError] = useState(false)
  const progress = {
    initial: undefined,
    load: 'loading',
    send: 'sending',
    check: 'checking',
  } as const
  const progressKey = pending ? progress[pending] : undefined
  const pendingLabel = progressKey ? t(progressKey) : undefined
  const statusText =
    pendingLabel ??
    (!pending && !error && status
      ? t(status.probe ? 'checked' : 'noProbe')
      : '')

  const update = useCallback(
    async (
      action: 'load' | 'send' | 'check',
      selectedReference?: string,
      type?: TelemetryLogProbeType,
    ) => {
      if (request.current) return
      const controller = new AbortController()
      request.current = controller
      const { signal } = controller
      setError(false)
      setPending(action)

      try {
        if (action === 'send') {
          const response = await apiFetch(telemetryTestPath, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type }),
            signal,
          })
          if (signal.aborted) return
          if (!response.ok) throw new Error('Telemetry probe unavailable')
          const probe = (await response.json()) as TelemetryProbe
          if (signal.aborted) return
          selectedReference = probe.reference
          setReference(selectedReference)
        }
        const result = await readStatus(selectedReference, signal)
        if (signal.aborted) return
        if (action === 'load') setReference(result.probe?.reference ?? '')
        setStatus(result)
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
    void update('load')
    return () => {
      request.current?.abort()
      request.current = null
    }
  }, [update])

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void update('check', reference.trim() || undefined)
  }

  function time(value?: string) {
    if (!value) return t('unknown')
    return <time dateTime={value}>{dates.format(new Date(value))} UTC</time>
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      <p>{t('description')}</p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0">
          <LoggingFieldLabel
            fieldId={probeTypeId}
            help={t('probeTypeHelp')}
            label={t('probeType')}
          />
          <select
            aria-describedby={`${probeTypeId}-help`}
            className="min-h-11 max-w-full rounded border border-gray-300 px-3 py-2 disabled:opacity-50 dark:border-gray-600"
            disabled={pending !== null}
            id={probeTypeId}
            onChange={({ target }) => {
              setProbeType(
                telemetryLogProbeTypes.find(type => type === target.value),
              )
            }}
            title={pending === 'initial' ? t('loading') : pendingLabel}
            value={probeType ?? ''}
          >
            <option value="">{t('fullProbe')}</option>
            {telemetryLogProbeTypes.map(type => (
              <option key={type} value={type}>
                {t(type)}
              </option>
            ))}
          </select>
        </div>
        <button
          aria-disabled={pending === 'send' || undefined}
          className={buttonClass}
          disabled={pending !== null && pending !== 'send'}
          onClick={() => void update('send', undefined, probeType)}
          title={pendingLabel}
          type="button"
        >
          {t(pending === 'send' ? 'sending' : 'send')}
        </button>
      </div>
      <form className="flex flex-wrap items-end gap-3" onSubmit={search}>
        <div className="min-w-0">
          <LoggingFieldLabel
            fieldId={referenceId}
            help={t('referenceHelp')}
            label={t('reference')}
          />
          <input
            aria-describedby={`${referenceId}-help`}
            autoCapitalize="none"
            autoCorrect="off"
            className="min-h-11 w-80 max-w-full rounded border border-gray-300 px-3 py-2 read-only:opacity-50 dark:border-gray-600"
            id={referenceId}
            maxLength={36}
            name="reference"
            onChange={event => {
              if (!request.current) setReference(event.target.value)
            }}
            readOnly={pending !== null}
            spellCheck={false}
            title={pendingLabel}
            value={reference}
          />
        </div>
        <button
          aria-disabled={pending === 'check' || undefined}
          className={buttonClass}
          disabled={pending !== null && pending !== 'check'}
          title={pendingLabel}
          type="submit"
        >
          {t(pending === 'check' ? 'checking' : 'check')}
        </button>
      </form>
      <p
        className={
          pending === 'load' || (!pending && statusText) ? undefined : 'sr-only'
        }
        role="status"
      >
        {statusText}
      </p>
      {error && <p role="alert">{t('unavailable')}</p>}
      {status && (
        <>
          <dl className="grid gap-2 sm:grid-cols-2">
            <div>
              <dt className="font-medium">{t('environment')}</dt>
              <dd>{status.environment}</dd>
            </div>
            {status.probe && (
              <div>
                <dt className="font-medium">{t('sent')}</dt>
                <dd>{time(status.probe.sentAt)}</dd>
              </div>
            )}
          </dl>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="text-left font-semibold">
                {t('results')}
              </caption>
              <thead>
                <tr>
                  {(
                    [
                      'signal',
                      'receiver',
                      'handoff',
                      'receipt',
                      'current',
                      'selectedReceipt',
                    ] as const
                  ).map(key => (
                    <th className="p-2" key={key} scope="col">
                      {t(key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {status.rows.map(row => {
                  const target =
                    row.route === 'private'
                      ? status.probe?.private
                      : status.probe
                  return (
                    <tr
                      className="border-t border-gray-200 dark:border-gray-700"
                      key={`${row.route ?? 'platform'}:${row.signal}`}
                    >
                      <th className="p-2 font-medium" scope="row">
                        {row.route
                          ? t(
                              row.route === 'private'
                                ? 'privateSignal'
                                : 'sharedSignal',
                              {
                                signal: t(row.signal),
                              },
                            )
                          : t(row.signal)}
                      </th>
                      <td className="p-2">{row.receiver}</td>
                      <td className="p-2">
                        {row.handoff ? (
                          <>
                            {t(row.handoff.outcome)} · {time(row.handoff.at)} ·{' '}
                            {row.handoff.receiver}
                          </>
                        ) : (
                          t('unknown')
                        )}
                      </td>
                      <td className="p-2">
                        {time(row.lastReceipt?.receivedAt)}
                      </td>
                      <td className="p-2">{t(row.current)}</td>
                      <td className="p-2">
                        {time(row.probeReceipt)}
                        {row.probeReceipt &&
                          row.signal === 'traces' &&
                          target?.traceId && (
                            <code className="block wrap-break-all">
                              {target.traceId}
                            </code>
                          )}
                        {row.probeReceipt &&
                          row.signal === 'metrics' &&
                          target?.metricValue && (
                            <code className="block">{target.metricValue}</code>
                          )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
