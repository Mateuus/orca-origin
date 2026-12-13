import React, { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'
import { errorMessage } from '../../../../../shared/errors/error-message'
import type { ProjectAgentAliasesSnapshot } from '../../../../../shared/project-agents/project-agent-api-types'
import { projectAgentEnvironmentLabel } from '../../../../../shared/project-agents/project-agent-environment'
import { isValidProjectAgentAliasName } from '../../../../../shared/project-agents/project-agent-ids'
import {
  PROJECT_AGENT_ACCOUNT_PROVIDERS,
  type ProjectAgentAccountProvider,
  type ProjectAgentEnvironment
} from '../../../../../shared/project-agents/project-agent-types'
import {
  projectAgentAccountName,
  projectAgentProviderLabel
} from '../../project-agents/model/project-agent-labels'
import type { ProjectAgentAliasBinding } from './ProjectAgentAliasesView'
import { runThenSettle } from '@/lib/project-agents/run-then-settle'

export type ProjectAgentAliasDialogRequest = { mode: 'create' } | { mode: 'bind'; alias: string }

export type ProjectAgentAliasDialogSubmit = {
  name: string
  binding: ProjectAgentAliasBinding | null
}

/** Criar um apelido (vínculo opcional) ou vincular um existente a uma conta. */
export function ProjectAgentAliasDialog({
  request,
  snapshot,
  onClose,
  onSubmit
}: {
  request: ProjectAgentAliasDialogRequest | null
  snapshot: ProjectAgentAliasesSnapshot | null
  onClose: () => void
  onSubmit: (value: ProjectAgentAliasDialogSubmit) => Promise<void>
}): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog
      open={request !== null && snapshot !== null}
      onOpenChange={(open) => !open && !busy && onClose()}
    >
      {request && snapshot ? (
        <AliasDialogBody
          key={request.mode === 'bind' ? `bind:${request.alias}` : 'create'}
          request={request}
          snapshot={snapshot}
          onBusy={setBusy}
          onSubmit={onSubmit}
        />
      ) : null}
    </Dialog>
  )
}

function AliasDialogBody({
  request,
  snapshot,
  onBusy,
  onSubmit
}: {
  request: ProjectAgentAliasDialogRequest
  snapshot: ProjectAgentAliasesSnapshot
  onBusy: (busy: boolean) => void
  onSubmit: (value: ProjectAgentAliasDialogSubmit) => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const [name, setName] = useState(request.mode === 'bind' ? request.alias : '')
  const [provider, setProvider] = useState<ProjectAgentAccountProvider>('claude')
  const [environment, setEnvironment] = useState<ProjectAgentEnvironment>(snapshot.hostEnvironment)
  const [accountId, setAccountId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [attempted, setAttempted] = useState(false)
  const accounts = snapshot.accounts.filter(
    (account) => account.provider === provider && account.environment === environment
  )
  const trimmed = name.trim()
  const nameError =
    request.mode !== 'create' || (!attempted && trimmed === '')
      ? null
      : trimmed === ''
        ? t('projectAgents.aliases.nameEmpty', 'Give the alias a name.')
        : !isValidProjectAgentAliasName(trimmed)
          ? t(
              'projectAgents.aliases.nameInvalid',
              'Use letters, numbers, dots, dashes or underscores.'
            )
          : snapshot.aliases.some((alias) => alias.name === trimmed)
            ? t('projectAgents.aliases.nameTaken', 'This alias already exists.')
            : null
  const needsAccount = request.mode === 'bind'

  const submit = async (): Promise<void> => {
    setAttempted(true)
    if (request.mode === 'create' && (trimmed === '' || nameError)) {
      return
    }
    if (needsAccount && !accountId) {
      return
    }
    setSubmitting(true)
    onBusy(true)
    setFailure(null)
    await runThenSettle(
      async () => {
        try {
          await onSubmit({
            name: trimmed,
            binding: accountId ? { provider, environment, accountId } : null
          })
        } catch (error) {
          setFailure(errorMessage(error))
        }
      },
      () => {
        setSubmitting(false)
        onBusy(false)
      }
    )
  }

  return (
    <DialogContent size="form" busy={submitting}>
      <DialogHeader>
        <DialogTitle>
          {request.mode === 'create'
            ? t('projectAgents.aliases.createTitle', 'New account alias')
            : t('projectAgents.aliases.bindTitle', 'Link {{name}} to an account', {
                name: request.alias
              })}
        </DialogTitle>
        <DialogDescription>
          {t(
            'projectAgents.aliases.dialogCopy',
            'Agents ask for the alias; each environment links it to one of its accounts. Credentials stay where they are.'
          )}
        </DialogDescription>
      </DialogHeader>
      <form
        id="project-agent-alias-form"
        className="space-y-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {request.mode === 'create' ? (
          <div className="space-y-1.5">
            <Label htmlFor="project-agent-alias-name" variant="dialog-field">
              {t('projectAgents.aliases.name', 'Name')}
            </Label>
            <Input
              id="project-agent-alias-name"
              autoFocus
              value={name}
              autoComplete="off"
              spellCheck={false}
              placeholder={t('projectAgents.aliases.namePlaceholder', 'work')}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? 'project-agent-alias-name-error' : undefined}
              onChange={(event) => setName(event.target.value)}
            />
            {nameError ? (
              <p
                id="project-agent-alias-name-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {nameError}
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="project-agent-alias-provider" variant="dialog-field">
              {t('projectAgents.editor.provider', 'Provider')}
            </Label>
            <Select
              value={provider}
              onValueChange={(value) => {
                const next = PROJECT_AGENT_ACCOUNT_PROVIDERS.find((entry) => entry === value)
                if (next) {
                  setProvider(next)
                  setAccountId('')
                }
              }}
            >
              <SelectTrigger id="project-agent-alias-provider" size="sm" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROJECT_AGENT_ACCOUNT_PROVIDERS.map((entry) => (
                  <SelectItem key={entry} value={entry}>
                    {projectAgentProviderLabel(entry)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-agent-alias-environment" variant="dialog-field">
              {t('projectAgents.setup.environment', 'Environment')}
            </Label>
            <Select
              value={environment}
              onValueChange={(value) => {
                const next = snapshot.environments.find((entry) => entry === value)
                if (next) {
                  setEnvironment(next)
                  setAccountId('')
                }
              }}
            >
              <SelectTrigger id="project-agent-alias-environment" size="sm" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {snapshot.environments.map((entry) => (
                  <SelectItem key={entry} value={entry}>
                    {projectAgentEnvironmentLabel(entry)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="project-agent-alias-account" variant="dialog-field">
            {request.mode === 'create'
              ? t('projectAgents.aliases.accountOptional', 'Account (optional)')
              : t('projectAgents.launch.account', 'Account')}
          </Label>
          <Select value={accountId} disabled={accounts.length === 0} onValueChange={setAccountId}>
            <SelectTrigger
              id="project-agent-alias-account"
              size="sm"
              className="w-full"
              aria-invalid={attempted && needsAccount && !accountId ? true : undefined}
            >
              <SelectValue
                placeholder={
                  accounts.length === 0
                    ? t(
                        'projectAgents.aliases.noAccounts',
                        'No {{provider}} accounts in {{environment}}',
                        {
                          provider: projectAgentProviderLabel(provider),
                          environment: projectAgentEnvironmentLabel(environment)
                        }
                      )
                    : t('projectAgents.aliases.pickAccount', 'Pick an account')
                }
              />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((account) => (
                <SelectItem key={account.id} value={account.id}>
                  {projectAgentAccountName(account)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {failure ? <DialogError>{failure}</DialogError> : null}
      </form>
      <DialogFooter>
        <DialogCancel />
        <Button
          size="sm"
          type="submit"
          form="project-agent-alias-form"
          disabled={submitting || (needsAccount && !accountId)}
        >
          {submitting ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : null}
          {request.mode === 'create'
            ? t('projectAgents.aliases.createSubmit', 'Create alias')
            : t('projectAgents.aliases.bindSubmit', 'Link account')}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
