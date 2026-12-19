import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import React, { useMemo, useState } from 'react'
import { useMobilePageEscape } from '@/components/mobile/use-mobile-page-escape'
import { ProjectAgentDeleteDialog } from './editor/ProjectAgentDeleteDialog'
import { ProjectAgentEditorSheet } from './editor/ProjectAgentEditorSheet'
import { ProjectAgentLaunchDialog } from './launch/ProjectAgentLaunchDialog'
import { useProjectAgentLaunchDialog } from './launch/use-project-agent-launch-dialog'
import { useProjectAgentsData } from './model/use-project-agents-data'
import { ProjectAgentsPageView, type ProjectAgentsPageSection } from './page/ProjectAgentsPageView'
import { useProjectAgentsPageController } from './page/use-project-agents-page-controller'
import { ProjectAgentInstructionsDialog } from './setup/ProjectAgentInstructionsDialog'

/** Página "Agentes de projeto" do rail: o projeto ativo por padrão, trocável no cabeçalho. */
export default function ProjectAgentsPage(): React.JSX.Element {
  const repos = useAppStoreKey('repos')
  const activeRepoId = useAppStoreKey('activeRepoId')
  const closePage = appStoreActions.closeProjectAgentsPage
  const [pickedRepoId, setPickedRepoId] = useState<string | null>(null)
  const [section, setSection] = useState<ProjectAgentsPageSection>('agents')
  // Igual a Plugins/Automações: Esc sai do campo em foco e, depois, fecha a página.
  useMobilePageEscape(closePage)
  const repoId =
    [pickedRepoId, activeRepoId].find((id) => id && repos.some((repo) => repo.id === id)) ??
    repos[0]?.id ??
    null
  const repo = repos.find((entry) => entry.id === repoId) ?? null
  const projects = useMemo(
    () => repos.map((entry) => ({ id: entry.id, label: entry.displayName })),
    [repos]
  )
  const data = useProjectAgentsData(repo)
  const launch = useProjectAgentLaunchDialog(repo, data)
  const controller = useProjectAgentsPageController({
    repo,
    data,
    onSelectProject: setPickedRepoId,
    onClose: closePage,
    onLaunch: launch.open
  })

  return (
    <>
      <ProjectAgentsPageView
        projects={projects}
        projectId={repoId}
        load={data.load}
        sessions={data.sessions}
        aliases={data.aliases}
        refreshing={data.refreshing}
        writing={controller.writing}
        pendingSessionId={controller.pendingSessionId}
        section={section}
        onSectionChange={setSection}
        handlers={controller.handlers}
      />
      {controller.editorProps ? <ProjectAgentEditorSheet {...controller.editorProps} /> : null}
      <ProjectAgentDeleteDialog {...controller.deleteProps} />
      {launch.dialogProps ? <ProjectAgentLaunchDialog {...launch.dialogProps} /> : null}
      {controller.instructionsProps ? (
        <ProjectAgentInstructionsDialog {...controller.instructionsProps} />
      ) : null}
    </>
  )
}
