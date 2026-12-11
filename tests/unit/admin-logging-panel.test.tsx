import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import LoggingPanel from '@/app/[locale]/admin/panels/logging-panel'
import LoggingTests from '@/app/[locale]/admin/panels/logging-tests'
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
