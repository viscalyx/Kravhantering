import { createHmac, timingSafeEqual } from 'node:crypto'
import { getAuthConfig } from '@/lib/auth/config'
import { readBuildMetadata } from '@/lib/build-metadata'
import { getOpenTelemetryEnvironment } from './otel-config'

const releasePattern = /^[A-Za-z0-9][A-Za-z0-9.+_-]{0,79}$/
const unknownRelease = 'unknown'
let release: string | undefined

function buildRelease(): string {
  if (release) return release
  const version = readBuildMetadata()?.version
  release = version && releasePattern.test(version) ? version : unknownRelease
  return release
}

export function applicationRelease(): string {
  const build = buildRelease()
  return build === unknownRelease && process.env.NODE_ENV === 'development'
    ? 'development'
    : build
}

function signRelease(release: string): string | undefined {
  // The session secret persists across releases. Scope the HMAC to this
  // purpose and environment so the proof only identifies a served release.
  try {
    return createHmac('sha256', getAuthConfig().cookiePassword)
      .update('kravhantering.library.browser-release.v1\0')
      .update(getOpenTelemetryEnvironment())
      .update('\0')
      .update(release)
      .digest('base64url')
  } catch {
    // An unavailable signer leaves attribution unknown.
    return undefined
  }
}

export function issueLibraryReleaseProof(): string | undefined {
  const servedRelease = buildRelease()
  if (servedRelease === unknownRelease) return
  const signature = signRelease(servedRelease)
  return signature ? `${servedRelease}:${signature}` : undefined
}

export function verifiedLibraryBrowserRelease(proof?: string): string {
  if (!proof) return unknownRelease
  const [servedRelease, signature, extra] = proof.split(':')
  if (
    !releasePattern.test(servedRelease) ||
    signature?.length !== 43 ||
    /[^A-Za-z0-9_-]/.test(signature) ||
    extra !== undefined
  ) {
    return unknownRelease
  }

  const expected = signRelease(servedRelease)
  return expected &&
    timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    ? servedRelease
    : unknownRelease
}
