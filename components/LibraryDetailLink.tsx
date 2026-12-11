'use client'

import { type ComponentProps, useRef } from 'react'
import { Link } from '@/i18n/routing'
import { beginLibraryRoutedDetailOpening } from '@/lib/observability/library-browser'

type LibraryDetailLinkProps = Omit<
  ComponentProps<typeof Link>,
  'onNavigate' | 'ref'
>

export default function LibraryDetailLink(props: LibraryDetailLinkProps) {
  const anchor = useRef<HTMLAnchorElement>(null)

  return (
    <Link
      {...props}
      onNavigate={() => {
        if (anchor.current) beginLibraryRoutedDetailOpening(anchor.current.href)
      }}
      ref={anchor}
    />
  )
}
