import {
  type LibraryBrowserOutcome,
  type LibraryBrowserReport,
  type LibraryReadSource,
  type LibraryView,
  libraryReadSourceHeader,
} from './library-contract'
import {
  applicationRelease,
  verifiedLibraryBrowserRelease,
} from './library-release'
import {
  getOpenTelemetryEnvironment,
  isOpenTelemetryEnabled,
} from './otel-config'

type ReadOperation =
  | 'list'
  | 'search'
  | 'detail'
  | 'detail_title'
  | 'history'
  | 'workflow'
  | 'navigation'
  | 'render'
type ServerOutcome = 'success' | 'rejected' | 'technical_error' | 'aborted'

export const libraryNavigationSourceHeader =
  'x-kravhantering-library-navigation-source'

export function libraryNavigationSource(
  headers: NodeJS.Dict<string | string[]>,
): 'prefetch' | 'requested' {
  const routerPrefetch = headers['next-router-prefetch']
  // Next uses value 4 for a requested navigation that also fills the cache.
  if (
    (routerPrefetch !== undefined && routerPrefetch !== '4') ||
    headers['next-router-segment-prefetch'] !== undefined ||
    headers['x-middleware-prefetch'] !== undefined ||
    headers.purpose === 'prefetch' ||
    headers['sec-purpose']?.toString().split(';')[0]?.trim() === 'prefetch'
  )
    return 'prefetch'
  return 'requested'
}

export interface LibraryObservation {
  duration_ms?: number
  opening_failure?: true
  operation: ReadOperation | 'open'
  outcome: LibraryBrowserOutcome | ServerOutcome
  population: 'server' | 'browser'
  reason:
    | 'completed'
    | 'unavailable'
    | 'canceled'
    | 'render_failed'
    | 'read_failed'
  source: LibraryReadSource | 'browser'
  view: LibraryView
}

export type LibraryEvent = LibraryObservation & {
  channel: 'library-observability'
  environment: string
  event: 'library.attempt.completed'
  release: string
  ts: string
}

const runtime = globalThis as typeof globalThis & {
  kravLibraryRecorder?: (event: LibraryEvent) => void
}
export function setLibraryRecorder(
  record?: (event: LibraryEvent) => void,
): void {
  runtime.kravLibraryRecorder = record
}

export function recordLibraryObservation(
  observation: LibraryObservation,
  releaseProof?: string,
): void {
  const event: LibraryEvent = {
    ...observation,
    channel: 'library-observability',
    environment: getOpenTelemetryEnvironment(),
    event: 'library.attempt.completed',
    release:
      observation.population === 'browser'
        ? verifiedLibraryBrowserRelease(releaseProof)
        : applicationRelease(),
    ts: new Date().toISOString(),
  }
  try {
    console.info(JSON.stringify(event))
    if (isOpenTelemetryEnabled()) runtime.kravLibraryRecorder?.(event)
  } catch {
    // Telemetry has no effect on the response.
  }
}

export function recordLibraryBrowserReport({
  view,
  outcome,
  durationMs,
  afterOpening,
  releaseProof,
}: LibraryBrowserReport): void {
  recordLibraryObservation(
    {
      view,
      outcome,
      duration_ms: durationMs,
      operation: afterOpening ? 'render' : 'open',
      population: 'browser',
      reason: {
        success: 'completed',
        render_error: 'render_failed',
        server_render_error: 'render_failed',
        read_error: 'read_failed',
        rejected: 'unavailable',
        aborted: 'canceled',
      }[outcome] as LibraryObservation['reason'],
      source: 'browser',
    },
    releaseProof,
  )
}

type LibraryServerRead =
  | {
      readonly operation: 'list' | 'search'
      readonly source: Exclude<LibraryReadSource, 'prefetch'>
      readonly view: 'requirements_library'
    }
  | {
      readonly operation: 'detail' | 'workflow'
      readonly source: Exclude<LibraryReadSource, 'continuation'>
      readonly view: 'requirement_detail'
    }

export function libraryServerRead(
  request: Request,
  operation: 'list' | 'detail' | 'workflow',
): LibraryServerRead {
  const query = new URL(request.url).searchParams
  const supplied = request.headers.get(libraryReadSourceHeader)
  if (operation === 'list') {
    return {
      operation:
        query.get('descriptionSearch') || query.get('uniqueIdSearch')
          ? 'search'
          : 'list',
      source: query.has('cursor')
        ? 'continuation'
        : supplied === 'refresh'
          ? 'refresh'
          : supplied === 'initial'
            ? 'initial'
            : 'requested',
      view: 'requirements_library',
    } as const
  }
  return {
    operation,
    source:
      supplied === 'prefetch' && operation === 'detail'
        ? 'prefetch'
        : supplied === 'refresh'
          ? 'refresh'
          : supplied === 'initial'
            ? 'initial'
            : 'requested',
    view: 'requirement_detail',
  } as const
}

export function recordLibraryServerOutcome(
  measurement:
    | ReturnType<typeof libraryServerRead>
    | {
        operation: ReadOperation
        source: LibraryReadSource
        view: LibraryView
      },
  start: number,
  outcome: ServerOutcome,
): void {
  recordLibraryObservation({
    ...measurement,
    duration_ms: Math.max(0, Math.round(performance.now() - start)),
    outcome,
    population: 'server',
    reason:
      outcome === 'success'
        ? 'completed'
        : outcome === 'aborted'
          ? 'canceled'
          : outcome === 'technical_error'
            ? measurement.operation === 'render'
              ? 'render_failed'
              : 'read_failed'
            : 'unavailable',
  })
}

export async function observeLibraryRead(
  request: Request,
  operation: 'list' | 'detail' | 'workflow',
  invoke: () => Promise<Response>,
): Promise<Response> {
  const now = performance.now()
  const ingress = Number(
    request.headers.get('x-kravhantering-library-started-at'),
  )
  // Library latency requires a positive offset from this process's time origin.
  const offset = ingress - performance.timeOrigin
  const started =
    Number.isFinite(offset) && offset > 0 && offset <= now ? offset : now
  const measurement = libraryServerRead(request, operation)
  let outcome: ServerOutcome = 'technical_error'
  try {
    const response = await invoke()
    outcome =
      response.status >= 500
        ? 'technical_error'
        : response.status >= 400
          ? 'rejected'
          : 'success'
    return response
  } finally {
    recordLibraryServerOutcome(
      measurement,
      started,
      request.signal?.aborted ? 'aborted' : outcome,
    )
  }
}
