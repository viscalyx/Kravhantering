'use client'

// Throwaway decision aid. All six procurement histories live in this component.
import { ArrowLeft, ArrowRight, FilePenLine, History } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import FormModal from '@/components/FormModal'
import RequirementDetailCard from '@/components/RequirementDetailCard'
import RequirementDetailSections from '@/components/RequirementDetailSections'
import RequirementsTable from '@/components/RequirementsTable'
import { devMarker } from '@/lib/developer-mode-markers'
import {
  type FilterValues,
  type RequirementRow,
  type RequirementSortState,
} from '@/lib/requirements/list-view'

type Wording = {
  text: string
  reason: string
  time: string
  actor: string
  reference?: string
}
type Example = { id: number; code: string; local: boolean; history: Wording[] }
type Draft = { text: string; reason: string; reference: string }
type Phase = 'open' | 'award' | 'agreement'
const btn =
  'inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border bg-white px-2.5 py-1 text-sm font-medium text-primary-800 hover:bg-primary-50 dark:bg-secondary-900 dark:text-primary-200'
const field =
  'block w-full rounded-lg border bg-white p-2 dark:bg-secondary-900'
const variantKeys = ['A', 'B', 'C']
const demoColumns = [
  'uniqueId',
  'description',
  'area',
  'needsReference',
  'specificationItemStatus',
] as const
const marker = (name: string, value: string) =>
  devMarker({
    context: 'requirements specification detail',
    name,
    value,
    priority: 350,
  })

function examples(sv: boolean): Example[] {
  const topics = sv
    ? ['en supportfråga', 'en beställning', 'en begäran om rättelse']
    : ['a support request', 'an order', 'a correction request']
  return [2, 0, 1, 2, 0, 1].map((count, i) => {
    const local = i >= 3
    const code = local ? 'UK-00' + (i - 2) : 'SUP000' + (i + 1)
    const history = [10, 7, local ? 10 : 5]
      .slice(0, count + 1)
      .map((days, j) => ({
        text: sv
          ? `Leverantören ska besvara ${topics[i % 3]} inom ${days} arbetsdagar.`
          : `The supplier must respond to ${topics[i % 3]} within ${days} working days.`,
        reason:
          j === 0
            ? ''
            : sv
              ? days === 10
                ? 'Verksamheten behöver den ursprungliga svarstiden.'
                : 'Verksamheten behöver svar tidigare.'
              : days === 10
                ? 'The service needs the original response time.'
                : 'The service needs a faster response.',
        time: ['2026-09-01 09:00', '2026-09-08 11:15', '2026-09-15 14:20'][j],
        actor: ['Kim', 'Alex', 'Kim'][j],
        reference: j === 1 ? 'B-12' : undefined,
      }))
    // The long example has the same scope in every revision.
    if (i === 2 || i === 5)
      for (const step of history)
        step.text += sv
          ? '\nSvaret ska ange vilken uppgift som behöver rättas, vem som ansvarar för rättelsen och när beställaren får besked. Om flera uppgifter berörs ska svaret redovisa varje uppgift för sig.'
          : '\nThe response must identify each item to correct, who is responsible and when the customer will receive an update. If several items require correction, the response must describe each one separately.'
    return { id: i + 1, code, local, history }
  })
}
export default function ReplacementPrototype({
  title,
  variant,
}: {
  title: ReactNode
  variant: string
}) {
  const locale = useLocale()
  const sv = locale === 'sv'
  const l = (a: string, b: string) => (sv ? a : b)
  const tr = useTranslations('requirement')
  const ts = useTranslations('specification')
  const [items, setItems] = useState(() => examples(sv))
  const [expanded, setExpanded] = useState<number | null>(null)
  const [phase, setPhase] = useState<Phase>('open')
  const [role, setRole] = useState('owner')
  const [filters, setFilters] = useState<FilterValues>({})
  const [sort, setSort] = useState<RequirementSortState>({
    by: 'uniqueId',
    direction: 'asc',
  })
  const [drafts, setDrafts] = useState<Record<number, Draft>>(() => ({
    2: {
      text: l(
        'Leverantören ska besvara en beställning inom 7 arbetsdagar.',
        'The supplier must respond to an order within 7 working days.',
      ),
      reason: l(
        'Beställaren behöver besked tidigare.',
        'The customer needs an earlier response.',
      ),
      reference: '',
    },
  }))
  const [edit, setEdit] = useState<Draft | null>(null)
  const draftTrigger = useRef<HTMLButtonElement>(null)
  const draftInvoker = useRef<HTMLButtonElement>(null)
  const draftText = useRef<HTMLTextAreaElement>(null)
  const [library, setLibrary] = useState(false)
  const [chosen, setChosen] = useState(0)
  const [help, setHelp] = useState(false)
  const [message, setMessage] = useState('')
  const names = [
    l('Gällande först', 'Current first'),
    l('Jämför två lydelser', 'Compare two wordings'),
    l('Tidslinje', 'Timeline'),
  ]
  const index = variantKeys.indexOf(variant)
  function switchVariant(offset: number) {
    const url = new URL(window.location.href)
    url.searchParams.set('variant', variantKeys[(index + offset + 3) % 3])
    if (window.location.protocol === 'file:') {
      window.location.hash = 'variant=' + url.searchParams.get('variant')
    } else {
      window.history.replaceState(null, '', url)
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        (e.target instanceof Element &&
          e.target.closest(
            'input,select,textarea,button,summary,[contenteditable=true]',
          ))
      )
        return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        switchVariant(e.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [index])

  function selectRow(id: number) {
    setExpanded(expanded === id ? null : id)
    setEdit(null)
    setChosen(0)
    setLibrary(false)
    setMessage('')
    setHelp(false)
  }
  function openDraft(item: Example, trigger: HTMLButtonElement) {
    draftInvoker.current = trigger
    if (item.id !== expanded) {
      setExpanded(item.id)
      setChosen(0)
    }
    setEdit(
      drafts[item.id] ?? {
        text: item.history.at(-1)!.text,
        reason: '',
        reference: '',
      },
    )
    setLibrary(false)
    setMessage('')
  }
  function setScenario(value: Phase) {
    setPhase(value)
    setEdit(null)
    setDrafts({})
    setMessage('')
    setLibrary(false)
  }
  const openSavedDraftLabel = l(
    'Öppna sparat ersättningsutkast',
    'Open saved replacement draft',
  )
  const currentLabel = l('Gällande lydelse', 'Current wording')
  const original = l('Ursprunglig lydelse', 'Original wording')
  const stepName = (n: number) =>
    n ? l('Ersättning ', 'Replacement ') + n : original
  const areaName = l('Support', 'Support')
  const rows: RequirementRow[] = items
    .filter(x => {
      const desc = x.history.at(-1)!.text.toLocaleLowerCase(locale)
      return (
        desc.includes(
          (filters.descriptionSearch ?? '').toLocaleLowerCase(locale),
        ) &&
        x.code
          .toLowerCase()
          .includes((filters.uniqueIdSearch ?? '').toLowerCase()) &&
        (!filters.areaIds?.length ||
          (!x.local && filters.areaIds.includes(1))) &&
        (!filters.needsReferenceIds?.length ||
          filters.needsReferenceIds.includes(1)) &&
        (!filters.specificationItemStatusIds?.length ||
          filters.specificationItemStatusIds.includes(1))
      )
    })
    .map(x => ({
      id: x.id,
      uniqueId: x.code,
      area: x.local ? null : { name: areaName },
      isSpecificationLocal: x.local,
      needsReference: 'SUP-01',
      needsReferenceId: 1,
      specificationItemStatusId: 1,
      specificationItemStatusNameSv: 'Inkluderad',
      specificationItemStatusNameEn: 'Included',
      specificationItemStatusColor: '#2563eb',
      isArchived: false,
      version: {
        description: x.history.at(-1)!.text,
        versionNumber: 2,
        categoryNameSv: null,
        categoryNameEn: null,
        verifiable: true,
        priorityLevelId: null,
        priorityLevelNameEn: null,
        priorityLevelNameSv: null,
        priorityLevelColor: null,
        priorityLevelSortOrder: null,
        status: 0,
        statusColor: null,
        statusNameEn: null,
        statusNameSv: null,
        qualityCharacteristicNameEn: null,
        qualityCharacteristicNameSv: null,
        typeNameEn: null,
        typeNameSv: null,
      },
    }))
  function sortText(row: RequirementRow) {
    return sort.by === 'description'
      ? row.version!.description!
      : sort.by === 'area'
        ? (row.area?.name ?? '')
        : sort.by === 'uniqueId'
          ? row.uniqueId
          : ''
  }
  rows.sort(
    (a, b) =>
      sortText(a).localeCompare(sortText(b), locale, { numeric: true }) *
      (sort.direction === 'asc' ? 1 : -1),
  )
  function detail(id: number) {
    const item = items.find(x => x.id === id)!
    const steps = item.history
    const n = steps.length - 1
    const current = steps[n]
    const saved = drafts[id]
    const historical = (i: number) => (
      <article key={i} className="space-y-1 border-l-2 pl-3">
        <h4 className="font-semibold">
          {stepName(i)} · {l('Tidigare lydelse', 'Previous wording')}
        </h4>
        <p className="text-xs">
          {steps[i].time} – {steps[i + 1].time}
        </p>
        <p className="whitespace-pre-wrap wrap-anywhere leading-6">
          <del>{steps[i].text}</del>
        </p>
        <p>
          {i ? steps[i].reason + ' · ' : ''}
          {steps[i].actor}
          {steps[i].reference && ' · ' + steps[i].reference}
        </p>
      </article>
    )
    const currentCard = (
      <RequirementDetailCard
        {...marker('detail pane', 'current procurement wording')}
      >
        <h3 className="font-semibold text-primary-800 dark:text-primary-200">
          {currentLabel} · {stepName(n)}
        </h3>
        <RequirementDetailSections
          description={current.text}
          descriptionLabel={tr('description')}
          acceptanceCriteria={l(
            'Svarstiden ska framgå av ärendeloggen.',
            'The request log must show the response time.',
          )}
          acceptanceCriteriaLabel={tr('acceptanceCriteria')}
          verificationMethod={l(
            'Granska ärendeloggen.',
            'Inspect the request log.',
          )}
          verificationMethodLabel={tr('verificationMethod')}
          emptyLabel="—"
          metadata={[
            { id: 'identity', label: tr('uniqueId'), value: item.code },
            {
              id: 'source',
              label: l('Ursprung', 'Source'),
              value: item.local
                ? l('Unikt krav', 'Unique requirement')
                : l('Bibliotekskrav', 'Library requirement') +
                  ' · ' +
                  item.code +
                  ' · ' +
                  tr('version') +
                  ' 2',
            },
            {
              id: 'time',
              label: l('Gäller från', 'Effective from'),
              value: current.time,
            },
            {
              id: 'actor',
              label: n
                ? l('Beslutat av', 'Confirmed by')
                : l('Utlämnat av', 'Released by'),
              value: current.actor,
            },
            ...(n
              ? [
                  {
                    id: 'why',
                    label: l('Ändringsorsak', 'Reason for change'),
                    value: current.reason,
                  },
                  ...(current.reference
                    ? [
                        {
                          id: 'reference',
                          label: l('Beslutsunderlag', 'Decision reference'),
                          value: current.reference,
                        },
                      ]
                    : []),
                ]
              : []),
          ]}
          references={[]}
          referencesLabel={tr('normReferences')}
          requirementPackages={[]}
          requirementPackagesLabel={tr('requirementPackage')}
          showRequirementPackages={!item.local}
          developerModeContext="requirements specification detail > current procurement wording"
        />
      </RequirementDetailCard>
    )
    const oldIds = Array.from({ length: n }, (_, i) => n - i - 1)
    const past = <div className="space-y-3">{oldIds.map(historical)}</div>
    function forgetDraft() {
      draftInvoker.current = draftTrigger.current
      setDrafts(previous => {
        const copy = { ...previous }
        delete copy[id]
        return copy
      })
    }
    const locked =
      phase === 'award'
        ? l('Tilldelningen har registrerats.', 'The award has been recorded.')
        : l(
            'Det första avtalet har bekräftats.',
            'The first agreement has been confirmed.',
          )
    return (
      <div className="space-y-3 p-2">
        {variant === 'A' && (
          <>
            {currentCard}
            {n > 0 && (
              <details className="rounded-xl border p-3">
                <summary className="cursor-pointer font-medium">
                  {l('Tidigare lydelser', 'Previous wordings')} ({n})
                </summary>
                <div className="mt-3">{past}</div>
              </details>
            )}
          </>
        )}
        {variant === 'B' && (
          <div className="grid items-start gap-2 @min-[640px]:grid-cols-2">
            {currentCard}
            {n > 0 && (
              <RequirementDetailCard>
                <label>
                  {l('Jämför med', 'Compare with')}
                  <select
                    className={field}
                    value={chosen}
                    onChange={e => setChosen(Number(e.target.value))}
                  >
                    {oldIds.map(i => (
                      <option key={i} value={i}>
                        {stepName(i)}
                      </option>
                    ))}
                  </select>
                </label>
                {historical(chosen)}
              </RequirementDetailCard>
            )}
          </div>
        )}
        {variant === 'C' && (
          <div className="space-y-3 border-l-2 border-primary-400 pl-3">
            <h3 className="font-semibold">
              {l(
                'Lydelser från utlämnande till i dag',
                'Wordings from release to today',
              )}
            </h3>
            {[...oldIds].reverse().map(historical)}
            {currentCard}
          </div>
        )}
        <div
          className="flex flex-wrap items-center gap-2"
          {...marker('action group', 'procurement requirement actions')}
        >
          <button
            type="button"
            className={btn}
            ref={draftTrigger}
            disabled={phase !== 'open'}
            onClick={event => openDraft(item, event.currentTarget)}
          >
            {saved
              ? openSavedDraftLabel
              : l('Ersätt krav', 'Replace requirement')}
          </button>
          {phase !== 'open' && <span>{locked}</span>}
          {(item.local || n > 0) && (
            <button
              type="button"
              className={btn}
              onClick={() => {
                setEdit(null)
                setLibrary(!library)
              }}
            >
              {item.local
                ? ts('graduateLocalRequirement')
                : l('Registrera förslag', 'Register suggestion')}
            </button>
          )}
        </div>
        {library && (
          <aside className="rounded-xl border p-3">
            <strong>
              {item.local
                ? l(
                    'Underlag till nytt biblioteksutkast',
                    'Source for a new library draft',
                  )
                : l(
                    'Underlag till förbättringsförslag',
                    'Source for an improvement suggestion',
                  )}
            </strong>
            <p>
              {item.code} · {stepName(n)}
            </p>
            <p>{current.text}</p>
            <small>
              {l(
                'Här prövar vi var åtgärden ska ligga.',
                'This prototype tests where to place the action.',
              )}
            </small>
          </aside>
        )}
        <FormModal
          open={edit !== null}
          title={
            l('Utkast till ersättning', 'Replacement draft') + ' · ' + item.code
          }
          titleId="replacement-draft-title"
          developerModeValue="procurement replacement draft"
          initialFocusRef={draftText}
          returnFocusRef={draftInvoker}
          onClose={() => setEdit(null)}
        >
          {edit && (
            <form
              className="space-y-4"
              onSubmit={e => {
                e.preventDefault()
                setDrafts({ ...drafts, [id]: edit })
                setEdit(null)
                setMessage(
                  l(
                    'Utkastet är sparat. Den tidigare lydelsen gäller fortfarande.',
                    'Draft saved. The current wording still applies.',
                  ),
                )
              }}
            >
              {saved && (
                <div className="rounded-lg border bg-secondary-50 p-3 dark:bg-secondary-800">
                  <h3 className="font-semibold">{currentLabel}</h3>
                  <p className="whitespace-pre-wrap wrap-anywhere">
                    {current.text}
                  </p>
                </div>
              )}
              <label className="block">
                {l('Ny kravtext', 'New requirement text')}
                <textarea
                  className={field}
                  ref={draftText}
                  rows={4}
                  value={edit.text}
                  onChange={e => setEdit({ ...edit, text: e.target.value })}
                  aria-describedby="replacement-intent"
                />
              </label>
              <p className="text-sm" id="replacement-intent">
                {l(
                  'Ändringar måste bibehålla kravintention. Det innebär att kravets grundläggande avsikt och inriktning är oförändrad, även om lydelsen justeras, preciseras eller förtydligas.',
                  'Changes must preserve the requirement intent. Its fundamental purpose and scope must stay the same when the wording changes.',
                )}
              </p>
              <label className="block">
                {l('Motivering till beslutet', 'Reason for the decision')}
                <input
                  className={field}
                  value={edit.reason}
                  onChange={e => setEdit({ ...edit, reason: e.target.value })}
                />
              </label>
              <label className="block">
                {l(
                  'Hänvisning till beslutsunderlag (frivilligt)',
                  'Decision reference (optional)',
                )}
                <input
                  className={field}
                  value={edit.reference}
                  onChange={e =>
                    setEdit({ ...edit, reference: e.target.value })
                  }
                />
              </label>
              <p className="text-sm">
                {role === 'owner'
                  ? l(
                      'Spara utkast om du vill fortsätta senare. När kravtexten har ändrats och du har angett en motivering kan du välja Bekräfta ersättning. Då börjar den nya lydelsen gälla.',
                      'Save the draft to continue later. After changing the requirement text and entering a reason, choose Confirm replacement to put the new wording into effect.',
                    )
                  : l(
                      'När du sparar kan den kravunderlagsansvariga eller en administratör öppna utkastet på kravets rad och bekräfta ersättningen.',
                      'When you save, the specification lead or an administrator can open the draft from the requirement row and confirm the replacement.',
                    )}
              </p>
              <div className="flex flex-wrap gap-2">
                <button className={btn} type="submit">
                  {l('Spara utkast', 'Save draft')}
                </button>
                {role === 'owner' && (
                  <button
                    className="btn-primary"
                    type="button"
                    disabled={
                      !edit.text.trim() ||
                      edit.text.trim() === current.text.trim() ||
                      !edit.reason.trim()
                    }
                    onClick={() => {
                      const step = {
                        ...edit,
                        text: edit.text.trim(),
                        time: new Date().toLocaleString(locale),
                        actor: l('Ansvarig (exempel)', 'Owner (example)'),
                      }
                      setItems(
                        items.map(x =>
                          x.id === id
                            ? { ...x, history: [...x.history, step] }
                            : x,
                        ),
                      )
                      setEdit(null)
                      forgetDraft()
                      setMessage(
                        l(
                          'Ersättningen gäller nu.',
                          'The replacement is now in effect.',
                        ),
                      )
                    }}
                  >
                    {l('Bekräfta ersättning', 'Confirm replacement')}
                  </button>
                )}
                {saved && (
                  <button
                    className={btn}
                    type="button"
                    onClick={() => {
                      forgetDraft()
                      setEdit(null)
                      setMessage(l('Utkastet är borttaget.', 'Draft removed.'))
                    }}
                  >
                    {l('Ta bort utkast', 'Remove draft')}
                  </button>
                )}
                <button
                  className={btn}
                  type="button"
                  onClick={() => setEdit(null)}
                >
                  {l('Avbryt', 'Cancel')}
                </button>
              </div>
            </form>
          )}
        </FormModal>
        <p role="status">{message}</p>
      </div>
    )
  }
  return (
    <div className="@container" data-replacement-prototype="">
      <RequirementsTable
        presentation="specification"
        stickyTitle={title}
        stickyTitleLayout="above-actions"
        areas={[{ id: 1, name: areaName }]}
        needsReferenceOptions={[{ id: 1, text: 'SUP-01' }]}
        specificationItemStatuses={[
          {
            id: 1,
            nameSv: 'Inkluderad',
            nameEn: 'Included',
            descriptionSv: null,
            descriptionEn: null,
            iconName: null,
            color: '#2563eb',
            sortOrder: 1,
          },
        ]}
        defaultVisibleColumns={[...demoColumns]}
        visibleColumns={[...demoColumns]}
        wrapDescription
        rows={rows}
        locale={locale}
        filterValues={filters}
        onFilterChange={setFilters}
        sortState={sort}
        onSortChange={setSort}
        onRowClick={selectRow}
        expandedId={expanded}
        renderExpanded={detail}
        prototypeRowNote={row => {
          const x = items.find(v => v.id === row.id)!
          return (
            <div className="flex flex-wrap items-center gap-2">
              {x.history.length > 1 && (
                <span
                  className="inline-flex items-center gap-1 rounded-md border border-primary-300 px-1.5 text-xs font-medium text-primary-800 dark:text-primary-200"
                  {...marker('requirement badge', 'procurement replacement')}
                >
                  <History aria-hidden="true" size={13} />
                  {stepName(x.history.length - 1)}
                </span>
              )}
              {drafts[x.id] && (
                <button
                  type="button"
                  className="inline-flex min-h-7 items-center gap-1 rounded-md border border-amber-400 bg-amber-50 px-2 text-xs font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-100"
                  {...marker('table action', 'open saved replacement draft')}
                  aria-label={
                    openSavedDraftLabel + l(' för ', ' for ') + x.code
                  }
                  onClick={event => {
                    event.stopPropagation()
                    openDraft(x, event.currentTarget)
                  }}
                >
                  <FilePenLine aria-hidden="true" size={14} />
                  {openSavedDraftLabel}
                </button>
              )}
            </div>
          )
        }}
        statusRow={
          <div className="flex flex-wrap items-center gap-3 px-2 py-1 text-sm">
            <button
              className={btn}
              onClick={() => setHelp(!help)}
              aria-expanded={help}
            >
              {l('Hjälp', 'Help')}
            </button>
            {help && (
              <p>
                {l(
                  'Listan söker, sorterar och filtrerar på det som gäller nu. Öppna ett krav för att läsa tidigare lydelser.',
                  'The list searches, sorts and filters current content. Open a requirement to read its previous wordings.',
                )}
              </p>
            )}
          </div>
        }
      />
      {createPortal(
        <div
          data-prototype-controls=""
          className="fixed bottom-2 left-1/2 z-50 flex w-max max-w-[96vw] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-xl border bg-secondary-900 px-3 py-2 text-xs text-white shadow-lg"
          aria-label={l('Prototypval', 'Prototype controls')}
        >
          <strong>
            {l('Prototyp · exempeldata', 'Prototype · sample data')}
          </strong>
          <button
            className="min-h-7 min-w-7"
            aria-label={l('Föregående variant', 'Previous variant')}
            onClick={() => switchVariant(-1)}
          >
            <ArrowLeft size={18} />
          </button>
          <span role="status">
            {variant} · {names[index]}
          </span>
          <button
            className="min-h-7 min-w-7"
            aria-label={l('Nästa variant', 'Next variant')}
            onClick={() => switchVariant(1)}
          >
            <ArrowRight size={18} />
          </button>
          <select
            className="rounded bg-secondary-800 p-1"
            aria-label={l('Upphandlingens läge', 'Procurement stage')}
            value={phase}
            onChange={e => setScenario(e.target.value as Phase)}
          >
            <option value="open">
              {l('Efter utlämnande', 'After release')}
            </option>
            <option value="award">
              {l('Efter tilldelning', 'After award')}
            </option>
            <option value="agreement">
              {l('Efter bekräftat avtal', 'After agreement confirmation')}
            </option>
          </select>
          <select
            className="rounded bg-secondary-800 p-1"
            aria-label={l('Roll i exemplet', 'Example role')}
            value={role}
            onChange={e => setRole(e.target.value)}
          >
            <option value="owner">{l('Ansvarig', 'Owner')}</option>
            <option value="author">{l('Medförfattare', 'Co-author')}</option>
          </select>
        </div>,
        document.body,
      )}
    </div>
  )
}
