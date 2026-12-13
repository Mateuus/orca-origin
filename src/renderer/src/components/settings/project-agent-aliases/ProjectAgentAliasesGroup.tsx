import React, { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel } from '@/components/ui/dialog-parts'
import { useTranslate } from '@/i18n/use-translate'
import { errorMessage } from '../../../../../shared/errors/error-message'
import type { ProjectAgentAlias } from '../../../../../shared/project-agents/project-agent-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  ProjectAgentAliasDialog,
  type ProjectAgentAliasDialogRequest
} from './ProjectAgentAliasDialog'
import { ProjectAgentAliasesView } from './ProjectAgentAliasesView'
import { useProjectAgentAliases } from './use-project-agent-aliases'
import { runThenSettle } from '@/lib/project-agents/run-then-settle'

/** Apelidos de conta dos agentes de projeto, no host cujas contas o painel está mostrando. */
export function ProjectAgentAliasesGroup({
  target
}: {
  target: RuntimeClientTarget
}): React.JSX.Element {
  const t = useTranslate()
  const aliases = useProjectAgentAliases(target)
  const [dialog, setDialog] = useState<ProjectAgentAliasDialogRequest | null>(null)
  const [deleting, setDeleting] = useState<ProjectAgentAlias | null>(null)
  const [busyAlias, setBusyAlias] = useState<string | null>(null)
  const snapshot = aliases.load.status === 'ready' ? aliases.load.snapshot : null

  const runFor = async (
    name: string,
    operation: Parameters<typeof aliases.run>[0],
    failedLabel: string
  ): Promise<boolean> => {
    setBusyAlias(name)
    return runThenSettle(
      async () => {
        try {
          await aliases.run(operation)
          return true
        } catch (error) {
          toast.error(failedLabel, { description: errorMessage(error) })
          return false
        }
      },
      () => {
        setBusyAlias(null)
      }
    )
  }

  return (
    <>
      <ProjectAgentAliasesView
        load={aliases.load}
        busyAlias={busyAlias}
        actions={{
          onCreate: () => setDialog({ mode: 'create' }),
          onBind: (alias) => setDialog({ mode: 'bind', alias: alias.name }),
          onUnbind: (alias, binding) =>
            void runFor(
              alias.name,
              (client) =>
                client.aliasUnbind({
                  name: alias.name,
                  provider: binding.provider,
                  environment: binding.environment
                }),
              t('projectAgents.aliases.unbindFailed', 'Could not unlink the account')
            ),
          onDelete: setDeleting,
          onRetry: aliases.reload
        }}
      />
      <ProjectAgentAliasDialog
        request={dialog}
        snapshot={snapshot}
        onClose={() => setDialog(null)}
        onSubmit={async ({ name, binding }) => {
          // Erros sobem para o diálogo, que os mostra sem fechar.
          if (dialog?.mode === 'create') {
            await aliases.run((client) => client.aliasCreate(name))
          }
          if (binding) {
            await aliases.run((client) => client.aliasBind({ name, ...binding }))
          }
          setDialog(null)
        }}
      />
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => !open && busyAlias === null && setDeleting(null)}
      >
        {deleting ? (
          <DialogContent size="confirm" busy={busyAlias !== null} initialFocus="cancel">
            <DialogHeader>
              <DialogTitle>
                {t('projectAgents.aliases.deleteTitle', 'Delete alias {{name}}?', {
                  name: deleting.name
                })}
              </DialogTitle>
              <DialogDescription>
                {t(
                  'projectAgents.aliases.deleteCopy',
                  'Agents that ask for {{name}} stop resolving an account until you pick another one. No account is signed out.',
                  { name: deleting.name }
                )}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogCancel />
              <Button
                size="sm"
                variant="destructive"
                disabled={busyAlias !== null}
                onClick={() =>
                  void runFor(
                    deleting.name,
                    (client) => client.aliasDelete(deleting.name),
                    t('projectAgents.aliases.deleteFailed', 'Could not delete the alias')
                  ).then((done) => done && setDeleting(null))
                }
              >
                {busyAlias !== null ? (
                  <Loader2 className="animate-spin motion-reduce:animate-none" />
                ) : null}
                {t('projectAgents.aliases.deleteShort', 'Delete alias')}
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  )
}
