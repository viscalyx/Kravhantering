'use client'

import type { ReactNode } from 'react'

export default function ActionAuditLogPanel({
  children,
}: {
  children?: ReactNode
}) {
  return (
    <section
      aria-labelledby="actionAuditLog-tab"
      className="space-y-6"
      id="actionAuditLog-panel"
      role="tabpanel"
    >
      {children}
    </section>
  )
}
