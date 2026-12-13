import React from 'react'
import { useAppStore } from '@/store/index'
import { ProjectAgentLaunchDialog } from '../launch/ProjectAgentLaunchDialog'
import { useProjectAgentLaunchDialog } from '../launch/use-project-agent-launch-dialog'
import { useProjectAgentsData } from '../model/use-project-agents-data'
import { ProjectAgentsSidebarView } from './ProjectAgentsSidebarView'

/** Aba "Agentes de projeto" da barra lateral direita: sempre o projeto do workspace ativo. */
export default function ProjectAgentsSidebarPanel(): React.JSX.Element {
  const repo = useAppStore((s) => s.repos.find((entry) => entry.id === s.activeRepoId) ?? null)
  const openPage = useAppStore((s) => s.openProjectAgentsPage)
  const data = useProjectAgentsData(repo)
  const launch = useProjectAgentLaunchDialog(repo, data)
  return (
    <>
      <ProjectAgentsSidebarView
        projectLabel={repo?.displayName ?? null}
        load={data.load}
        onLaunch={launch.open}
        onRetry={() => data.reload('user')}
        onOpenPage={openPage}
      />
      {launch.dialogProps ? <ProjectAgentLaunchDialog {...launch.dialogProps} /> : null}
    </>
  )
}
