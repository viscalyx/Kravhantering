export const importOperations = {
  library: {
    execute: 'import.library.execute',
    preview: 'import.library.preview',
  },
  specification: {
    execute: 'import.specification.execute',
    preview: 'import.specification.preview',
  },
  unknown: {
    execute: 'import.unknown.execute',
    preview: 'import.unknown.preview',
  },
} as const

export const importOperationNames = [
  importOperations.library.preview,
  importOperations.library.execute,
  importOperations.specification.preview,
  importOperations.specification.execute,
  importOperations.unknown.preview,
  importOperations.unknown.execute,
] as const

export function importDestination(
  kind: unknown,
): keyof typeof importOperations {
  if (kind === 'requirements_library') return 'library'
  if (kind === 'requirements_specification') return 'specification'
  return 'unknown'
}
