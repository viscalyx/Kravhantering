export const libraryViews = [
  'home',
  'requirements_library',
  'requirement_detail',
  'requirement_history',
] as const
export type LibraryView = (typeof libraryViews)[number]

export const libraryBrowserOutcomes = [
  'success',
  'render_error',
  'read_error',
  'rejected',
  'aborted',
] as const
export type LibraryBrowserOutcome = (typeof libraryBrowserOutcomes)[number]

export const libraryReadSourceHeader = 'x-kravhantering-library-source'
export const libraryReadSources = [
  'initial',
  'continuation',
  'refresh',
  'prefetch',
  'requested',
] as const
export type LibraryReadSource = (typeof libraryReadSources)[number]

export function libraryReadHeaders(
  source: LibraryReadSource,
): Record<typeof libraryReadSourceHeader, LibraryReadSource> {
  return { [libraryReadSourceHeader]: source }
}

export function libraryView(pathname: string): LibraryView | undefined {
  const path = pathname.replace(/^\/(?:sv|en)(?=\/|$)/, '') || '/'
  if (path === '/') return 'home'
  if (/^\/requirements\/?$/.test(path)) return 'requirements_library'
  if (/^\/requirements\/[^/]+\/\d+\/?$/.test(path)) {
    return 'requirement_history'
  }
  if (/^\/requirements\/(?!new\/?$|stewardship\/?$)[^/]+\/?$/.test(path)) {
    return 'requirement_detail'
  }
}
