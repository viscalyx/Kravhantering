/** Parses a proxy-provided start time as milliseconds since the Unix epoch. */
export const parseIngressStartedAt = (
  headerValue: string | null,
  now: number,
): number | undefined => {
  const startedAt = Number(headerValue)
  return Number.isFinite(startedAt) && startedAt > 0 && startedAt <= now
    ? startedAt
    : undefined
}
