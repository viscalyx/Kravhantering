'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import AnimatedHelpPanel from '@/components/AnimatedHelpPanel'
import FieldHelpButton from '@/components/FieldHelpButton'

interface LoggingFieldLabelProps {
  fieldId: string
  help: string
  label: string
}

export default function LoggingFieldLabel({
  fieldId,
  help,
  label,
}: LoggingFieldLabelProps) {
  const t = useTranslations('common')
  const [expanded, setExpanded] = useState(false)
  const helpId = `${fieldId}-help`

  return (
    <>
      <div className="flex items-center gap-1.5">
        <label
          className="font-medium"
          htmlFor={fieldId}
          id={`${fieldId}-label`}
        >
          {label}
        </label>
        <FieldHelpButton
          controls={helpId}
          expanded={expanded}
          label={`${t('help')}: ${label}`}
          onClick={() => setExpanded(open => !open)}
        />
      </div>
      <div className="empty:hidden" id={helpId}>
        <AnimatedHelpPanel id={`${helpId}-text`} isOpen={expanded}>
          {help}
        </AnimatedHelpPanel>
      </div>
    </>
  )
}
