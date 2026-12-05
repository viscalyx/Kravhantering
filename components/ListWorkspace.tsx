import type { ComponentProps } from 'react'

interface ListWorkspaceProps extends ComponentProps<'div'> {
  reserveActions?: boolean
}

/** Fluid table workspace; the surrounding section owns the page gutters. */
export default function ListWorkspace({
  className = '',

  reserveActions,
  ...props
}: ListWorkspaceProps) {
  return (
    <div
      {...props}
      className={`list-workspace${reserveActions ? ' list-workspace-with-actions' : ''} ${className}`}
    />
  )
}
