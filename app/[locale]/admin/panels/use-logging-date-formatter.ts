import { useLocale } from 'next-intl'
import { useMemo } from 'react'

export function useLoggingDateFormatter(
  precision: 'seconds' | 'milliseconds' = 'seconds',
): Intl.DateTimeFormat {
  const locale = useLocale()
  return useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone: 'UTC',
        ...(precision === 'milliseconds'
          ? {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
              second: '2-digit',
              fractionalSecondDigits: 3,
            }
          : { dateStyle: 'medium', timeStyle: 'medium' }),
      }),
    [locale, precision],
  )
}
