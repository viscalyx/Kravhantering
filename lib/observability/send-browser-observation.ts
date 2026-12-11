import { apiFetch } from '@/lib/http/api-fetch'

export function sendBrowserObservation(
  url: string,
  init: Omit<RequestInit, 'method'>,
): void {
  void apiFetch(
    url,
    { ...init, method: 'POST' },
    { delivery: 'deferred' },
  ).catch(() => undefined)
}
