import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PrivacySubjectExport from '@/app/[locale]/admin/panels/privacy/subject-export'
import PrivacyPanel from '@/app/[locale]/admin/panels/privacy-panel'
import {
  expectAdminPanelContract,
  renderAdminPanel,
} from './helpers/admin-panel-contract'

const state = vi.hoisted(() => ({
  download: vi.fn(),
  downloadError: null as string | null,
  fetch: vi.fn(),
}))

vi.mock('@/components/privacy/useDataSubjectExportDownload', () => ({
  useDataSubjectExportDownload: () => ({
    dialog: null,
    download: state.download,
    downloading: null,
    error: state.downloadError,
  }),
}))

vi.mock('next-intl', () => ({
  useLocale: () => 'sv',
  useTranslations:
    (namespace: string) => (key: string, values?: { detail?: string }) =>
      values?.detail
        ? `${namespace}.${key} ${values.detail}`
        : `${namespace}.${key}`,
}))

describe('PrivacyPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.downloadError = null
    vi.stubGlobal('fetch', state.fetch)
  })

  it('owns the privacy tab panel contract', () => {
    renderAdminPanel(<PrivacyPanel />, { confirmModal: true })
    expectAdminPanelContract({ tabId: 'privacy' })
  })

  it('pairs the export failure message with a decorative icon', () => {
    state.downloadError =
      'Reference: privacy-export. Timestamp: 2026-11-17T12:00:00.000Z.'
    render(
      <PrivacySubjectExport
        disabled={false}
        locale="sv"
        targetHsaId="SE5560000001-target1"
      />,
    )

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(
      'admin.privacy.exportError Reference: privacy-export. Timestamp: 2026-11-17T12:00:00.000Z.',
    )
    expect(alert.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('previews diverse occurrences, exports evidence, and executes actions', async () => {
    const execution = Promise.withResolvers<Response>()
    const groups = [
      {
        affectedReferences: ['Area one'],
        allowedActions: ['switch', 'anonymize', 'skip'],
        count: 2,
        currentDisplayValue: 'no-user',
        fieldKey: 'owner',
        key: 'owner',
        objectKey: 'requirementAreas',
        recommendedAction: 'switch',
        warningKey: 'ownership',
      },
      {
        allowedActions: ['switch', 'skip'],
        controlledByGroupKey: 'owner',
        count: 1,
        currentDisplayValue: null,
        fieldKey: 'coAuthor',
        key: 'controlled',
        objectKey: 'areaCoAuthors',
        recommendedAction: 'skip',
        warningKey: null,
      },
      {
        allowedActions: ['skip'],
        count: 1,
        currentDisplayValue: 'Historical',
        fieldKey: 'createdBy',
        key: 'readonly',
        objectKey: 'requirementVersions',
        readOnlyReasonKey: 'history',
        recommendedAction: 'skip',
        warningKey: null,
      },
      {
        allowedActions: [],
        count: 1,
        currentDisplayValue: null,
        disabledReasonKey: 'blocked',
        fieldKey: 'actor',
        key: 'disabled',
        objectKey: 'auditEvents',
        recommendedAction: 'delete',
        warningKey: null,
      },
    ]
    state.fetch.mockImplementation(async (url: string) => {
      if (url === '/api/privacy/erasure-preview') {
        return new Response(
          JSON.stringify({
            groups,
            previewToken: 'preview-1',
            targetFingerprint: '0123456789abcdef0123',
            totalCount: 5,
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        )
      }
      return execution.promise
    })

    renderAdminPanel(<PrivacyPanel />, { confirmModal: true })
    fireEvent.change(screen.getByLabelText('admin.privacy.targetHsaId'), {
      target: { value: 'SE5560000001-target1' },
    })
    fireEvent.change(screen.getByLabelText('admin.privacy.replacementHsaId'), {
      target: { value: 'SE5560000001-owner2' },
    })
    fireEvent.change(screen.getByLabelText('admin.privacy.replacementName'), {
      target: { value: 'New Owner' },
    })
    fireEvent.change(
      screen.getByLabelText('admin.privacy.replacementFirstName'),
      { target: { value: 'New' } },
    )
    fireEvent.change(
      screen.getByLabelText('admin.privacy.replacementLastName'),
      {
        target: { value: 'Owner' },
      },
    )
    fireEvent.change(screen.getByLabelText('admin.privacy.replacementEmail'), {
      target: { value: 'new.owner@example.test' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'admin.privacy.preview' }),
    )

    expect(await screen.findByText('0123456789abcdef')).toBeVisible()
    expect(screen.getByText('Area one')).toBeVisible()
    fireEvent.click(
      await screen.findByRole('button', { name: 'admin.privacy.exportJson' }),
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'admin.privacy.exportPdf' }),
    )
    expect(state.download).toHaveBeenCalledTimes(2)

    fireEvent.change(screen.getByLabelText('admin.privacy.replacementName'), {
      target: { value: 'Reviewed replacement' },
    })
    expect(
      screen.getByRole('button', { name: 'admin.privacy.execute' }),
    ).toBeDisabled()
    expect(screen.getByText('admin.privacy.refreshRequired')).toHaveAttribute(
      'role',
      'status',
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.privacy.preview' }),
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'admin.privacy.execute' }),
      ).toBeEnabled(),
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'admin.privacy.execute' }),
    )
    const confirmDialog = await screen.findByRole('alertdialog')
    fireEvent.click(
      within(confirmDialog).getByRole('button', {
        name: 'admin.privacy.execute',
      }),
    )
    expect(
      screen.getByText('admin.privacy.exportBlockedByOperation'),
    ).toHaveAttribute('role', 'status')
    expect(
      screen.getByRole('button', { name: 'admin.privacy.exportJson' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'admin.privacy.exportPdf' }),
    ).toHaveAccessibleDescription('admin.privacy.exportBlockedByOperation')
    execution.resolve(
      Response.json(
        {
          actions: { anonymize: 0, delete: 0, skip: 3, switch: 2 },
          groups: [],
          requestId: 'erase-1',
          targetFingerprint: 'fingerprint',
          totalCount: 5,
        },
        { status: 201 },
      ),
    )
    expect(
      await screen.findByText('admin.privacy.executeSuccess'),
    ).toBeVisible()
    expect(state.fetch).toHaveBeenCalledWith(
      '/api/privacy/erasure-requests',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('maps preview and row-specific execution failures', async () => {
    state.fetch
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Denied' }), { status: 403 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            groups: [
              {
                allowedActions: ['anonymize'],
                count: 1,
                currentDisplayValue: 'Person',
                fieldKey: 'actor',
                key: 'audit',
                objectKey: 'auditEvents',
                recommendedAction: 'anonymize',
                warningKey: null,
              },
            ],
            previewToken: 'preview-2',
            targetFingerprint: 'abcdef0123456789',
            totalCount: 1,
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            details: { groupKey: 'audit', reason: 'retained' },
            error: 'Failed',
          }),
          { headers: { 'Content-Type': 'application/json' }, status: 400 },
        ),
      )
    renderAdminPanel(<PrivacyPanel />, { confirmModal: true })
    const target = screen.getByLabelText('admin.privacy.targetHsaId')
    fireEvent.change(target, { target: { value: 'SE5560000001-target1' } })
    const previewButton = screen.getByRole('button', {
      name: 'admin.privacy.preview',
    })
    fireEvent.click(previewButton)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'admin.privacy.permissionError',
    )
    fireEvent.click(previewButton)
    expect(await screen.findByText('abcdef0123456789')).toBeVisible()
    fireEvent.click(
      screen.getByRole('button', { name: 'admin.privacy.execute' }),
    )
    const confirmDialog = await screen.findByRole('alertdialog')
    fireEvent.click(
      within(confirmDialog).getByRole('button', {
        name: 'admin.privacy.execute',
      }),
    )
    await waitFor(() =>
      expect(
        screen.getByText('admin.privacy.executionStatus.failed'),
      ).toHaveTextContent('admin.privacy.executionStatus.failed'),
    )
  })
  it('shows the SQL reference for a production-shaped preview failure without repeating it', async () => {
    state.fetch.mockResolvedValue(
      Response.json(
        {
          code: 'sql_failure',
          correlationId: 'privacy-sql-reference',
          timestamp: '2026-11-17T12:00:00.000Z',
          error: 'Safe server fallback',
        },
        { status: 500 },
      ),
    )
    renderAdminPanel(<PrivacyPanel />, { confirmModal: true })
    fireEvent.change(screen.getByLabelText('admin.privacy.targetHsaId'), {
      target: { value: 'SE5560000001-target1' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'admin.privacy.preview' }),
    )
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('privacy-sql-reference')
    expect(alert).toHaveTextContent('sql_failure')
    expect(alert).toHaveTextContent('2026-11-17T12:00:00.000Z')
    expect(state.fetch).toHaveBeenCalledTimes(1)
  })
})
