import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import AccessReviewExportPdfRenderer from '@/components/access-review/AccessReviewExportPdfRenderer'
import { accessReviewExportFixture } from './helpers/access-review-export-fixture'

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

describe('AccessReviewExportPdfRenderer', () => {
  it.each([
    ['en', 'Requirement area lead', 'Requirements package lead'],
    ['sv', 'Kravområdesansvarig', 'Kravpaketsansvarig'],
  ])(
    'renders complete access-review evidence in %s',
    (locale, areaLead, packageLead) => {
      const data = accessReviewExportFixture()
      data.items[0] = {
        ...data.items[0],
        permissionType: 'package_owner',
        scope: { key: '2', label: 'Mobile', type: 'requirement_package' },
        sourceKey: 'requirement_packages.owner',
        sourceTable: 'requirement_packages',
      }
      render(
        <AccessReviewExportPdfRenderer exportData={data} locale={locale} />,
      )
      expect(
        screen.getByText(/access review export|export av behörighetsöversyn/i),
      ).toBeVisible()
      expect(screen.getAllByText(`Area / ${areaLead}`)[0]).toBeVisible()
      expect(screen.getByText(`Mobile / ${packageLead}`)).toBeVisible()
      expect(screen.getByText('Reviewed')).toBeVisible()
      expect(screen.getAllByText(/Anonymous|Anonym/).length).toBeGreaterThan(0)
    },
  )
})
