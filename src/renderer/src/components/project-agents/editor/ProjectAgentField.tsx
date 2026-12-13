import React from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/class-names'

/** Rótulo de seção do editor, igual aos do editor de automações (11px, caixa alta). */
export const PROJECT_AGENT_SECTION_LABEL_CLASS =
  'text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground'

export function ProjectAgentEditorSection({
  title,
  action,
  children,
  className
}: {
  title: React.ReactNode
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <section className={cn('space-y-3', className)}>
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h3 className={PROJECT_AGENT_SECTION_LABEL_CLASS}>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Rótulo + controle + ajuda ou erro, no molde de SettingsFormControls (erro via aria-invalid). */
export function ProjectAgentField({
  id,
  label,
  hint,
  error,
  children,
  className
}: {
  id: string
  label: React.ReactNode
  hint?: React.ReactNode
  error?: React.ReactNode
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <div className={cn('min-w-0 space-y-1.5', className)}>
      <Label htmlFor={id} variant="settings">
        {label}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

/** `aria-describedby` do campo: o erro quando houver, senão a ajuda. */
export function projectAgentFieldDescribedBy(
  id: string,
  { error, hint }: { error?: React.ReactNode; hint?: React.ReactNode }
): string | undefined {
  if (error) {
    return `${id}-error`
  }
  return hint ? `${id}-hint` : undefined
}
