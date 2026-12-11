import { useLocale } from 'next-intl'
import { useMemo } from 'react'

export function useLoggingDateFormatter(): Intl.DateTimeFormat {
  const locale = useLocale()
  return useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'medium',
        timeZone: 'UTC',
      }),
    [locale],
  )
}
