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
const secondRule = {
  ...rule,
  id: 'runtime~transient-cleanup',
  channel: 'transient-cleanup',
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
  it('moves the checkmark and pressed state when switching views with the keyboard', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('view=journal') || input.endsWith('/tests')) {
          return Response.json({ environment: 'development', rows: [] })
        }
        return Response.json({ environment: 'development', rules: [rule] })
      }),
    )
    renderAdminPanel(<LoggingPanel />, { confirmModal: true })
    const user = userEvent.setup()
    await screen.findByRole('spinbutton', {
      name: 'adminLogging.retentionDays',
    })
    const settings = screen.getByRole('button', {
      name: 'adminLogging.settings',
    })
    const tests = screen.getByRole('button', { name: 'adminLogging.tests' })
    const checkmark = 'svg.lucide-check[aria-hidden="true"]'

    expect(settings).toHaveAttribute('aria-pressed', 'true')
    expect(settings.querySelector(checkmark)).toBeVisible()
    expect(tests).toHaveAttribute('aria-pressed', 'false')
    expect(tests.querySelector(checkmark)).toBeNull()

    await user.tab()
    expect(settings).toHaveFocus()
    await user.tab()
    expect(tests).toHaveFocus()
    await user.keyboard('{Enter}')

    await screen.findByText('adminLoggingTests.noProbe')
    expect(settings).toHaveAttribute('aria-pressed', 'false')
    expect(settings.querySelector(checkmark)).toBeNull()
    expect(tests).toHaveAttribute('aria-pressed', 'true')
    expect(tests.querySelector(checkmark)).toBeVisible()
    expect(tests).toHaveFocus()
  })

  it('requires confirmation with the platform cutoff and opens a protected record on request', async () => {
    const preview = Promise.withResolvers<Response>()
    const saved = Promise.withResolvers<Response>()
    const fetcher = vi.fn(async (input: string, request?: RequestInit) => {
      if (request?.method === 'POST') {
        return preview.promise
      }
      if (request?.method === 'PATCH') {
        return saved.promise
      }
      if (input.includes('view=journal'))
        return Response.json({ rows: [row], next: null })
      if (input.includes('record='))
        return Response.json({ ...row, payload: 'fixture source message' })
      return Response.json({
        environment: 'development',
        rules: [rule, secondRule],
      })
    })
    vi.stubGlobal('fetch', fetcher)
    renderAdminPanel(<LoggingPanel />, { confirmModal: true })
    expectAdminPanelContract({ tabId: 'logging' })
    const user = userEvent.setup()
    const days = await screen.findByRole('spinbutton', {
      name: 'adminLogging.retentionDays',
    })
    expect(days).toHaveValue(30)
    const formSave = screen.getByRole('button', { name: 'adminLogging.save' })
    await user.click(days)
    await user.tab()
    expect(formSave).toHaveFocus()
    expect(formSave).toHaveAccessibleDescription(
      'adminLogging.changeRetentionToSave',
    )
    await user.keyboard('{Enter}')
    expect(
      fetcher.mock.calls.some(([, options]) => options?.method === 'PATCH'),
    ).toBe(false)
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
    const stream = screen.getByRole('combobox', { name: 'adminLogging.stream' })
    const save = screen.getByRole('button', { name: 'adminLogging.save' })
    await user.click(save)
    expect(stream).toBeDisabled()
    expect(days).toHaveAttribute('readonly')
    expect(save).toHaveAttribute('aria-disabled', 'true')
    expect(save).toHaveFocus()
    expect(save).toHaveAttribute('title', 'adminLogging.previewing')
    expect(status).toHaveTextContent('adminLogging.previewing')
    await user.keyboard('{Enter}')
    expect(
      fetcher.mock.calls.filter(([, options]) => options?.method === 'POST'),
    ).toHaveLength(1)
    await act(() =>
      preview.resolve(
        Response.json({
          cutoff: '2026-12-05T18:00:00.123Z',
          confirmation: 'preview',
        }),
      ),
    )
    const dialog = await screen.findByRole('alertdialog')
    expect(stream).toBeDisabled()
    expect(stream).toHaveAttribute('title', 'adminLogging.confirmBeforeSaving')
    expect(dialog).toHaveTextContent('Dec 5, 2026, 6:00:00.123 PM')
    expect(
      fetcher.mock.calls.some(([, options]) => options?.method === 'PATCH'),
    ).toBe(false)
    await user.click(
      within(dialog).getByRole('button', { name: 'adminLogging.save' }),
    )
    expect(save).toHaveAccessibleName('adminLogging.saving')
    expect(save).toHaveAttribute('aria-disabled', 'true')
    expect(save).toHaveFocus()
    expect(save).toHaveAttribute('title', 'adminLogging.saving')
    expect(stream).toBeDisabled()
    expect(status).toHaveTextContent('adminLogging.saving')
    await user.keyboard('{Enter}')
    expect(
      fetcher.mock.calls.filter(([, options]) => options?.method === 'PATCH'),
    ).toHaveLength(1)
    await act(() =>
      saved.resolve(
        Response.json({
          environment: 'development',
          rules: [{ ...rule, retentionDays: 5 }, secondRule],
        }),
      ),
    )
    expect(status).toHaveTextContent('adminLogging.saved')
    expect(save).toHaveFocus()
    expect(stream).toBeEnabled()
    await user.selectOptions(stream, secondRule.id)
    expect(days).toHaveValue(30)
    await user.selectOptions(stream, rule.id)
    expect(days).toHaveValue(5)
    expect(fetcher).toHaveBeenCalledWith(
      '/api/admin/logging',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ id: rule.id, days: 5, confirmation: 'preview' }),
      }),
    )
  })

  it('reports an empty journal in the same visible status as loading', async () => {
    const response = Promise.withResolvers<Response>()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('view=journal')) return response.promise
        return Response.json({ environment: 'development', rules: [rule] })
      }),
    )
    renderAdminPanel(<LoggingPanel />, { confirmModal: true })
    const journal = within(
      await screen.findByRole('region', { name: 'adminLogging.journal' }),
    )
    const status = journal.getByRole('status')
    expect(status).toHaveTextContent('adminLogging.journalLoading')

    await act(() => response.resolve(Response.json({ rows: [], next: null })))

    expect(journal.getByRole('status')).toBe(status)
    expect(status).toHaveTextContent('adminLogging.journalEmpty')
    expect(status).not.toHaveClass('sr-only')
    expect(status).toContainElement(
      journal.getByText('adminLogging.journalEmpty'),
    )
  })

  it('keeps an empty older page visible if loading the newest page is denied', async () => {
    const denied = Promise.withResolvers<Response>()
    let newestRequests = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        const query = new URL(input, window.location.origin).searchParams
        if (query.has('before')) return Response.json({ rows: [], next: null })
        if (query.has('view')) {
          newestRequests++
          return newestRequests === 1
            ? Response.json({ rows: [row], next })
            : denied.promise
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
    const empty = await journal.findByText('adminLogging.journalEmpty')
    const status = journal.getByRole('status')
    const newest = journal.getByRole('button', { name: 'adminLogging.newest' })
    await user.click(newest)

    expect(status).toHaveAttribute('aria-atomic', 'false')
    expect(status).toHaveTextContent('adminLogging.loadingNewest')
    expect(status).toContainElement(empty)
    await act(() => denied.resolve(new Response(null, { status: 403 })))

    expect(journal.getByRole('alert')).toHaveTextContent(
      'adminLogging.journalFailed',
    )
    expect(status).toContainElement(empty)
    expect(newest).toHaveFocus()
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

  it('discards a retention preview after switching to Tests', async () => {
    const preview = Promise.withResolvers<Response>()
    let previewSignal: AbortSignal | null | undefined
    const fetcher = vi.fn(async (input: string, options?: RequestInit) => {
      if (options?.method === 'POST') {
        previewSignal = options.signal
        return preview.promise
      }
      if (input.includes('view=journal') || input.endsWith('/tests')) {
        return Response.json({ environment: 'development', rows: [] })
      }
      return Response.json({ environment: 'development', rules: [rule] })
    })
    vi.stubGlobal('fetch', fetcher)
    renderAdminPanel(<LoggingPanel />, { confirmModal: true })
    const user = userEvent.setup()
    const days = await screen.findByRole('spinbutton', {
      name: 'adminLogging.retentionDays',
    })
    await user.clear(days)
    await user.type(days, '5')
    await user.click(screen.getByRole('button', { name: 'adminLogging.save' }))
    const tests = screen.getByRole('button', { name: 'adminLogging.tests' })
    await user.click(tests)
    expect(previewSignal?.aborted).toBe(true)
    await act(() =>
      preview.resolve(
        Response.json({
          cutoff: '2026-12-05T18:00:00Z',
          confirmation: 'old-preview',
        }),
      ),
    )
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(tests).toHaveFocus()
    expect(
      fetcher.mock.calls.some(([, options]) => options?.method === 'PATCH'),
    ).toBe(false)
  })

  it('reloads the current policies after an outstanding save settles when returning to Settings', async () => {
    const saved = Promise.withResolvers<Response>()
    let settingsReads = 0
    let retentionDays = 30
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, options?: RequestInit) => {
        if (options?.method === 'PATCH') {
          await saved.promise
          retentionDays = 35
          return Response.json({
            environment: 'development',
            rules: [{ ...rule, retentionDays }],
          })
        }
        if (input.includes('view=journal') || input.endsWith('/tests')) {
          return Response.json({ environment: 'development', rows: [] })
        }
        settingsReads++
        return Response.json({
          environment: 'development',
          rules: [{ ...rule, retentionDays }],
        })
      }),
    )
    renderAdminPanel(<LoggingPanel />, { confirmModal: true })
    const user = userEvent.setup()
    const days = await screen.findByRole('spinbutton', {
      name: 'adminLogging.retentionDays',
    })
    await user.clear(days)
    await user.type(days, '35')
    await user.click(screen.getByRole('button', { name: 'adminLogging.save' }))
    await user.click(screen.getByRole('button', { name: 'adminLogging.tests' }))
    const settings = screen.getByRole('button', {
      name: 'adminLogging.settings',
    })
    await user.click(settings)
    try {
      expect(screen.getByRole('status')).toHaveTextContent(
        'adminLogging.loading',
      )
      expect(settingsReads).toBe(1)
    } finally {
      await act(() => saved.resolve(new Response(null, { status: 200 })))
    }
    expect(
      await screen.findByRole('spinbutton', {
        name: 'adminLogging.retentionDays',
      }),
    ).toHaveValue(35)
    expect(settings).toHaveFocus()
    expect(settingsReads).toBe(2)
  })

  it('does not follow a late send response after leaving Tests', async () => {
    const sent = Promise.withResolvers<Response>()
    let sendSignal: AbortSignal | null | undefined
    const probe = {
      environment: 'development',
      reference: '66992a02-ad3a-4bdd-9eac-f51bdb8bfddb',
      sentAt: '2026-12-10T18:00:00Z',
      service: 'test-application',
    }
    const fetcher = vi.fn(async (input: string, options?: RequestInit) => {
      if (options?.method === 'POST') {
        sendSignal = options.signal
        return sent.promise
      }
      if (input.includes('view=journal') || input.includes('/tests')) {
        return Response.json({ environment: 'development', rows: [] })
      }
      return Response.json({ environment: 'development', rules: [rule] })
    })
    vi.stubGlobal('fetch', fetcher)
    renderAdminPanel(<LoggingPanel />, { confirmModal: true })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'adminLogging.tests' }))
    await screen.findByText('adminLoggingTests.noProbe')
    await user.click(
      screen.getByRole('button', { name: 'adminLoggingTests.send' }),
    )
    const settings = screen.getByRole('button', {
      name: 'adminLogging.settings',
    })
    await user.click(settings)
    expect(sendSignal?.aborted).toBe(true)
    await act(() => sent.resolve(Response.json(probe, { status: 202 })))
    expect(
      fetcher.mock.calls.some(([path]) => path.includes('reference=')),
    ).toBe(false)
    expect(settings).toHaveFocus()
  })

  it('locks the test reference while reporting progress and keeps keyboard focus on the active action', async () => {
    const loaded = Promise.withResolvers<Response>()
    const sent = Promise.withResolvers<Response>()
    const checked = Promise.withResolvers<Response>()
    const received = Promise.withResolvers<Response>()
    const probe = {
      environment: 'development',
      reference: '66992a02-ad3a-4bdd-9eac-f51bdb8bfddb',
      sentAt: '2026-12-10T18:00:00Z',
      service: 'test-application',
    }
    let posts = 0
    let checks = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, request?: RequestInit) => {
        if (request?.method === 'POST') {
          posts++
          return sent.promise
        }
        if (input.includes('reference=')) {
          checks++
          return checks === 1 ? checked.promise : received.promise
        }
        return loaded.promise
      }),
    )
    renderAdminPanel(<LoggingTests />)
    const user = userEvent.setup()
    const status = screen.getByRole('status')
    const probeType = screen.getByRole('combobox', {
      name: 'adminLoggingTests.probeType',
    })
    const reference = screen.getByRole('textbox', {
      name: 'adminLoggingTests.reference',
    })
    const send = screen.getByRole('button', { name: 'adminLoggingTests.send' })
    const check = screen.getByRole('button', {
      name: 'adminLoggingTests.check',
    })
    expect(status).toHaveTextContent('adminLoggingTests.loading')
    expect(reference).toHaveAttribute('readonly')
    expect(send).toBeDisabled()
    expect(check).toBeDisabled()
    await act(() =>
      loaded.resolve(
        Response.json({
          environment: 'development',
          rows: [
            {
              signal: 'traces',
              route: 'shared',
              receiver: 'Tempo',
              current: 'failed',
            },
          ],
        }),
      ),
    )
    expect(status).toHaveTextContent(
      'adminLoggingTests.noProbe adminLoggingTests.current. ' +
        'adminLoggingTests.receptionResult adminLoggingTests.sharedSignal adminLoggingTests.traces Tempo adminLoggingTests.failed',
    )
    expect(
      screen.getByRole('cell', { name: 'adminLoggingTests.failed' }),
    ).toBeVisible()
    const probeTypeHelp = screen.getByRole('button', {
      name: 'common.help: adminLoggingTests.probeType',
    })
    await user.tab()
    expect(probeTypeHelp).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(probeTypeHelp).toHaveAttribute('aria-expanded', 'true')
    await user.tab()
    expect(probeType).toHaveFocus()
    expect(probeType).toHaveAccessibleDescription(
      'adminLoggingTests.probeTypeHelp',
    )
    await user.click(
      screen.getByRole('button', {
        name: 'common.help: adminLoggingTests.reference',
      }),
    )
    expect(reference).toHaveAccessibleDescription(
      'adminLoggingTests.referenceHelp',
    )
    await user.type(reference, 'earlier-reference')
    await user.click(send)
    expect(send).toHaveAttribute('aria-disabled', 'true')
    expect(send).toHaveFocus()
    expect(status).toHaveTextContent('adminLoggingTests.sending')
    expect(reference).toHaveAttribute('readonly')
    expect(check).toBeDisabled()
    await user.keyboard('{Enter}')
    expect(posts).toBe(1)
    await act(() => sent.resolve(Response.json(probe, { status: 202 })))
    expect(reference).toHaveValue(probe.reference)
    expect(reference).toHaveAttribute('readonly')
    expect(status).toHaveTextContent('adminLoggingTests.sending')
    await act(() =>
      checked.resolve(
        Response.json({
          environment: 'development',
          probe,
          rows: [
            {
              signal: 'metrics',
              route: 'private',
              receiver: 'Prometheus',
              current: 'confirmed',
            },
          ],
        }),
      ),
    )
    expect(reference).not.toHaveAttribute('readonly')
    expect(status).toHaveTextContent(
      'adminLoggingTests.current. ' +
        'adminLoggingTests.receptionResult adminLoggingTests.privateSignal adminLoggingTests.metrics Prometheus adminLoggingTests.confirmed',
    )
    expect(screen.getByText(/Dec 10, 2026.*6:00:00 PM UTC/)).toBeInTheDocument()

    await user.click(check)
    expect(check).toHaveAttribute('aria-disabled', 'true')
    expect(check).toHaveFocus()
    expect(send).toBeDisabled()
    expect(reference).toHaveAttribute('readonly')
    expect(status).toHaveTextContent('adminLoggingTests.checking')
    await user.keyboard('{Enter}')
    expect(checks).toBe(2)
    await act(() => received.resolve(new Response(null, { status: 503 })))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'adminLoggingTests.unavailable',
    )
    expect(reference).toHaveValue(probe.reference)
    expect(reference).not.toHaveAttribute('readonly')
    expect(check).toHaveFocus()
    expect(check).not.toHaveAttribute('aria-disabled')
  })
})
