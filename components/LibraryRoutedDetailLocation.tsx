'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useLibraryRoutedDetailLocation } from '@/lib/observability/library-browser'

export default function LibraryRoutedDetailLocation() {
  useLibraryRoutedDetailLocation(usePathname(), useSearchParams())
  return null
}
