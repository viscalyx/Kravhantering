import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import LoggingPanel from '@/app/[locale]/admin/panels/logging-panel'
import LoggingTests from '@/app/[locale]/admin/panels/logging-tests'
import { AUTH_REAUTH_REQUIRED_EVENT } from '@/lib/auth/client-events'
import {
  expectAdminPanelContract,
  renderAdminPanel,
} from './helpers/admin-panel-contract'

vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations:
    (namespace: string) =>
    (key: string, values: Record<string, number | string> = {}) =>
      [`${namespace}.${key}`, ...Object.values(values)].join(' '),
}))

const rule = {
  id: 'runtime~security-audit',
  source: 'runtime',
  channel: 'security-audit',
  destinations: ['security-log'],
  allowedFields: ['event'],
  readerRoles: ['Platform log operator'],
  retentionDays: 30,
}
const row = {
  id: 'a'.repeat(64),
  source: 'runtime',
  channel: null,
  time: '2026-12-10T18:00:00.000Z',
  timeSource: 'received',
}
const olderRow = {
  ...row,
  id: 'b'.repeat(64),
  time: '2026-12-09T18:00:00.000Z',
  source: 'older source',
}
const next = `${row.time}~${row.id}`

afterEach(() => vi.unstubAllGlobals())

describe('LoggingPanel', () => {
  it('requires confirmation with the platform cutoff and opens a protected record on request', async () => {
    const saved = Promise.withResolvers<Response>()
    const fetcher = vi.fn(async (input: string, request?: RequestInit) => {
      if (request?.method === 'POST') {
        return Response.json({
          cutoff: '2026-12-05T18:00:00Z',
          confirmation: 'preview',
        })
      }
      if (request?.method === 'PATCH') {
        return saved.promise
      }
      if (input.includes('view=journal'))
        return Response.json({ rows: [row], next: null })
      if (input.includes('record='))
        return Response.json({ ...row, payload: 'fixture source message' })
      return Response.json({ environment: 'development', rules: [rule] })
    })
    vi.stubGlobal('fetch', fetcher)
    renderAdminPanel(<LoggingPanel />, { confirmModal: true })
    expectAdminPanelContract({ tabId: 'logging' })
    const user = userEvent.setup()
    const days = await screen.findByRole('spinbutton', {
      name: 'adminLogging.retentionDays',
    })
    expect(days).toHaveValue(30)
    const streamHelp = screen.getByRole('button', {
      name: 'common.help: adminLogging.stream',
    })
    expect(streamHelp).toHaveAttribute('aria-expanded', 'false')
    await user.click(streamHelp)
    expect(streamHelp).toHaveAttribute('aria-expanded', 'true')
    expect(
      screen.getByRole('combobox', { name: 'adminLogging.stream' }),
    ).toHaveAccessibleDescription('adminLogging.streamHelp')
    await user.click(
      screen.getByRole('button', {
        name: 'common.help: adminLogging.retentionDays',
      }),
    )
    expect(days).toHaveAccessibleDescription(/adminLogging.retentionHelp/)
    const retention = screen.getByRole('form', {
      name: 'adminLogging.retentionDays',
    })
    const status = within(retention).getByRole('status')
    expect(status).toBeEmptyDOMElement()
    expect(
      await screen.findByText('adminLogging.receivedTime'),
    ).toBeInTheDocument()
    expect(fetcher.mock.calls.some(([path]) => path.includes('record='))).toBe(
      false,
    )
    await user.click(
      screen.getByRole('button', { name: 'adminLogging.openRecord' }),
    )
    expect(
      await screen.findByText('fixture source message'),
    ).toBeInTheDocument()

    await user.clear(days)
    await user.type(days, '5')
    await user.click(screen.getByRole('button', { name: 'adminLogging.save' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent(/Dec 5, 2026/)
    expect(
      fetcher.mock.calls.some(([, options]) => options?.method === 'PATCH'),
    ).toBe(false)
    await user.click(
      within(dialog).getByRole('button', { name: 'adminLogging.save' }),
    )
    expect(
      screen.getByRole('button', { name: 'adminLogging.saving' }),
    ).toBeDisabled()
    await act(() =>
      saved.resolve(
        Response.json({
          environment: 'development',
          rules: [{ ...rule, retentionDays: 5 }],
        }),
      ),
    )
    expect(status).toHaveTextContent('adminLogging.saved')
    expect(fetcher).toHaveBeenCalledWith(
      '/api/admin/logging',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ id: rule.id, days: 5, confirmation: 'preview' }),
      }),
    )
  })

  it('locks journal actions while opening a record and retains the keyboard position on failure', async () => {
    const record = Promise.withResolvers<Response>()
    let recordRequests = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        const query = new URL(input, window.location.origin).searchParams
        if (query.has('record')) {
          recordRequests++
          if (recordRequests === 1) return record.promise
          return Response.json({ ...row, payload: 'fixture source message' })
        }
        if (query.has('view')) {
          return Response.json(
            query.has('before')
              ? {
                  rows: [row, olderRow],
                  next: `${olderRow.time}~${olderRow.id}`,
                }
              : { rows: [row], next },
          )
        }
        return Response.json({ environment: 'development', rules: [rule] })
      }),
    )
    renderAdminPanel(<LoggingPanel />, { confirmModal: true })
    const user = userEvent.setup()
    const journal = within(
      await screen.findByRole('region', { name: 'adminLogging.journal' }),
    )
    await user.click(
      await journal.findByRole('button', { name: 'adminLogging.older' }),
    )
    const buttons = journal.getAllByRole('button', {
      name: 'adminLogging.openRecord',
    })
    const [open, other] = buttons
    const older = journal.getByRole('button', { name: 'adminLogging.older' })
    const newest = journal.getByRole('button', { name: 'adminLogging.newest' })
    open.focus()
    await user.keyboard('{Enter}')
    expect(open).toHaveAccessibleName('adminLogging.openingRecord')
    expect(open).toHaveAttribute('aria-disabled', 'true')
    expect(open).toHaveFocus()
    expect(journal.getByRole('status')).toHaveTextContent(
      'adminLogging.openingRecord',
    )
    expect(other).toBeDisabled()
    expect(older).toBeDisabled()
    expect(newest).toBeDisabled()
    await user.keyboard('{Enter}')
    expect(recordRequests).toBe(1)

    await act(() => record.resolve(new Response(null, { status: 404 })))
    expect(journal.getByRole('alert')).toHaveTextContent(
      'adminLogging.journalFailed',
    )
    expect(open).toHaveFocus()
    expect(newest).toBeEnabled()

    await user.keyboard('{Enter}')
    expect(
      await journal.findByRole('heading', { name: 'adminLogging.record' }),
    ).toHaveFocus()
    expect(journal.getByText('fixture source message')).toBeInTheDocument()
    expect(journal.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the current rows when loading older records fails and allows a retry', async () => {
    const navigation = Promise.withResolvers<Response>()
    let olderRequests = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        const query = new URL(input, window.location.origin).searchParams
        if (query.has('before')) {
          olderRequests++
          if (olderRequests === 1) return navigation.promise
          return Response.json({ rows: [olderRow], next: null })
        }
        if (query.has('view')) return Response.json({ rows: [row], next })
        if (query.has('record')) {
          return Response.json({ ...row, payload: 'fixture source message' })
        }
        return Response.json({ environment: 'development', rules: [rule] })
      }),
    )
    renderAdminPanel(<LoggingPanel />, { confirmModal: true })
    const user = userEvent.setup()
    const journal = within(
      await screen.findByRole('region', { name: 'adminLogging.journal' }),
    )
    const open = await journal.findByRole('button', {
      name: 'adminLogging.openRecord',
    })
    await user.click(open)
    expect(
      await journal.findByText('fixture source message'),
    ).toBeInTheDocument()
    const older = journal.getByRole('button', { name: 'adminLogging.older' })
    await user.click(older)
    expect(older).toHaveAccessibleName('adminLogging.loadingOlder')
    expect(older).toHaveAttribute('aria-disabled', 'true')
    expect(older).toHaveFocus()
    expect(open).toBeDisabled()
    expect(
      journal.queryByText('fixture source message'),
    ).not.toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(olderRequests).toBe(1)

    await act(() => navigation.reject(new TypeError('Failed to fetch')))
    expect(journal.getByRole('alert')).toHaveTextContent(
      'adminLogging.journalFailed',
    )
    expect(open).toBeEnabled()
    expect(older).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(await journal.findByText(olderRow.source)).toBeInTheDocument()
    expect(
      journal.getByRole('heading', { name: 'adminLogging.journal' }),
    ).toHaveFocus()
    expect(
      journal.getByRole('button', { name: 'adminLogging.newest' }),
    ).toBeEnabled()
  })

  it('discards a late response when a retention change reloads the journal', async () => {
    const record = Promise.withResolvers<Response>()
    let recordSignal: AbortSignal | null | undefined
    let journalRequests = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, options?: RequestInit) => {
        if (options?.method === 'PATCH') {
          return Response.json({
            environment: 'development',
            rules: [{ ...rule, retentionDays: 35 }],
          })
        }
        if (input.includes('record=')) {
          recordSignal = options?.signal
          return record.promise
        }
        if (input.includes('view=journal')) {
          journalRequests++
          return Response.json({
            rows: [journalRequests === 1 ? row : olderRow],
            next: null,
          })
        }
        return Response.json({ environment: 'development', rules: [rule] })
      }),
    )
    renderAdminPanel(<LoggingPanel />, { confirmModal: true })
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: 'adminLogging.openRecord' }),
    )
    const days = screen.getByRole('spinbutton', {
      name: 'adminLogging.retentionDays',
    })
    await user.clear(days)
    await user.type(days, '35')
    await user.click(screen.getByRole('button', { name: 'adminLogging.save' }))
    expect(await screen.findByText(olderRow.source)).toBeInTheDocument()
    expect(recordSignal?.aborted).toBe(true)
    days.focus()
    await act(() =>
      record.resolve(Response.json({ ...row, payload: 'stale record' })),
    )
    expect(screen.queryByText('stale record')).not.toBeInTheDocument()
    expect(days).toHaveFocus()
  })

  it('aborts a pending record when leaving the journal and ignores a late unauthorized response', async () => {
    const record = Promise.withResolvers<Response>()
    let recordSignal: AbortSignal | null | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, options?: RequestInit) => {
        if (input.includes('record=')) {
          recordSignal = options?.signal
          return record.promise
        }
        if (input.includes('view=journal')) {
          return Response.json({ rows: [row], next: null })
        }
        if (input.endsWith('/tests')) {
          return Response.json({ environment: 'development', rows: [] })
        }
        return Response.json({ environment: 'development', rules: [rule] })
      }),
    )
    renderAdminPanel(<LoggingPanel />, { confirmModal: true })
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: 'adminLogging.openRecord' }),
    )
    const tests = screen.getByRole('button', { name: 'adminLogging.tests' })
    await user.click(tests)
    expect(recordSignal?.aborted).toBe(true)

    const reauthenticate = vi.fn()
    window.addEventListener(AUTH_REAUTH_REQUIRED_EVENT, reauthenticate)
    try {
      await act(() => record.resolve(new Response(null, { status: 401 })))
      expect(reauthenticate).not.toHaveBeenCalled()
      expect(tests).toHaveFocus()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    } finally {
      window.removeEventListener(AUTH_REAUTH_REQUIRED_EVENT, reauthenticate)
    }
  })

  it('discloses reference help and announces the outcome of a test observation', async () => {
    const sent = Promise.withResolvers<Response>()
    const checked = Promise.withResolvers<Response>()
    const probe = {
      environment: 'development',
      reference: '66992a02-ad3a-4bdd-9eac-f51bdb8bfddb',
      sentAt: '2026-12-10T18:00:00Z',
      service: 'test-application',
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, request?: RequestInit) => {
        if (request?.method === 'POST') return sent.promise
        if (input.includes('reference=')) return checked.promise
        return Response.json({ environment: 'development', rows: [] })
      }),
    )
    renderAdminPanel(<LoggingTests />)
    const user = userEvent.setup()
    const status = screen.getByRole('status')
    expect(status).toBeEmptyDOMElement()
    expect(await screen.findByText('adminLoggingTests.noProbe')).toBe(status)
    await user.click(
      screen.getByRole('button', {
        name: 'common.help: adminLoggingTests.reference',
      }),
    )
    const reference = screen.getByRole('textbox', {
      name: 'adminLoggingTests.reference',
    })
    expect(reference).toHaveAccessibleDescription(
      'adminLoggingTests.referenceHelp',
    )
    await user.click(
      screen.getByRole('button', { name: 'adminLoggingTests.send' }),
    )
    expect(
      screen.getByRole('button', { name: 'adminLoggingTests.sending' }),
    ).toBeDisabled()
    expect(status).toBeEmptyDOMElement()
    await act(async () => {
      sent.resolve(Response.json(probe, { status: 202 }))
      checked.resolve(
        Response.json({ environment: 'development', probe, rows: [] }),
      )
    })
    expect(reference).toHaveValue(probe.reference)
    expect(status).toHaveTextContent('adminLoggingTests.checked')
    expect(screen.getByText(/Dec 10, 2026.*6:00:00 PM UTC/)).toBeInTheDocument()
  })
})
