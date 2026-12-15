import { AsyncLocalStorage } from 'node:async_hooks'

const runtime = globalThis as typeof globalThis & {
  kravGovernanceDiagnostics?: AsyncLocalStorage<boolean>
}
runtime.kravGovernanceDiagnostics ??= new AsyncLocalStorage<boolean>()
const diagnostics = runtime.kravGovernanceDiagnostics

export function withGovernanceDiagnostics<T>(run: () => T): T {
  return diagnostics.run(true, run)
}

export function hasGovernanceDiagnostics(): boolean {
  return diagnostics.getStore() === true
}
