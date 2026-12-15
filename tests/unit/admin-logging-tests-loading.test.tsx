import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import LoggingPanel from '@/app/[locale]/admin/panels/logging-panel'
import { pendingFetch, renderAdminPanel } from './helpers/admin-panel-contract'

const moduleLoad = vi.hoisted(() => Promise.withResolvers<void>())

// Next.js aliases this import to its Suspense-enabled App Router implementation.
vi.mock('next/dynamic', () => import('next/dist/api/app-dynamic'))

vi.mock('@/app/[locale]/admin/panels/logging-tests', async importOriginal => {
  await moduleLoad.promise
  return importOriginal()
})

vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations:
    (namespace: string) =>
    (key: string, values: Record<string, number | string> = {}) =>
      [`${namespace}.${key}`, ...Object.values(values)].join(' '),
}))

afterEach(() => vi.unstubAllGlobals())

it('shows a decorative loading icon and keeps focus on Tests while the view loads', async () => {
  vi.stubGlobal('fetch', async (input: string) =>
    input.endsWith('/tests')
      ? Response.json({ environment: 'development', rows: [] })
      : pendingFetch(),
  )
  renderAdminPanel(<LoggingPanel />, { confirmModal: true })
  const settings = screen.getByRole('button', { name: 'adminLogging.settings' })
  const tests = screen.getByRole('button', { name: 'adminLogging.tests' })
  const user = userEvent.setup()

  await user.tab()
  expect(settings).toHaveFocus()
  await user.tab()
  expect(tests).toHaveFocus()
  await user.keyboard('{Enter}')

  const pending = screen.getByRole('status')
  expect(pending).toHaveTextContent(/^admin\.panelLoading adminLogging\.tests$/)
  expect(tests).toHaveFocus()
  expect(pending.querySelector('svg[aria-hidden="true"]')).toBeVisible()

  await act(() => moduleLoad.resolve())
  await screen.findByText('adminLoggingTests.noProbe')
  expect(pending).not.toBeInTheDocument()
  expect(tests).toHaveFocus()
})
