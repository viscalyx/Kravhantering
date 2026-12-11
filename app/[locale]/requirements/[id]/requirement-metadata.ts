import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { getTranslations } from 'next-intl/server'
import { parseRequirementRef } from '@/app/api/requirements/parse-requirement-ref'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { logSanitizedError } from '@/lib/http/safe-errors'
import { requirementRefSchema } from '@/lib/http/validation'
import {
  libraryNavigationSourceHeader,
  recordLibraryServerOutcome,
} from '@/lib/observability/library-observation'
import { isRequirementsServiceError } from '@/lib/requirements/errors'
import { createRequirementsRuntime } from '@/lib/requirements/server'
import { createServerComponentRequestContext } from '@/lib/requirements/server-component-context'

import { findRequestedVersion } from './_detail/version-state'

export async function requirementMetadata({
  id,
  locale,
  version,
  versionId,
}: {
  id: string
  locale: string
  version?: string
  versionId?: string
}): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'nav' })
  const fallback = { title: t('catalog') }
  const parsed = requirementRefSchema.safeParse(id)
  if (!parsed.success) return fallback

  const context = await createServerComponentRequestContext({
    path: `/requirements/${id}`,
  })
  const started = performance.now()
  const requestHeaders = await headers()
  const measurement = {
    operation: version === undefined ? 'detail_title' : 'history',
    source:
      requestHeaders.get(libraryNavigationSourceHeader) === 'prefetch'
        ? 'prefetch'
        : 'requested',
    view: version === undefined ? 'requirement_detail' : 'requirement_history',
  } as const
  let outcome: 'success' | 'rejected' | 'technical_error' = 'success'
  try {
    const runtime = createRequirementsRuntime(
      await getRequestSqlServerDataSource(),
    )
    const { requirement } = await runtime.service.getRequirement(context, {
      ...parseRequirementRef(parsed.data),
      view: 'accessible',
    })
    const { uniqueId } = requirement
    if (version === undefined)
      return { title: t('recordTitles.requirement', { uniqueId }) }
    const selected = findRequestedVersion(
      requirement.versions,
      Number(version),
      versionId == null ? undefined : Number(versionId),
    )
    if (!selected) {
      outcome = 'rejected'
      return fallback
    }
    return {
      title: t('recordTitles.requirementVersion', {
        uniqueId,
        version: selected.versionNumber,
      }),
    }
  } catch (error) {
    outcome =
      !isRequirementsServiceError(error) || error.status >= 500
        ? 'technical_error'
        : 'rejected'
    if (outcome === 'technical_error') {
      logSanitizedError('Failed to resolve requirement title', error)
    }
    return fallback
  } finally {
    recordLibraryServerOutcome(measurement, started, outcome)
  }
}
