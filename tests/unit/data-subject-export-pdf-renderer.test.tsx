import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import DataSubjectExportPdfRenderer, {
  buildDataSubjectExportPdfModel,
  formatDataSubjectRelatedObjectLabel,
} from '@/components/privacy/DataSubjectExportPdfRenderer'
import type { DataSubjectExportV1 } from '@/lib/privacy/data-subject-export-types'
import { dataSubjectExportFixture } from './helpers/data-subject-export-fixture'

vi.mock('@react-pdf/renderer', () => ({
  Document: ({ children }: { children: ReactNode }) => (
    <article>{children}</article>
  ),
  Page: ({ children }: { children: ReactNode }) => (
    <section>{children}</section>
  ),
  StyleSheet: { create: (styles: unknown) => styles },
  Text: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  View: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

function exportPayload(): DataSubjectExportV1 {
  return {
    generatedAt: '2026-05-12T12:00:00.000Z',
    generatedBy: {
      displayName: 'Disa PrivacyOfficer',
      hsaId: 'SE5560000001-privacy1',
      roles: ['PrivacyOfficer'],
      source: 'oidc',
      sub: 'privacy-sub',
    },
    limitations: [
      {
        description:
          'Description and other free-text fields are not scanned because the product instructs users not to enter person-identifying data there.',
        key: 'free_text_not_scanned',
      },
      {
        description:
          'Direct transfer to another controller is not implemented in this version; downloadable JSON is the authoritative portability format.',
        key: 'direct_transfer_not_implemented',
      },
    ],
    schemaVersion: 'privacy-data-subject-export.v1',
    sources: [
      {
        fieldKey: 'session',
        items: [
          {
            fieldName: 'hsaId',
            relatedObject: {
              key: 'subject-1',
              label: 'Kalle Svensson',
              type: 'auth_session',
            },
            relationToSubject: 'current_auth_session',
            sourceKey: 'auth.session',
            table: 'auth_session',
            value: 'SE5560000001-kalle1',
          },
          {
            fieldName: 'roles',
            relatedObject: {
              key: 'subject-1',
              label: 'Kalle Svensson',
              type: 'auth_session',
            },
            relationToSubject: 'current_auth_session',
            sourceKey: 'auth.session',
            table: 'auth_session',
            value: ['Reviewer'],
          },
          {
            fieldName: 'sub',
            relatedObject: {
              key: 'subject-1',
              label: 'Kalle Svensson',
              type: 'auth_session',
            },
            relationToSubject: 'current_auth_session',
            sourceKey: 'auth.session',
            table: 'auth_session',
            value: 'subject-1',
          },
        ],
        key: 'auth.session',
        objectKey: 'authSession',
        relationToSubject: 'current_auth_session',
        table: 'auth_session',
      },
      {
        fieldKey: 'owner',
        items: [
          {
            fieldName: 'owner_hsa_id',
            relatedObject: {
              key: '1',
              label: 'SEC Säkerhet',
              type: 'requirement_area',
            },
            relationToSubject: 'live_owner_assignment',
            sourceKey: 'requirement_areas.owner',
            table: 'requirement_areas',
            timestamp: '2026-05-01T10:00:00.000Z',
            value: 'SE5560000001-kalle1',
          },
        ],
        key: 'requirement_areas.owner',
        objectKey: 'requirementAreas',
        relationToSubject: 'live_owner_assignment',
        table: 'requirement_areas',
      },
      {
        fieldKey: 'coAuthor',
        items: [
          {
            fieldName: 'hsa_id',
            relatedObject: {
              key: '2',
              label: 'Användbarhet',
              type: 'requirement_area',
            },
            relationToSubject: 'live_co_author_assignment',
            sourceKey: 'requirement_area_co_authors.hsa_id',
            table: 'requirement_area_co_authors',
            value: 'SE5560000001-kalle1',
          },
        ],
        key: 'requirement_area_co_authors.hsa_id',
        objectKey: 'areaCoAuthors',
        relationToSubject: 'live_co_author_assignment',
        table: 'requirement_area_co_authors',
      },
      {
        fieldKey: 'createdBy',
        items: [
          {
            fieldName: 'created_by_hsa_id',
            relatedObject: {
              key: '17',
              label: 'REQ-17 v1',
              type: 'requirement_version',
            },
            relationToSubject: 'historical_creator_snapshot',
            sourceKey: 'requirement_versions.created_by',
            table: 'requirement_versions',
            timestamp: '2026-05-03T08:00:00.000Z',
            value: 'SE5560000001-kalle1',
          },
          {
            fieldName: 'created_by',
            relatedObject: {
              key: '17',
              label: 'REQ-17 v1',
              type: 'requirement_version',
            },
            relationToSubject: 'historical_creator_snapshot',
            sourceKey: 'requirement_versions.created_by',
            table: 'requirement_versions',
            timestamp: '2026-05-03T08:00:00.000Z',
            value: 'no-user',
          },
        ],
        key: 'requirement_versions.created_by',
        objectKey: 'requirementVersions',
        relationToSubject: 'historical_creator_snapshot',
        table: 'requirement_versions',
      },
      {
        fieldKey: 'principal',
        items: [
          {
            fieldName: 'permission_type',
            relationToSubject: 'access_review_principal',
            sourceKey: 'access_review_items.principal',
            table: 'access_review_items',
            value: 'package_owner',
          },
          {
            fieldName: 'scope_type',
            relatedObject: {
              key: '42:7',
              label: 'access_review_item:42:7',
              type: 'access_review_item',
            },
            relationToSubject: 'access_review_principal',
            sourceKey: 'access_review_items.principal',
            table: 'access_review_items',
            value: 'requirement_package',
          },
        ],
        key: 'access_review_items.principal',
        objectKey: 'accessReviewItems',
        relationToSubject: 'access_review_principal',
        table: 'access_review_items',
      },
      {
        fieldKey: 'actor',
        items: [
          {
            fieldName: 'action',
            relatedObject: {
              key: '99',
              type: 'action_audit_event',
            },
            relationToSubject: 'action_audit_actor_snapshot',
            sourceKey: 'action_audit_events.actor',
            table: 'action_audit_events',
            timestamp: '2026-05-04T09:00:00.000Z',
            value: 'requirement.create',
          },
          {
            fieldName: 'target_kind',
            relatedObject: {
              key: '99',
              type: 'action_audit_event',
            },
            relationToSubject: 'action_audit_actor_snapshot',
            sourceKey: 'action_audit_events.actor',
            table: 'action_audit_events',
            timestamp: '2026-05-04T09:00:00.000Z',
            value: 'Requirement',
          },
          {
            fieldName: 'target_id',
            relatedObject: {
              key: '99',
              type: 'action_audit_event',
            },
            relationToSubject: 'action_audit_actor_snapshot',
            sourceKey: 'action_audit_events.actor',
            table: 'action_audit_events',
            timestamp: '2026-05-04T09:00:00.000Z',
            value: '42',
          },
        ],
        key: 'action_audit_events.actor',
        objectKey: 'actionAuditEvents',
        relationToSubject: 'action_audit_actor_snapshot',
        table: 'action_audit_events',
      },
    ],
    subject: {
      hsaId: 'SE5560000001-kalle1',
      targetFingerprint: '0123456789abcdef0123456789abcdef',
    },
    summary: {
      itemCount: 13,
      limitationCount: 2,
      sourceCount: 6,
    },
  }
}

function modelText(locale: string): string {
  return JSON.stringify(buildDataSubjectExportPdfModel(exportPayload(), locale))
}

describe('DataSubjectExportPdfRenderer', () => {
  it.each(['en', 'sv'])('renders personal-data evidence in %s', locale => {
    render(
      <DataSubjectExportPdfRenderer
        exportData={dataSubjectExportFixture()}
        locale={locale}
      />,
    )
    expect(
      screen.getByText(/Personal data export|Export av personuppgifter/),
    ).toBeVisible()
    expect(
      screen.getByText(
        /Free-text fields are not scanned|Fritextfält söks inte igenom/,
      ),
    ).toBeVisible()
  })

  it('formats access review related objects with localized labels', () => {
    expect(
      formatDataSubjectRelatedObjectLabel(
        {
          key: '42',
          label: 'access_review:42',
          type: 'access_review_run',
        },
        'sv',
      ),
    ).toBe('Behörighetsöversyn')
    expect(
      formatDataSubjectRelatedObjectLabel(
        {
          key: '42:7',
          label: 'access_review_item:42:7',
          type: 'access_review_item',
        },
        'en',
      ),
    ).toBe('Access review row')
  })

  it('keeps existing human labels for other related object types', () => {
    expect(
      formatDataSubjectRelatedObjectLabel(
        { key: '7', label: 'Kalle Svensson', type: 'owner' },
        'sv',
      ),
    ).toBe('Kalle Svensson')
  })

  it('uses neutral labels for unknown related object types', () => {
    expect(
      formatDataSubjectRelatedObjectLabel(
        { key: '7', type: 'unknown_table' },
        'sv',
      ),
    ).toBe('Post i systemet')
  })

  it('builds a readable Swedish PDF model without raw export internals', () => {
    const text = modelText('sv')

    expect(text).toContain('Export av personuppgifter')
    expect(text).toContain('Aktiva uppdrag')
    expect(text).toContain('Kravpaketsansvarig')
    expect(text).toContain('Kravområdesansvarig')
    expect(text).toContain('Skapad av')
    expect(text).toContain('Anonym')
    expect(text).toContain('Krav skapades')
    expect(text).toContain('Fritextfält söks inte igenom')

    expect(text).not.toContain('owners.identity')
    expect(text).not.toContain('created_by_hsa_id')
    expect(text).not.toContain('relationToSubject')
    expect(text).not.toContain('auth.session')
    expect(text).not.toContain('schemaVersion')
    expect(text).not.toContain('targetFingerprint')
    expect(text).not.toContain('0123456789abcdef')
    expect(text).not.toContain('action_audit_events')
    expect(text).not.toContain('target_id')
    expect(text).not.toContain('subject-1')
  })

  it('builds a readable English PDF model without raw export internals', () => {
    const text = modelText('en')

    expect(text).toContain('Personal data export')
    expect(text).toContain('Active assignments')
    expect(text).toContain('Requirements package lead')
    expect(text).toContain('Requirement area lead')
    expect(text).toContain('Created by')
    expect(text).toContain('Anonymous')
    expect(text).toContain('Requirement created')

    expect(text).not.toContain('requirement_areas.owner')
    expect(text).not.toContain('created_by_hsa_id')
    expect(text).not.toContain('historical_creator_snapshot')
    expect(text).not.toContain('privacy-data-subject-export.v1')
    expect(text).not.toContain('targetFingerprint')
    expect(text).not.toContain('subject-1')
  })

  it('renders localized HSA quota labels and the bucket kind value', () => {
    const payload = exportPayload()
    payload.sources.push({
      fieldKey: 'subjectFingerprint',
      items: [
        {
          fieldName: 'bucket_kind',
          relationToSubject: 'hsa_verification_quota_subject',
          sourceKey: 'hsa_verification_quota_buckets.subject',
          table: 'hsa_verification_quota_buckets',
          value: 'actor_target',
        },
        {
          fieldName: 'request_count',
          relationToSubject: 'hsa_verification_quota_subject',
          sourceKey: 'hsa_verification_quota_buckets.subject',
          table: 'hsa_verification_quota_buckets',
          value: 7,
        },
      ],
      key: 'hsa_verification_quota_buckets.subject',
      objectKey: 'hsaVerificationQuotaBuckets',
      relationToSubject: 'hsa_verification_quota_subject',
      table: 'hsa_verification_quota_buckets',
    })

    const rows = (locale: 'en' | 'sv') =>
      buildDataSubjectExportPdfModel(payload, locale).sections.flatMap(
        section => section.entries.flatMap(entry => entry.rows),
      )

    expect(rows('en')).toEqual(
      expect.arrayContaining([
        { label: 'Quota type', value: 'actor_target' },
        { label: 'Request count', value: '7' },
      ]),
    )
    expect(rows('sv')).toEqual(
      expect.arrayContaining([
        { label: 'Kvottyp', value: 'actor_target' },
        { label: 'Antal anrop', value: '7' },
      ]),
    )
  })

  it('formats fallback sources and every supported field value shape safely', () => {
    const payload = exportPayload()
    payload.generatedAt = 'not-a-date'
    payload.limitations.push({ description: 'Unknown', key: 'unknown' })
    payload.sources.push(
      {
        fieldKey: 'fallback',
        items: [
          { fieldName: 'email', value: null },
          { fieldName: 'roles', value: ['Admin', 'UnknownRole'] },
          { fieldName: 'has_protected_personal_data', value: true },
          { fieldName: 'active', value: false },
          { fieldName: 'expiresAt', value: Number.NaN },
          { fieldName: 'item_count', value: 3 },
          { fieldName: 'display_name', value: 'no-user' },
          { fieldName: 'due_at', value: 'invalid-date' },
          { fieldName: 'created_at', value: '2026-05-12T10:00:00.000Z' },
          { fieldName: 'expires_at', value: '2026-05-12T11:00:00.000Z' },
          {
            fieldName: 'window_started_at',
            value: '2026-05-12T12:00:00.000Z',
          },
          { fieldName: 'action', value: 'unknown.action' },
          { fieldName: 'decision', value: 'approved' },
          { fieldName: 'permission_type', value: 'area_owner' },
          { fieldName: 'scope_type', value: 'requirement_area' },
          { fieldName: 'source_key', value: 'auth.session' },
          { fieldName: 'status', value: 'completed' },
          { fieldName: 'target_kind', value: 'Requirement' },
          { fieldName: 'unknown_field', value: 'not exposed' },
          { fieldName: 'email', value: '   ' },
        ].map(item => ({
          ...item,
          relationToSubject: 'unknown_relation',
          sourceKey: 'unknown.source',
          table: 'unknown_table',
        })),
        key: 'unknown.source',
        objectKey: 'unknownObjects',
        relationToSubject: 'unknown_relation',
        table: 'unknown_table',
      },
      {
        fieldKey: 'session',
        items: [
          {
            fieldName: 'sub',
            relationToSubject: 'current_auth_session',
            sourceKey: 'unknown.session',
            table: 'auth_session',
            timestamp: 'invalid-date',
            value: 'hidden-subject',
          },
          {
            fieldName: 'email',
            relationToSubject: 'current_auth_session',
            sourceKey: 'unknown.session',
            table: 'auth_session',
            value: 'user@example.test',
          },
        ],
        key: 'unknown.session',
        objectKey: 'authSession',
        relationToSubject: 'current_auth_session',
        table: 'auth_session',
      },
    )

    const text = JSON.stringify(buildDataSubjectExportPdfModel(payload, 'en'))
    expect(text).toContain('Other data')
    expect(text).toContain('user@example.test')
    expect(text).toContain(
      new Date('2026-05-12T10:00:00.000Z').toLocaleString('en'),
    )
    expect(text).toContain(
      new Date('2026-05-12T11:00:00.000Z').toLocaleString('en'),
    )
    expect(text).toContain(
      new Date('2026-05-12T12:00:00.000Z').toLocaleString('en'),
    )
    expect(text).not.toContain('2026-05-12T10:00:00.000Z')
    expect(text).not.toContain('2026-05-12T11:00:00.000Z')
    expect(text).not.toContain('2026-05-12T12:00:00.000Z')
    expect(text).not.toContain('hidden-subject')
    expect(text).not.toContain('not exposed')
  })
})
