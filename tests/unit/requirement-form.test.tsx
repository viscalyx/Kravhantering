import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

const pushMock = vi.fn()
const backMock = vi.fn()
const confirmDiscardChangesMock = vi.hoisted(() => vi.fn())

vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: (ns?: string) => {
    const t = (key: string, values?: { name?: string }) =>
      `${ns ? `${ns}.${key}` : key}${values?.name ? `: ${values.name}` : ''}`
    t.rich = (key: string) => (ns ? `${ns}.${key}` : key)
    return t
  },
}))

vi.mock('@/i18n/routing', () => ({
  getPathname: ({ href, locale }: { href: string; locale: string }) =>
    `/${locale}${href}`,
  useRouter: () => ({ push: pushMock, back: backMock }),
}))

vi.mock('@/hooks/useDiscardChangesConfirmation', () => ({
  useDiscardChangesConfirmation: () => confirmDiscardChangesMock,
}))

function okJson(body: unknown) {
  return { ok: true, json: async () => body }
}

function errJson(body: unknown, status = 400, statusText = 'Bad Request') {
  return { ok: false, json: async () => body, status, statusText }
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  const promise = new Promise<T>(res => {
    resolve = res
  })
  return { promise, resolve }
}

const fetchMock = vi.fn()
vi.stubGlobal('fetch', fetchMock)

import RequirementForm from '@/components/RequirementForm'
import type { RequirementEditSnapshot } from '@/components/requirement-edit-reconciliation'

const sampleAreas = [
  { id: 1, name: 'Area 1', ownerHsaId: 'SE5560000001-area1' },
]
const sampleCategories = [{ id: 1, nameSv: 'Kat', nameEn: 'Cat' }]
const sampleTypes = [{ id: 1, nameSv: 'Typ', nameEn: 'Type' }]
const samplePriorityLevels = [
  {
    assessmentCriteriaEn: 'Low assessment criteria',
    assessmentCriteriaSv: 'Låga bedömningsgrunder',
    code: 'P2',
    color: '#22c55e',
    descriptionEn: 'Low priority description',
    descriptionSv: 'Låg prioritetsbeskrivning',
    iconName: 'ArrowDownLeft',
    id: 2,
    nameEn: 'Low',
    nameSv: 'Låg',
  },
  {
    assessmentCriteriaEn: 'High assessment criteria',
    assessmentCriteriaSv: 'Höga bedömningsgrunder',
    code: 'P4',
    color: '#f97316',
    descriptionEn: 'High priority description',
    descriptionSv: 'Hög prioritetsbeskrivning',
    iconName: null,
    id: 4,
    nameEn: 'High',
    nameSv: 'Hög',
  },
]
const sampleRequirementPackages = [{ id: 1, name: 'Package Alpha' }]
const sampleNormReferences = [
  { id: 1, name: 'Norm Alpha', normReferenceId: 'NR-1' },
]

async function openPicker(kind: 'Packages' | 'Norms') {
  const trigger = await screen.findByRole('button', {
    name: `requirementAssociations.choose${kind}`,
  })
  await waitFor(() => expect(trigger).toBeEnabled())
  fireEvent.click(trigger)
  await waitFor(() => expect(screen.getByRole('searchbox')).toHaveFocus())
  return screen.getByRole('dialog')
}
function applyPicker() {
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', {
      name: 'requirementAssociations.applySelection',
    }),
  )
}
async function removeAssociation(name: string) {
  fireEvent.click(
    await screen.findByRole('button', {
      name: `requirementAssociations.removeSelection: ${name}`,
    }),
  )
}

describe('RequirementForm', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    confirmDiscardChangesMock.mockResolvedValue(true)
    localStorage.removeItem('requirement-save-destination')
    fetchMock.mockImplementation((url: string) => {
      if (typeof url === 'string' && url.includes('/api/requirement-areas'))
        return Promise.resolve(okJson({ areas: sampleAreas }))
      if (
        typeof url === 'string' &&
        url.includes('/api/requirement-categories')
      )
        return Promise.resolve(okJson({ categories: sampleCategories }))
      if (
        typeof url === 'string' &&
        url.includes('/api/quality-characteristics')
      )
        return Promise.resolve(okJson({ qualityCharacteristics: [] }))
      if (typeof url === 'string' && url.includes('/api/requirement-types'))
        return Promise.resolve(okJson({ types: sampleTypes }))
      if (typeof url === 'string' && url.includes('/api/priority-levels'))
        return Promise.resolve(okJson({ priorityLevels: samplePriorityLevels }))
      if (typeof url === 'string' && url.includes('/api/requirement-packages'))
        return Promise.resolve(
          okJson({ requirementPackages: sampleRequirementPackages }),
        )
      if (typeof url === 'string' && url.includes('/api/norm-references'))
        return Promise.resolve(okJson({ normReferences: sampleNormReferences }))
      return Promise.resolve(okJson({}))
    })
  })

  it.each([
    { mode: 'create', method: 'POST', path: '/api/requirements' },
    { mode: 'edit', method: 'PUT', path: '/api/requirements/5' },
  ] as const)(
    'shows the SQL failure reference and UTC time during $mode',
    async ({ mode, method, path }) => {
      const baseFetch = fetchMock.getMockImplementation()
      const correlationId = 'requirement-save-test-reference'
      const timestamp = '2026-11-17T12:00:00.000Z'
      fetchMock.mockImplementation((url: string, options?: RequestInit) => {
        if (url === path && options?.method === method) {
          return Promise.resolve(
            errJson(
              {
                code: 'sql_failure',
                correlationId,
                error: 'Private database detail',
                timestamp,
              },
              500,
            ),
          )
        }
        return baseFetch?.(url, options)
      })

      render(
        <RequirementForm
          baseRevisionToken="11111111-1111-4111-8111-111111111111"
          baseVersionId={10}
          initialData={{ areaId: '1' }}
          mode={mode}
          requirementId={5}
        />,
      )
      const description = screen.getByRole('textbox', {
        name: /requirement\.description/,
      })
      fireEvent.change(description, { target: { value: 'Unsaved text' } })
      const save = screen.getByRole('button', { name: 'common.save' })
      await waitFor(() => expect(save).toBeEnabled())
      fireEvent.click(save)

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent(correlationId)
      expect(alert).toHaveTextContent(timestamp)
      expect(alert).toHaveTextContent('sql_failure')
      expect(alert).not.toHaveTextContent('Private database detail')
      expect(description).toHaveValue('Unsaved text')
    },
  )

  it('renders create mode form', async () => {
    const { container } = render(<RequirementForm mode="create" />)
    await waitFor(() => {
      expect(container.querySelector('form')).toBeInTheDocument()
    })
    expect(
      screen.getByRole('button', { name: /common\.save/i }),
    ).toBeInTheDocument()
  })

  it('keeps create save disabled until the form has a normalized change', async () => {
    render(<RequirementForm mode="create" />)

    const saveButton = await screen.findByRole('button', {
      name: /common\.save/i,
    })
    expect(saveButton).toBeDisabled()
    expect(saveButton).toHaveAttribute('title', 'common.noChangesToSave')

    const desc = screen.getByRole('textbox', {
      name: /requirement\.description/,
    })
    fireEvent.change(desc, { target: { value: 'My desc' } })
    await waitFor(() => expect(saveButton).toBeEnabled())

    fireEvent.change(desc, { target: { value: '   ' } })
    expect(saveButton).toBeDisabled()
  })

  it('protects changed creation input from unload until it returns to the baseline', async () => {
    render(<RequirementForm mode="create" />)
    const description = await screen.findByRole('textbox', {
      name: /requirement\.description/,
    })
    const unloadIsBlocked = () => {
      const event = new Event('beforeunload', { cancelable: true })
      fireEvent(window, event)
      return event.defaultPrevented
    }

    expect(unloadIsBlocked()).toBe(false)
    fireEvent.change(description, { target: { value: 'Unsaved input' } })
    expect(unloadIsBlocked()).toBe(true)
    expect(description).toHaveValue('Unsaved input')
    fireEvent.change(description, { target: { value: '   ' } })
    expect(unloadIsBlocked()).toBe(false)
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: /requirement\.area/ }),
      ).toBeEnabled(),
    )
  })

  it('preserves edits, blocks programmatic submit, and retries only failed reference data', async () => {
    const successfulFetch = fetchMock.getMockImplementation() as (
      url: string,
      options?: RequestInit,
    ) => Promise<ReturnType<typeof okJson>>
    let categoryAttempts = 0
    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      if (url.includes('/api/requirement-categories')) {
        categoryAttempts += 1
        return Promise.resolve(
          categoryAttempts === 1
            ? errJson(
                {
                  code: 'sql_failure',
                  correlationId: 'form-catalog-reference',
                  timestamp: '2026-11-17T12:00:00.000Z',
                },
                503,
                'Unavailable',
              )
            : okJson({ categories: sampleCategories }),
        )
      }
      return successfulFetch(url, options)
    })

    const { container } = render(<RequirementForm mode="create" />)
    const description = screen.getByRole('textbox', {
      name: /requirement\.description/,
    })
    fireEvent.change(description, {
      target: { value: 'Unsaved while catalogs recover' },
    })

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('referenceData.loadFailed')
    expect(alert).toHaveTextContent('form-catalog-reference')
    expect(alert).toHaveTextContent('sql_failure')
    const save = screen.getByRole('button', { name: /common\.save/i })
    expect(save).toBeDisabled()
    expect(save).toHaveAttribute('aria-describedby')

    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    expect(
      fetchMock.mock.calls.some(
        ([url, options]) =>
          url === '/api/requirements' &&
          (options as RequestInit | undefined)?.method === 'POST',
      ),
    ).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'common.retry' }))

    await screen.findByRole('option', { name: 'Cat' })
    expect(description).toHaveValue('Unsaved while catalogs recover')
    await waitFor(() => expect(save).toBeEnabled())
    expect(categoryAttempts).toBe(2)
  })

  it('prioritizes association-limit hints over reference-data save blocking', async () => {
    const selectedIds = Array.from(
      { length: 201 },
      (_value, index) => index + 1,
    )
    const successfulFetch = fetchMock.getMockImplementation() as (
      url: string,
      options?: RequestInit,
    ) => Promise<ReturnType<typeof okJson>>
    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      if (url.includes('/api/requirement-categories')) {
        return Promise.resolve(errJson({}, 503, 'Unavailable'))
      }
      if (url.includes('/api/requirement-packages')) {
        return Promise.resolve(
          okJson({
            requirementPackages: selectedIds.map(id => ({
              id,
              name: `Package ${id}`,
            })),
          }),
        )
      }
      if (url.includes('/api/norm-references')) {
        return Promise.resolve(
          okJson({
            normReferences: selectedIds.map(id => ({
              id,
              name: `Norm ${id}`,
              normReferenceId: `NR-${id}`,
            })),
          }),
        )
      }
      return successfulFetch(url, options)
    })

    render(
      <RequirementForm
        initialData={{ areaId: '1', description: 'Over the limit' }}
        initialNormReferenceIds={selectedIds}
        initialRequirementPackageIds={selectedIds}
        mode="edit"
        requirementId={1}
      />,
    )

    await screen.findByText('Package 1')
    const save = screen.getByRole('button', { name: /common\.save/i })

    expect(save).toBeDisabled()
    expect(save).toHaveAttribute(
      'aria-describedby',
      'normReferences-selection-limit requirementPackage-selection-limit',
    )
    expect(screen.queryByText('referenceData.saveBlocked')).toBeNull()

    await removeAssociation('Package 1')
    expect(save).toHaveAttribute(
      'aria-describedby',
      'normReferences-selection-limit',
    )

    await removeAssociation('Norm 1')
    expect(save).toHaveAttribute('aria-describedby')
    const saveHintId = save.getAttribute('aria-describedby')
    expect(saveHintId).not.toBeNull()
    expect(document.getElementById(saveHintId as string)).toHaveTextContent(
      'referenceData.saveBlocked',
    )
  }, 10_000)

  it('removes archived associations locally so they cannot be re-added', async () => {
    const successfulFetch = fetchMock.getMockImplementation() as (
      url: string,
      options?: RequestInit,
    ) => Promise<ReturnType<typeof okJson>>
    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      if (url.includes('/api/requirement-packages')) {
        return Promise.resolve(
          okJson({
            requirementPackages: [
              { id: 1, name: 'Active package' },
              { id: 7, isArchived: true, name: 'Selected archived package' },
              { id: 8, isArchived: true, name: 'Other archived package' },
            ],
          }),
        )
      }
      if (url.includes('/api/norm-references')) {
        return Promise.resolve(
          okJson({
            normReferences: [
              {
                id: 7,
                isArchived: true,
                name: 'Selected archived norm',
                normReferenceId: 'NR-7',
              },
              {
                id: 8,
                isArchived: true,
                name: 'Other archived norm',
                normReferenceId: 'NR-8',
              },
            ],
          }),
        )
      }
      return successfulFetch(url, options)
    })

    render(
      <RequirementForm
        initialData={{ areaId: '1', description: 'Existing' }}
        initialNormReferenceIds={[7]}
        initialRequirementPackageIds={[7]}
        mode="edit"
        requirementId={1}
      />,
    )

    await openPicker('Packages')
    expect(
      screen.getByRole('checkbox', { name: 'Selected archived package' }),
    ).toBeChecked()
    expect(
      screen.queryByRole('checkbox', { name: 'Other archived package' }),
    ).not.toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Selected archived package' }),
    )
    expect(
      screen.getByRole('checkbox', { name: 'Selected archived package' }),
    ).toBeEnabled()
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Selected archived package' }),
    )
    applyPicker()
    await openPicker('Norms')
    expect(
      screen.getByRole('checkbox', { name: 'NR-7 Selected archived norm' }),
    ).toBeChecked()
    expect(
      screen.queryByRole('checkbox', { name: /Other archived norm/ }),
    ).not.toBeInTheDocument()
    applyPicker()
    const packageCallsBeforeRemoval = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/requirement-packages'),
    ).length
    const normCallsBeforeRemoval = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/norm-references'),
    ).length

    await removeAssociation('Selected archived package')
    await removeAssociation('Selected archived norm')
    await openPicker('Packages')

    await waitFor(() => {
      expect(
        screen.queryByRole('checkbox', {
          name: /Selected archived package/,
        }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('checkbox', { name: /Selected archived norm/ }),
      ).not.toBeInTheDocument()
    })
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).includes('/api/requirement-packages'),
      ),
    ).toHaveLength(packageCallsBeforeRemoval)
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).includes('/api/norm-references'),
      ),
    ).toHaveLength(normCallsBeforeRemoval)
  })

  it('keeps authoritative hydration URLs and trusted options stable during association edits', async () => {
    const successfulFetch = fetchMock.getMockImplementation() as (
      url: string,
      options?: RequestInit,
    ) => Promise<ReturnType<typeof okJson>>
    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      if (url.includes('/api/requirement-packages')) {
        return Promise.resolve(
          okJson({
            requirementPackages: [
              { id: 1, name: 'Package One' },
              { id: 2, name: 'Package Two' },
            ],
          }),
        )
      }
      if (url.includes('/api/norm-references')) {
        return Promise.resolve(
          okJson({
            normReferences: [
              { id: 1, name: 'Norm One', normReferenceId: 'NR-1' },
              { id: 2, name: 'Norm Two', normReferenceId: 'NR-2' },
            ],
          }),
        )
      }
      return successfulFetch(url, options)
    })

    render(
      <RequirementForm
        initialData={{ areaId: '1', description: 'Existing' }}
        initialNormReferenceIds={[1]}
        initialRequirementPackageIds={[1]}
        mode="edit"
        requirementId={1}
      />,
    )

    await screen.findByText('Package One')
    const packageCallsBeforeEdits = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/requirement-packages'),
    )
    const normCallsBeforeEdits = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/norm-references'),
    )

    await openPicker('Packages')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Package Two' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Package One' }))
    applyPicker()
    await openPicker('Norms')
    fireEvent.click(screen.getByRole('checkbox', { name: /Norm Two/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Norm One/ }))
    applyPicker()
    fireEvent.change(
      screen.getByRole('combobox', { name: /requirement\.type/ }),
      { target: { value: '1' } },
    )

    expect(await screen.findByText('Package Two')).toBeInTheDocument()
    expect(screen.getByText('NR-2')).toBeInTheDocument()
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).includes('/api/requirement-packages'),
      ),
    ).toEqual(packageCallsBeforeEdits)
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).includes('/api/norm-references'),
      ),
    ).toEqual(normCallsBeforeEdits)
    expect(packageCallsBeforeEdits[0]?.[0]).toBe(
      '/api/requirement-packages?includeIds=1',
    )
    expect(normCallsBeforeEdits[0]?.[0]).toBe(
      '/api/norm-references?includeIds=1',
    )
  })

  it('adopts association hydration IDs from a newer authoritative initial version', async () => {
    const successfulFetch = fetchMock.getMockImplementation() as (
      url: string,
      options?: RequestInit,
    ) => Promise<ReturnType<typeof okJson>>
    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      if (url.includes('/api/requirement-packages')) {
        return Promise.resolve(
          okJson({
            requirementPackages: [
              { id: 7, isArchived: true, name: 'Old archived package' },
              { id: 8, isArchived: true, name: 'New archived package' },
            ],
          }),
        )
      }
      if (url.includes('/api/norm-references')) {
        return Promise.resolve(
          okJson({
            normReferences: [
              {
                id: 7,
                isArchived: true,
                name: 'Old archived norm',
                normReferenceId: 'NR-7',
              },
              {
                id: 8,
                isArchived: true,
                name: 'New archived norm',
                normReferenceId: 'NR-8',
              },
            ],
          }),
        )
      }
      return successfulFetch(url, options)
    })

    const { rerender } = render(
      <RequirementForm
        initialData={{ areaId: '1', description: 'Version one' }}
        initialNormReferenceIds={[7]}
        initialRequirementPackageIds={[7]}
        mode="edit"
        requirementId={1}
      />,
    )

    await screen.findByText(/Old archived package/)

    rerender(
      <RequirementForm
        initialData={{ areaId: '1', description: 'Version two' }}
        initialNormReferenceIds={[8]}
        initialRequirementPackageIds={[8]}
        mode="edit"
        requirementId={1}
      />,
    )

    expect(await screen.findByText(/New archived package/)).toBeInTheDocument()
    expect(screen.getByText(/NR-8/)).toBeInTheDocument()
    expect(
      screen.getByRole('textbox', { name: /requirement\.description/ }),
    ).toHaveValue('Version two')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/requirement-packages?includeIds=8',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/norm-references?includeIds=8',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it.each(['Packages', 'Norms'] as const)(
    'prevents a 201st %s selection while applied values remain removable',
    async kind => {
      const packages = Array.from({ length: 201 }, (_value, index) => ({
        id: index + 1,
        name: `Package ${index + 1}`,
      }))
      const norms = Array.from({ length: 201 }, (_value, index) => ({
        id: index + 1,
        name: `Norm ${index + 1}`,
        normReferenceId: `NR-${index + 1}`,
      }))
      const selectedIds = Array.from(
        { length: 200 },
        (_value, index) => index + 1,
      )
      const successfulFetch = fetchMock.getMockImplementation() as (
        url: string,
        options?: RequestInit,
      ) => Promise<ReturnType<typeof okJson>>
      fetchMock.mockImplementation((url: string, options?: RequestInit) => {
        if (url.includes('/api/requirement-packages')) {
          return Promise.resolve(okJson({ requirementPackages: packages }))
        }
        if (url.includes('/api/norm-references')) {
          return Promise.resolve(okJson({ normReferences: norms }))
        }
        return successfulFetch(url, options)
      })

      render(
        <RequirementForm
          initialData={{ areaId: '1', description: 'At the limit' }}
          initialNormReferenceIds={kind === 'Norms' ? selectedIds : []}
          initialRequirementPackageIds={kind === 'Packages' ? selectedIds : []}
          mode="edit"
          requirementId={1}
        />,
      )

      const dialog = within(await openPicker(kind))
      const first = dialog.getByRole('checkbox', {
        name: kind === 'Packages' ? 'Package 1' : 'NR-1 Norm 1',
        hidden: true,
      })
      const extra = dialog.getByRole('checkbox', {
        name: kind === 'Packages' ? 'Package 201' : 'NR-201 Norm 201',
        hidden: true,
      })
      const create = dialog.getByRole('button', {
        name: `requirementAssociations.create${kind === 'Packages' ? 'Package' : 'Norm'}`,
        hidden: true,
      })
      expect(extra).toBeDisabled()
      expect(create).toBeDisabled()
      fireEvent.click(first)
      expect(extra).toBeEnabled()
      expect(create).toBeEnabled()
      fireEvent.click(
        dialog.getByRole('button', {
          name: 'requirementAssociations.applySelection',
          hidden: true,
        }),
      )
      expect(
        screen.queryByText('requirement.associationSelectionLimit'),
      ).not.toBeInTheDocument()
    },
    10_000,
  )

  it('confirms before cancelling a dirty create form', async () => {
    confirmDiscardChangesMock
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true)
    render(<RequirementForm mode="create" />)

    fireEvent.change(
      await screen.findByRole('textbox', { name: /requirement\.description/ }),
      { target: { value: 'Unsaved requirement text' } },
    )
    fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }))

    await waitFor(() => {
      expect(confirmDiscardChangesMock).toHaveBeenCalledTimes(1)
    })
    expect(backMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }))

    await waitFor(() => {
      expect(backMock).toHaveBeenCalledTimes(1)
    })
  })

  it('renders edit mode form', async () => {
    const { container } = render(
      <RequirementForm
        initialData={{ description: 'Test desc' }}
        mode="edit"
        requirementId={1}
      />,
    )
    await waitFor(() => {
      expect(container.querySelector('form')).toBeInTheDocument()
    })
  })

  it('fetches options on mount', async () => {
    render(<RequirementForm mode="create" />)
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirement-areas',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirement-categories',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirement-types',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
    })
  })

  it('restores nested dialog focus and preserves the parent search on cancel', async () => {
    render(<RequirementForm mode="create" />)
    await openPicker('Norms')
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'Alpha' },
    })
    const create = screen.getByRole('button', {
      name: 'requirementAssociations.createNorm',
    })
    fireEvent.click(create)
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAccessibleName('requirementAssociations.createNorm')
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() =>
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
        'requirementAssociations.chooseNorms',
      ),
    )
    expect(screen.getByRole('searchbox')).toHaveValue('Alpha')
    expect(create).toHaveFocus()
  })

  it('submits create form and navigates', async () => {
    fetchMock.mockImplementation((url: string, opts?: RequestInit) => {
      if (opts?.method === 'POST')
        return Promise.resolve(
          okJson({ requirement: { id: 42, uniqueId: 'TST0042' }, version: {} }),
        )
      if (typeof url === 'string' && url.includes('/api/requirement-areas'))
        return Promise.resolve(okJson({ areas: sampleAreas }))
      if (
        typeof url === 'string' &&
        url.includes('/api/requirement-categories')
      )
        return Promise.resolve(okJson({ categories: sampleCategories }))
      if (
        typeof url === 'string' &&
        url.includes('/api/quality-characteristics')
      )
        return Promise.resolve(okJson({ qualityCharacteristics: [] }))
      if (typeof url === 'string' && url.includes('/api/requirement-types'))
        return Promise.resolve(okJson({ types: sampleTypes }))
      return Promise.resolve(okJson({}))
    })

    const { container } = render(<RequirementForm mode="create" />)

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirement-areas',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
    })

    fireEvent.change(
      screen.getByRole('textbox', { name: /requirement\.description/ }),
      { target: { value: 'Created description' } },
    )

    const form = container.querySelector('form') as HTMLFormElement
    fireEvent.submit(form)

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirements',
        expect.objectContaining({ method: 'POST' }),
      )
    })

    const postCall = fetchMock.mock.calls.find(
      (c: unknown[]) =>
        c[0] === '/api/requirements' &&
        (c[1] as RequestInit)?.method === 'POST',
    )
    assert(postCall, 'Expected a POST request')
    const postRequest = postCall[1]
    assert(
      typeof postRequest === 'object' &&
        postRequest !== null &&
        'body' in postRequest &&
        typeof postRequest.body === 'string',
      'Expected POST request body to be a string',
    )
    const body = JSON.parse(postRequest.body)
    expect(body).toHaveProperty('verifiable', false)

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith('/requirements?selected=TST0042')
    })
  })

  it('submits edit form targeting correct URL', async () => {
    fetchMock.mockImplementation((url: string, opts?: RequestInit) => {
      if (opts?.method === 'PUT') return Promise.resolve(okJson({ id: 5 }))
      if (typeof url === 'string' && url.includes('/api/requirement-areas'))
        return Promise.resolve(okJson({ areas: sampleAreas }))
      if (
        typeof url === 'string' &&
        url.includes('/api/requirement-categories')
      )
        return Promise.resolve(okJson({ categories: sampleCategories }))
      if (
        typeof url === 'string' &&
        url.includes('/api/quality-characteristics')
      )
        return Promise.resolve(okJson({ qualityCharacteristics: [] }))
      if (typeof url === 'string' && url.includes('/api/requirement-types'))
        return Promise.resolve(okJson({ types: sampleTypes }))
      return Promise.resolve(okJson({}))
    })

    const { container } = render(
      <RequirementForm
        baseRevisionToken="11111111-1111-4111-8111-111111111111"
        baseVersionId={10}
        initialData={{ description: 'Existing' }}
        mode="edit"
        requirementId={5}
      />,
    )

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirement-areas',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
    })

    fireEvent.change(
      screen.getByRole('textbox', { name: /requirement\.description/ }),
      { target: { value: 'Changed existing' } },
    )

    const form = container.querySelector('form') as HTMLFormElement
    fireEvent.submit(form)

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirements/5',
        expect.objectContaining({ method: 'PUT' }),
      )
    })
    const putCall = fetchMock.mock.calls.find(
      (c: unknown[]) =>
        c[0] === '/api/requirements/5' &&
        (c[1] as RequestInit)?.method === 'PUT',
    )
    assert(putCall, 'Expected a PUT request')
    const putRequest = putCall[1]
    assert(
      typeof putRequest === 'object' &&
        putRequest !== null &&
        'body' in putRequest &&
        typeof putRequest.body === 'string',
      'Expected PUT request body to be a string',
    )
    const body = JSON.parse(putRequest.body)
    expect(body.baseRevisionToken).toBe('11111111-1111-4111-8111-111111111111')
    expect(body.baseVersionId).toBe(10)
  })

  it('shows a stale edit conflict prompt without clearing form data', async () => {
    fetchMock.mockImplementation((url: string, opts?: RequestInit) => {
      if (opts?.method === 'PUT')
        return Promise.resolve(
          errJson(
            {
              code: 'conflict',
              details: {
                latest: {
                  uniqueId: 'REQ-001',
                  versionNumber: 2,
                },
                reason: 'stale_requirement_edit',
              },
              error: 'This requirement was updated',
            },
            409,
            'Conflict',
          ),
        )
      if (typeof url === 'string' && url.includes('/api/requirement-areas'))
        return Promise.resolve(okJson({ areas: sampleAreas }))
      if (
        typeof url === 'string' &&
        url.includes('/api/requirement-categories')
      )
        return Promise.resolve(okJson({ categories: sampleCategories }))
      if (
        typeof url === 'string' &&
        url.includes('/api/quality-characteristics')
      )
        return Promise.resolve(okJson({ qualityCharacteristics: [] }))
      if (typeof url === 'string' && url.includes('/api/requirement-types'))
        return Promise.resolve(okJson({ types: sampleTypes }))
      return Promise.resolve(okJson({}))
    })

    const { container } = render(
      <RequirementForm
        baseRevisionToken="11111111-1111-4111-8111-111111111111"
        baseVersionId={10}
        initialData={{ description: 'Existing' }}
        mode="edit"
        requirementId={5}
      />,
    )

    const desc = await screen.findByRole('textbox', {
      name: /requirement\.description/,
    })
    fireEvent.change(desc, { target: { value: 'Unsaved local text' } })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'requirement.staleEditConflict',
      )
    })
    expect(desc).toHaveValue('Unsaved local text')
    expect(
      screen.getByRole('button', { name: /requirement\.staleEditViewLatest/ }),
    ).toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: /requirement\.staleEditViewLatest/ }),
    )
    await waitFor(() =>
      expect(pushMock).toHaveBeenCalledWith('/requirements/REQ-001/2'),
    )
  })

  it('hides the latest-version action when a stale conflict omits latest data', async () => {
    fetchMock.mockImplementation((url: string, opts?: RequestInit) => {
      if (opts?.method === 'PUT')
        return Promise.resolve(
          errJson(
            {
              code: 'conflict',
              details: {
                latest: null,
                reason: 'stale_requirement_edit',
              },
              error: 'This requirement was updated',
            },
            409,
            'Conflict',
          ),
        )
      if (typeof url === 'string' && url.includes('/api/requirement-areas'))
        return Promise.resolve(okJson({ areas: sampleAreas }))
      if (
        typeof url === 'string' &&
        url.includes('/api/requirement-categories')
      )
        return Promise.resolve(okJson({ categories: sampleCategories }))
      if (
        typeof url === 'string' &&
        url.includes('/api/quality-characteristics')
      )
        return Promise.resolve(okJson({ qualityCharacteristics: [] }))
      if (typeof url === 'string' && url.includes('/api/requirement-types'))
        return Promise.resolve(okJson({ types: sampleTypes }))
      return Promise.resolve(okJson({}))
    })

    const { container } = render(
      <RequirementForm
        baseRevisionToken="11111111-1111-4111-8111-111111111111"
        baseVersionId={10}
        initialData={{ description: 'Existing' }}
        mode="edit"
        requirementId={5}
      />,
    )

    fireEvent.change(
      await screen.findByRole('textbox', {
        name: /requirement\.description/,
      }),
      { target: { value: 'Changed before conflict' } },
    )
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'requirement.staleEditConflict',
      )
    })
    expect(
      screen.queryByRole('button', {
        name: /requirement\.staleEditViewLatest/,
      }),
    ).not.toBeInTheDocument()
  })

  it('keeps local work while fetching the snapshot and cancelling comparison', async () => {
    const refresh = deferred<RequirementEditSnapshot>()
    const onRefreshLatest = vi.fn(() => refresh.promise)
    fetchMock.mockImplementation((url: string, opts?: RequestInit) => {
      if (opts?.method === 'PUT')
        return Promise.resolve(
          errJson(
            {
              code: 'conflict',
              details: {
                latest: {
                  uniqueId: 'REQ-001',
                  versionNumber: 2,
                },
                reason: 'stale_requirement_edit',
              },
              error: 'This requirement was updated',
            },
            409,
            'Conflict',
          ),
        )
      if (typeof url === 'string' && url.includes('/api/requirement-areas'))
        return Promise.resolve(okJson({ areas: sampleAreas }))
      if (
        typeof url === 'string' &&
        url.includes('/api/requirement-categories')
      )
        return Promise.resolve(okJson({ categories: sampleCategories }))
      if (
        typeof url === 'string' &&
        url.includes('/api/quality-characteristics')
      )
        return Promise.resolve(okJson({ qualityCharacteristics: [] }))
      if (typeof url === 'string' && url.includes('/api/requirement-types'))
        return Promise.resolve(okJson({ types: sampleTypes }))
      return Promise.resolve(okJson({}))
    })

    const { container } = render(
      <RequirementForm
        baseRevisionToken="11111111-1111-4111-8111-111111111111"
        baseVersionId={10}
        initialData={{ description: 'Existing' }}
        mode="edit"
        onRefreshLatest={onRefreshLatest}
        requirementId={5}
      />,
    )

    fireEvent.change(
      await screen.findByRole('textbox', {
        name: /requirement\.description/,
      }),
      { target: { value: 'Changed before reload conflict' } },
    )
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)

    const reload = await screen.findByRole('button', {
      name: /requirement\.reconciliation.compare/,
    })
    fireEvent.click(reload)

    expect(onRefreshLatest).toHaveBeenCalledTimes(1)
    expect(reload).toBeDisabled()
    expect(reload).toHaveTextContent('common.loading')
    expect(
      screen.getByRole('button', { name: /requirement\.staleEditViewLatest/ }),
    ).toBeDisabled()

    refresh.resolve({
      baseVersionId: 11,
      baseRevisionToken: '22222222-2222-4222-8222-222222222222',
      restriction: null,
      isPublished: false,
      values: {
        description: 'Existing',
        acceptanceCriteria: 'New server criterion',
        areaId: '1',
        categoryId: '',
        typeId: '',
        qualityCharacteristicId: '',
        priorityLevelId: '',
        verifiable: false,
        verificationMethod: '',
        normReferenceIds: [],
        requirementPackageIds: [],
      },
    })
    expect(
      await screen.findByRole('dialog', {
        name: 'requirement.reconciliation.title',
      }),
    ).toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', { name: 'requirement.reconciliation.cancel' }),
    )
    expect(
      screen.getByRole('textbox', { name: /requirement\.description/ }),
    ).toHaveValue('Changed before reload conflict')
    expect(
      screen.getByRole('button', {
        name: /requirement\.reconciliation.compare/,
      }),
    ).toBeEnabled()
  })

  it('navigates back on cancel', async () => {
    render(<RequirementForm mode="create" />)
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirement-areas',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
    })
    const cancelBtn = screen.getByRole('button', { name: /common\.cancel/i })
    fireEvent.click(cancelBtn)
    expect(backMock).toHaveBeenCalled()
  })

  it('displays requirement area owner when requirement area is selected', async () => {
    render(
      <RequirementForm
        initialData={{ areaId: '1' }}
        mode="edit"
        requirementId={1}
      />,
    )
    await waitFor(() => {
      expect(screen.getByText(/Owner/)).toBeInTheDocument()
    })
  })

  it('renders select options for categories and types', async () => {
    render(<RequirementForm mode="create" />)
    await waitFor(() => {
      expect(
        screen.getByRole('combobox', { name: /requirement\.category/ }),
      ).toBeInTheDocument()
    })
    expect(
      screen.getByRole('combobox', { name: /requirement\.type/ }),
    ).toBeInTheDocument()
  })

  it('shows selected priority details as a tooltip and opens the priority scale modal', async () => {
    render(
      <RequirementForm
        initialData={{ priorityLevelId: '2' }}
        mode="edit"
        requirementId={1}
      />,
    )

    expect(
      screen.queryByText('Low priority description'),
    ).not.toBeInTheDocument()
    await screen.findByRole('option', { name: 'P2 – Low' })

    const prioritySelect = screen.getByRole('combobox', {
      name: 'requirement.priorityLevel',
    })
    expect(prioritySelect.tagName).toBe('SELECT')
    const originalMatches = prioritySelect.matches.bind(prioritySelect)
    vi.spyOn(prioritySelect, 'matches').mockImplementation(
      selector => selector === ':focus-visible' || originalMatches(selector),
    )
    fireEvent.focus(prioritySelect)

    const priorityTooltip = await screen.findByRole('tooltip')
    expect(priorityTooltip).toHaveTextContent('Low priority description')
    expect(priorityTooltip).toHaveTextContent('Low assessment criteria')

    fireEvent.click(
      screen.getByRole('button', {
        name: 'common.help: requirement.priorityLevel',
      }),
    )
    expect(
      screen.getByText('requirement.priorityLevelHelp'),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', {
        name: 'requirement.priorityLevelScaleAction',
      }),
    )
    const helpPanel = await screen.findByRole('dialog', {
      name: 'requirement.priorityLevelScaleHeading',
    })
    expect(helpPanel).toBeInTheDocument()
    expect(
      within(helpPanel as HTMLElement).getByText(
        'requirement.priorityLevelScaleHeading',
      ),
    ).toBeInTheDocument()
    expect(
      within(helpPanel as HTMLElement).getByText('P2 – Low'),
    ).toBeInTheDocument()
    const priorityBadges = helpPanel.querySelectorAll('.status-badge')
    expect(priorityBadges).toHaveLength(2)
    expect(priorityBadges[0]).toHaveTextContent('P2 – Low')
    expect(priorityBadges[0]?.querySelector('svg')).toBeTruthy()
    expect(priorityBadges[1]?.querySelector('svg')).toBeNull()
    expect(
      within(helpPanel as HTMLElement).getByText('Low priority description'),
    ).toBeInTheDocument()
    expect(
      within(helpPanel as HTMLElement).getByText('Low assessment criteria'),
    ).toBeInTheDocument()

    fireEvent.keyDown(helpPanel, { key: 'Escape' })
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', {
          name: 'requirement.priorityLevelScaleHeading',
        }),
      ).not.toBeInTheDocument()
    })
  })

  it('shows a priority code without a dangling separator when its localized name is empty', async () => {
    const originalNameEn = samplePriorityLevels[0].nameEn
    samplePriorityLevels[0].nameEn = ''

    try {
      render(<RequirementForm mode="create" />)

      expect(await screen.findByRole('option', { name: 'P2' })).toBeVisible()
      expect(screen.queryByRole('option', { name: 'P2 –' })).toBeNull()
    } finally {
      samplePriorityLevels[0].nameEn = originalNameEn
    }
  })

  it('fetches quality characteristics when typeId is set', async () => {
    const sampleQC = [
      { id: 10, nameSv: 'Qc sv', nameEn: 'Qc en', parentId: null },
      { id: 11, nameSv: 'Child sv', nameEn: 'Child en', parentId: 10 },
    ]
    fetchMock.mockImplementation((url: string) => {
      if (typeof url === 'string' && url.includes('/api/requirement-areas'))
        return Promise.resolve(okJson({ areas: sampleAreas }))
      if (
        typeof url === 'string' &&
        url.includes('/api/requirement-categories')
      )
        return Promise.resolve(okJson({ categories: sampleCategories }))
      if (
        typeof url === 'string' &&
        url.includes('/api/quality-characteristics')
      )
        return Promise.resolve(okJson({ qualityCharacteristics: sampleQC }))
      if (typeof url === 'string' && url.includes('/api/requirement-types'))
        return Promise.resolve(okJson({ types: sampleTypes }))
      return Promise.resolve(okJson({}))
    })

    render(
      <RequirementForm
        initialData={{ typeId: '1' }}
        mode="edit"
        requirementId={1}
      />,
    )

    await waitFor(() => {
      expect(
        screen.getByRole('combobox', {
          name: /requirement\.qualityCharacteristic/,
        }),
      ).toBeInTheDocument()
    })

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/quality-characteristics?typeId=1'),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
  })

  it('toggles verifiable checkbox', async () => {
    render(<RequirementForm mode="create" />)
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', {
          name: /requirement\.verifiable/,
        }),
      ).toBeInTheDocument()
    })
    const checkbox = screen.getByRole('checkbox', {
      name: /requirement\.verifiable/,
    })
    fireEvent.click(checkbox)
    expect(checkbox).toBeChecked()
  })

  it('changes description and acceptanceCriteria fields', async () => {
    render(<RequirementForm mode="create" />)
    await waitFor(() => {
      expect(
        screen.getByRole('textbox', { name: /requirement\.description/ }),
      ).toBeInTheDocument()
    })
    const desc = screen.getByRole('textbox', {
      name: /requirement\.description/,
    })
    fireEvent.change(desc, { target: { value: 'My desc' } })
    expect(desc).toHaveValue('My desc')

    const ac = screen.getByRole('textbox', {
      name: /requirement\.acceptanceCriteria/,
    })
    fireEvent.change(ac, { target: { value: 'My criteria' } })
    expect(ac).toHaveValue('My criteria')
  })

  it('persists the page destination and navigates to a created version', async () => {
    fetchMock.mockImplementation((url: string, opts?: RequestInit) => {
      if (url === '/api/requirements' && opts?.method === 'POST') {
        return Promise.resolve(
          okJson({
            requirement: { id: 42, uniqueId: 'REQ-42' },
            version: { versionNumber: 3 },
          }),
        )
      }
      if (url.includes('/api/requirement-areas'))
        return Promise.resolve(okJson({ areas: sampleAreas }))
      if (url.includes('/api/requirement-categories'))
        return Promise.resolve(okJson({ categories: sampleCategories }))
      if (url.includes('/api/requirement-types'))
        return Promise.resolve(okJson({ types: sampleTypes }))
      if (url.includes('/api/priority-levels'))
        return Promise.resolve(okJson({ priorityLevels: samplePriorityLevels }))
      if (url.includes('/api/requirement-packages'))
        return Promise.resolve(okJson({ requirementPackages: [] }))
      if (url.includes('/api/norm-references'))
        return Promise.resolve(okJson({ normReferences: [] }))
      if (url.includes('/api/quality-characteristics'))
        return Promise.resolve(okJson({ qualityCharacteristics: [] }))
      return Promise.resolve(okJson({}))
    })
    const { container } = render(<RequirementForm mode="create" />)
    fireEvent.change(
      await screen.findByRole('textbox', { name: /requirement\.description/ }),
      { target: { value: 'Open after saving' } },
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'requirement.afterSavePage' }),
    )
    expect(localStorage.getItem('requirement-save-destination')).toBe('page')

    fireEvent.submit(container.querySelector('form') as HTMLFormElement)

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith('/requirements/REQ-42/3')
    })
  })

  it('shows response and transport errors from requirement saves', async () => {
    const baseFetch = fetchMock.getMockImplementation() as (
      url: string,
      options?: RequestInit,
    ) => Promise<ReturnType<typeof okJson>>
    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      if (url === '/api/requirements' && options?.method === 'POST') {
        return Promise.resolve({
          ...errJson({}, 503, 'Unavailable'),
          json: () => Promise.reject(new Error('not JSON')),
        })
      }
      return baseFetch(url, options)
    })
    const first = render(<RequirementForm mode="create" />)
    fireEvent.change(
      await screen.findByRole('textbox', { name: /requirement\.description/ }),
      { target: { value: 'Response failure' } },
    )
    fireEvent.submit(first.container.querySelector('form') as HTMLFormElement)
    expect(await screen.findByRole('alert')).toHaveTextContent('Unavailable')
    first.unmount()

    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      if (url === '/api/requirements' && options?.method === 'POST') {
        return Promise.reject('network unavailable')
      }
      return baseFetch(url, options)
    })
    const second = render(<RequirementForm mode="create" />)
    fireEvent.change(
      await screen.findByRole('textbox', { name: /requirement\.description/ }),
      { target: { value: 'Transport failure' } },
    )
    fireEvent.submit(second.container.querySelector('form') as HTMLFormElement)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'network unavailable',
    )
  })

  it('creates and selects a norm reference from the modal', async () => {
    const baseFetch = fetchMock.getMockImplementation() as (
      url: string,
      options?: RequestInit,
    ) => Promise<ReturnType<typeof okJson>>
    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      if (url === '/api/norm-references' && options?.method === 'POST') {
        return Promise.resolve(
          okJson({
            id: 99,
            issuer: 'Issuer',
            name: 'Created norm',
            normReferenceId: 'NR-99',
            reference: 'Reference',
            type: 'Standard',
          }),
        )
      }
      return baseFetch(url, options)
    })
    render(<RequirementForm mode="create" />)
    await openPicker('Norms')
    fireEvent.click(
      screen.getByRole('button', {
        name: 'requirementAssociations.createNorm',
      }),
    )
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/^normReference\.name/), {
      target: { value: 'Created norm' },
    })
    fireEvent.change(within(dialog).getByLabelText(/^normReference\.type/), {
      target: { value: 'Standard' },
    })
    fireEvent.change(
      within(dialog).getByLabelText(/^normReference\.reference/),
      { target: { value: 'Reference' } },
    )
    fireEvent.change(within(dialog).getByLabelText(/^normReference\.issuer/), {
      target: { value: 'Issuer' },
    })
    fireEvent.click(within(dialog).getByText('common.save'))

    const created = await screen.findByRole('checkbox', {
      name: 'NR-99 Created norm',
    })
    expect(created).toBeChecked()
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'common.cancel',
      }),
    )
    expect(screen.queryByText('NR-99')).not.toBeInTheDocument()
    fireEvent.click(
      screen.getByRole('button', {
        name: 'requirementAssociations.chooseNorms',
      }),
    )
    expect(
      screen.getByRole('checkbox', { name: 'NR-99 Created norm' }),
    ).not.toBeChecked()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('keeps the norm modal open when creation fails', async () => {
    const baseFetch = fetchMock.getMockImplementation() as (
      url: string,
      options?: RequestInit,
    ) => Promise<ReturnType<typeof okJson>>
    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      if (url === '/api/norm-references' && options?.method === 'POST') {
        return Promise.resolve(errJson({ error: 'Duplicate norm' }, 409))
      }
      return baseFetch(url, options)
    })
    render(<RequirementForm mode="create" />)
    await openPicker('Norms')
    fireEvent.click(
      screen.getByRole('button', {
        name: 'requirementAssociations.createNorm',
      }),
    )
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/^normReference\.name/), {
      target: { value: 'Duplicate' },
    })
    fireEvent.change(within(dialog).getByLabelText(/^normReference\.type/), {
      target: { value: 'Standard' },
    })
    fireEvent.change(
      within(dialog).getByLabelText(/^normReference\.reference/),
      { target: { value: 'Reference' } },
    )
    fireEvent.change(within(dialog).getByLabelText(/^normReference\.issuer/), {
      target: { value: 'Issuer' },
    })
    fireEvent.click(within(dialog).getByText('common.save'))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Duplicate norm',
    )
  })
  it('creates packages with actor details, preserves hidden drafts and applies the new membership', async () => {
    const baseFetch = fetchMock.getMockImplementation()
    assert(baseFetch)
    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      if (url === '/api/auth/me')
        return Promise.resolve(
          okJson({
            authenticated: true,
            name: 'no-user',
            hsaId: 'SE123',
            email: 'actor@example.test',
          }),
        )
      if (url === '/api/requirement-packages' && options?.method === 'POST')
        return Promise.resolve(
          okJson({
            id: 99,
            name: 'Created package',
            purposeAndScope: 'Specific purpose',
          }),
        )
      return baseFetch(url, options)
    })
    render(<RequirementForm mode="create" />)
    await openPicker('Packages')
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'hidden by search' },
    })
    fireEvent.click(
      screen.getByRole('button', {
        name: 'requirementAssociations.createPackage',
      }),
    )
    const dialog = screen.getByRole('dialog')
    expect(await within(dialog).findByText('Anonymous')).toBeInTheDocument()
    expect(within(dialog).getByText('SE123')).toBeInTheDocument()
    fireEvent.change(
      within(dialog).getByLabelText(/^requirementPackage.name/),
      { target: { value: ' Created package ' } },
    )
    fireEvent.change(
      within(dialog).getByLabelText(/^requirementPackage.purposeAndScope/),
      { target: { value: ' Specific purpose ' } },
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'common.save' }))
    await waitFor(() =>
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
        'requirementAssociations.choosePackages',
      ),
    )
    expect(screen.getByRole('searchbox')).toHaveValue('hidden by search')
    expect(
      screen.getByText(
        'requirementAssociations.hiddenCreatedPackage: Created package',
      ),
    ).toBeInTheDocument()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } })
    expect(
      within(
        screen.getByRole('rowgroup', {
          name: 'requirementAssociations.selectedOnOpen',
        }),
      ).getByRole('checkbox', { name: 'Created package' }),
    ).toBeChecked()
    applyPicker()
    expect(screen.getByText('Created package')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/requirement-packages',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          name: 'Created package',
          purposeAndScope: 'Specific purpose',
        }),
      }),
    )
    await removeAssociation('Created package')
    await openPicker('Packages')
    expect(
      screen.getByRole('checkbox', { name: 'Created package' }),
    ).not.toBeChecked()
  })

  it('keeps an unsaved creation draft after a rejected discard and retries transport failures', async () => {
    const baseFetch = fetchMock.getMockImplementation()
    assert(baseFetch)
    fetchMock.mockImplementation((url: string, options?: RequestInit) => {
      if (url === '/api/norm-references' && options?.method === 'POST')
        return Promise.reject(new Error('offline'))
      return baseFetch(url, options)
    })
    render(<RequirementForm mode="create" />)
    await openPicker('Norms')
    fireEvent.click(
      screen.getByRole('button', {
        name: 'requirementAssociations.createNorm',
      }),
    )
    const dialog = screen.getByRole('dialog')
    for (const field of ['name', 'type', 'reference', 'issuer'])
      fireEvent.change(
        within(dialog).getByLabelText(new RegExp(`^normReference.${field}`)),
        { target: { value: field } },
      )
    confirmDiscardChangesMock.mockResolvedValueOnce(false)
    const cancel = within(dialog).getByRole('button', { name: 'common.cancel' })
    fireEvent.click(cancel)
    await waitFor(() =>
      expect(confirmDiscardChangesMock).toHaveBeenCalledWith(cancel),
    )
    expect(screen.getByRole('dialog')).toHaveAccessibleName(
      'requirementAssociations.createNorm',
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'common.save' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'common.error',
    )
    expect(
      within(dialog).getByRole('button', { name: 'common.save' }),
    ).toBeEnabled()
    confirmDiscardChangesMock.mockResolvedValueOnce(true)
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() =>
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
        'requirementAssociations.chooseNorms',
      ),
    )
  })
})
