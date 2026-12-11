'use client'

import { useTranslations } from 'next-intl'
import { type FormEvent, useEffect, useId, useState } from 'react'
import LoggingFieldLabel from '@/app/[locale]/admin/panels/logging-field-label'
import { useLoggingDateFormatter } from '@/app/[locale]/admin/panels/use-logging-date-formatter'
import { apiFetch } from '@/lib/http/api-fetch'
import {
  type TelemetryDeliveryStatus,
  type TelemetryProbe,
  telemetryTestPath,
} from '@/lib/observability/telemetry-delivery-contract'

const buttonClass =
  'min-h-11 rounded border border-gray-300 px-3 py-2 font-medium disabled:opacity-50 dark:border-gray-600'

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
  const [status, setStatus] = useState<TelemetryDeliveryStatus>()
  const [reference, setReference] = useState('')
  const [pending, setPending] = useState<'load' | 'send' | 'check' | null>(
    'load',
  )
  const [error, setError] = useState(false)
  const statusText =
    !pending && !error && status ? t(status.probe ? 'checked' : 'noProbe') : ''

  useEffect(() => {
    const controller = new AbortController()
    readStatus(undefined, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) {
          setStatus(result)
          setReference(result.probe?.reference ?? '')
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) setPending(null)
      })
    return () => controller.abort()
  }, [])

  async function update(
    pendingAction: 'send' | 'check',
    action: () => Promise<TelemetryDeliveryStatus>,
  ) {
    setError(false)
    setPending(pendingAction)
    try {
      setStatus(await action())
    } catch {
      setError(true)
    } finally {
      setPending(null)
    }
  }

  function send() {
    void update('send', async () => {
      const response = await apiFetch(telemetryTestPath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      if (!response.ok) throw new Error('Telemetry probe unavailable')
      const probe = (await response.json()) as TelemetryProbe
      setReference(probe.reference)
      return readStatus(probe.reference)
    })
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void update('check', () => readStatus(reference.trim() || undefined))
  }

  function time(value?: string) {
    if (!value) return t('unknown')
    return <time dateTime={value}>{dates.format(new Date(value))} UTC</time>
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      <p>{t('description')}</p>
      <button
        className={buttonClass}
        disabled={pending !== null}
        onClick={send}
        type="button"
      >
        {t(pending === 'send' ? 'sending' : 'send')}
      </button>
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
            className="min-h-11 w-80 max-w-full rounded border border-gray-300 px-3 py-2 dark:border-gray-600"
            id={referenceId}
            maxLength={36}
            name="reference"
            onChange={event => setReference(event.target.value)}
            spellCheck={false}
            value={reference}
          />
        </div>
        <button
          className={buttonClass}
          disabled={pending !== null}
          type="submit"
        >
          {t(pending === 'check' ? 'checking' : 'check')}
        </button>
      </form>
      {pending === 'load' && <p>{t('loading')}</p>}
      <p className={statusText ? undefined : 'sr-only'} role="status">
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
                      key={`${row.route ?? 'security'}:${row.signal}`}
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
