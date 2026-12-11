import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PrivacyClient from '@/app/[locale]/privacy/privacy-client'

const helpContentState = vi.hoisted(() => ({
  useHelpContent: vi.fn(),
}))
const fetchMock = vi.fn()
const createObjectURLMock = vi.fn(
  (_blob: Blob | MediaSource) => 'blob:self-data-export',
)
const revokeObjectURLMock = vi.fn()
const anchorClickMock = vi.fn()

vi.mock('@/components/HelpPanel', () => ({
  useHelpContent: helpContentState.useHelpContent,
}))

vi.mock('next-intl', () => ({
  useLocale: () => 'sv',
  useTranslations:
    (namespace?: string) => (key: string, values?: Record<string, unknown>) => {
      const translationKey = namespace ? `${namespace}.${key}` : key
      if (key === 'exportError') {
        return `${translationKey} ${values?.detail ?? ''}`.trim()
      }
      return translationKey
    },
}))

function exportPayload() {
  return {
    generatedAt: '2026-05-12T12:00:00.000Z',
    generatedBy: {
      displayName: 'Ada Admin',
      hsaId: 'SE5560000001-admin1',
      roles: ['Admin'],
      source: 'oidc',
      sub: 'admin-sub',
    },
    limitations: [],
    schemaVersion: 'privacy-data-subject-export.v1',
    sources: [],
    subject: {
      hsaId: 'SE5560000001-admin1',
      targetFingerprint: '0123456789abcdef0123456789abcdef',
    },
    summary: {
      itemCount: 2,
      limitationCount: 0,
      sourceCount: 1,
    },
  }
}

function okJson(body: unknown) {
  return {
    blob: async () =>
      new Blob([JSON.stringify(body)], {
        type: 'application/json;charset=utf-8',
      }),
    headers: new Headers({
      'Content-Disposition': 'attachment; filename="self-export.json"',
    }),
    json: async () => body,
    ok: true,
  } as Response
}

async function expectLastCreatedBlobStartsWithUtf8Bom(): Promise<void> {
  const blob = createObjectURLMock.mock.calls[
    createObjectURLMock.mock.calls.length - 1
  ]?.[0] as Blob | undefined
  if (!blob) throw new Error('Expected a downloaded blob')
  const bytes = new Uint8Array(await blob.arrayBuffer())
  expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
}

describe('PrivacyClient', () => {
  beforeEach(() => {
    helpContentState.useHelpContent.mockClear()
    fetchMock.mockReset()
    createObjectURLMock.mockClear()
    revokeObjectURLMock.mockClear()
    anchorClickMock.mockClear()
    vi.stubGlobal('fetch', fetchMock)
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURLMock,
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURLMock,
    })
    Object.defineProperty(HTMLAnchorElement.prototype, 'click', {
      configurable: true,
      value: anchorClickMock,
    })
  })

  it('downloads the signed-in user export without sending a target HSA-id', async () => {
    fetchMock.mockResolvedValueOnce(okJson(exportPayload()))

    render(
      <PrivacyClient
        currentUser={{
          email: 'ada@example.test',
          hsaId: 'SE5560000001-admin1',
          name: 'Ada Admin',
        }}
      />,
    )

    expect(screen.getByText('Ada Admin')).toBeTruthy()
    expect(screen.getByText('SE5560000001-admin1')).toBeTruthy()
    expect(
      screen.getByRole('region', {
        name: 'privacyDataExport.loginObservationCookie.title',
      }),
    ).toHaveTextContent('privacyDataExport.loginObservationCookie.removal')

    fireEvent.click(
      screen.getByRole('button', {
        name: 'privacyDataExport.exportJson',
      }),
    )

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/privacy/data-subject-export',
        expect.objectContaining({
          body: JSON.stringify({ delivery: 'json', locale: 'sv' }),
          method: 'POST',
        }),
      ),
    )
    expect(createObjectURLMock).toHaveBeenCalledTimes(1)
    await expectLastCreatedBlobStartsWithUtf8Bom()
    expect(anchorClickMock).toHaveBeenCalledTimes(1)
    expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:self-data-export')

    fetchMock.mockResolvedValueOnce(
      new Response('%PDF', {
        headers: {
          'Content-Disposition': 'attachment; filename="export.pdf"',
          'Content-Type': 'application/pdf',
        },
        status: 200,
      }),
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'privacyDataExport.exportPdf' }),
    )
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })

  it('registers contextual help for the personal data export page', () => {
    render(
      <PrivacyClient
        currentUser={{
          hsaId: 'SE5560000001-admin1',
          name: 'Ada Admin',
        }}
      />,
    )

    expect(helpContentState.useHelpContent).toHaveBeenCalledWith({
      sections: [
        {
          bodyKey: 'privacyDataExport.description.body',
          headingKey: 'privacyDataExport.description.heading',
          kind: 'text',
        },
        {
          bodyKey: 'privacyDataExport.formats.body',
          headingKey: 'privacyDataExport.formats.heading',
          kind: 'text',
        },
        {
          bodyKey: 'privacyDataExport.limits.body',
          headingKey: 'privacyDataExport.limits.heading',
          kind: 'text',
        },
        {
          bodyKey: 'privacyDataExport.loginDiagnostics.body',
          headingKey: 'privacyDataExport.loginDiagnostics.heading',
          kind: 'text',
        },
      ],
      titleKey: 'privacyDataExport.title',
    })
  })

  it('shows a sign-in action when no current user is available', () => {
    render(<PrivacyClient currentUser={null} />)

    expect(
      screen.getByRole('link', {
        name: 'privacyDataExport.signIn',
      }),
    ).toHaveAttribute('href', '/api/auth/login?returnTo=/sv/privacy')
  })

  it('omits optional email and surfaces export failures', async () => {
    fetchMock.mockResolvedValueOnce({
      headers: new Headers(),
      json: async () => ({
        code: 'output_limit_exceeded',
        details: { limit: 100, limitKind: 'items', output: 'json' },
      }),
      ok: false,
    } as Response)
    render(
      <PrivacyClient
        currentUser={{
          hsaId: 'SE5560000001-admin1',
          name: 'Ada Admin',
        }}
      />,
    )
    expect(screen.queryByText('ada@example.test')).toBeNull()
    fireEvent.click(
      screen.getByRole('button', { name: 'privacyDataExport.exportJson' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'generatedOutput.errors.json.items',
    )
  })
})
