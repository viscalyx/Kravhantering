import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import LoggingPanel from '@/app/[locale]/admin/panels/logging-panel'
import {
  expectAdminPanelContract,
  renderAdminPanel,
} from './helpers/admin-panel-contract'

vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations:
    (namespace: string) => (key: string, values?: { cutoff: string }) =>
      `${namespace}.${key}${values ? ` ${values.cutoff}` : ''}`,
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
    const fetcher = vi.fn(async (input: string, request?: RequestInit) => {
      if (request?.method === 'POST') {
        return Response.json({
          cutoff: '2026-12-05T18:00:00Z',
          confirmation: 'preview',
        })
      }
      if (request?.method === 'PATCH') {
        return Response.json({
          environment: 'development',
          rules: [{ ...rule, retentionDays: 5 }],
        })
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
    expect(await screen.findByText('adminLogging.saved')).toBeInTheDocument()
    expect(fetcher).toHaveBeenCalledWith(
      '/api/admin/logging',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ id: rule.id, days: 5, confirmation: 'preview' }),
      }),
    )
  })
})
