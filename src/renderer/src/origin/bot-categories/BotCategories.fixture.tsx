// ORCA-ORIGIN: a seção Bots com categorias, para os shots: expandida (uma ligada a projeto), recolhida
// com bots em execução, sem categorias (igual à de hoje), o menu de uma categoria aberto e o filtro
// "Mostrar só os bots do projeto aberto" ligado. O vínculo é com o `Project` (o da seção Projetos);
// o Notes bot tem "Projeto vinculado" próprio, fora da categoria do projeto.
import { acceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { stubBots } from '../../component-fixtures/fixture-bots'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'
import type { Bot } from '../../../../shared/bot-types'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { Project } from '../../../../shared/project/project-types'
import { mascotAvatar, type BotMascotId } from '../../../../shared/bot-avatar'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { chatPaneKey } from '../../../../shared/agent-session/view/structured-agent-session-projection'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import { SidebarBotsSection } from '@/components/bots/SidebarBotsSection'
import { setRendererUiLanguage } from '@/i18n/i18n'
import type { BotCategoriesState } from '../../../../shared/origin/bot-categories/bot-categories'
import {
  closeBotCategoryNameDialog,
  openBotCategoryNameDialog
} from './bot-category-name-dialog-state'

function bot(id: string, name: string, mascot: BotMascotId, sidebarOrder: number): Bot {
  return {
    id,
    name,
    hostId: 'local',
    folder: id,
    folderWorkspaceId: `fw-${id}`,
    agent: 'claude',
    avatar: mascotAvatar(mascot),
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    linear: null,
    github: null,
    chatSessionId: `chat-${id}`,
    sidebarOrder,
    createdAt: 1,
    updatedAt: 1
  }
}

const BOTS = [
  bot('release', 'Release manager', 'H1', 0),
  bot('triage', 'Triage bot', 'K2', 1),
  bot('docs', 'Docs bot', 'B1', 2),
  bot('support', 'Suporte', 'F1', 3),
  bot('disk', 'Disk Space', 'D1', 4),
  { ...bot('notes', 'Notes bot', 'J1', 5), projectId: 'project-orca-origin' }
]

const REPO: Repo = {
  id: 'orca-origin',
  path: '/src/orca-origin',
  displayName: 'orca-origin',
  badgeColor: '',
  addedAt: 1,
  executionHostId: 'local'
}

const PROJECT: Project = {
  id: 'project-orca-origin',
  displayName: 'orca-origin',
  badgeColor: '',
  sourceRepoIds: [REPO.id],
  createdAt: 1,
  updatedAt: 1
}

function categories(collapsed: boolean): BotCategoriesState {
  return {
    categories: [
      {
        id: 'project',
        name: 'Projeto',
        projectId: PROJECT.id,
        ...(collapsed ? { collapsed } : {})
      },
      { id: 'support', name: 'Atendimento' }
    ],
    assignments: {
      'local/release': 'project',
      'local/triage': 'project',
      'local/docs': 'project',
      'local/support': 'support'
    }
  }
}

function chat(owner: Bot, state: AgentStatusEntry['state']): AgentStatusEntry {
  return {
    paneKey: chatPaneKey(`chat-${owner.id}`),
    worktreeId: folderWorkspaceKey(owner.folderWorkspaceId),
    agentType: 'claude',
    prompt: '',
    state,
    updatedAt: Date.now(),
    stateStartedAt: Date.now(),
    stateHistory: []
  }
}

/** `menu`: qual menu abrir pelo rótulo do gatilho. `scoped`: o filtro por projeto ligado, com o
 *  projeto da categoria aberto. */
function section(
  botCategories: BotCategoriesState | undefined,
  {
    menu,
    scoped = false,
    dialog = false
  }: { menu?: string; scoped?: boolean; dialog?: boolean } = {}
) {
  const openMenu = menu !== undefined || dialog
  return defineFixture({
    width: 300,
    store: {
      repos: [REPO],
      projects: [PROJECT],
      ...(botCategories ? { botCategories } : {}),
      ...(scoped ? { botsProjectScoped: true, activeRepoId: REPO.id } : {}),
      folderWorkspaces: BOTS.map((owner) =>
        makeFolderWorkspace({
          id: owner.folderWorkspaceId,
          projectGroupId: 'bots',
          name: owner.name,
          folderPath: `/home/me/.orca/bots/${owner.folder}`
        })
      ),
      agentStatusByPaneKey: acceptedAgentStatuses(
        [chat(BOTS[0]!, 'working'), chat(BOTS[2]!, 'working'), chat(BOTS[3]!, 'waiting')].map(
          (entry) => [entry.paneKey, entry]
        )
      )
    },
    setup: () => stubBots(BOTS),
    interact: async (frame) => {
      await setRendererUiLanguage('pt')
      // O pedido do diálogo vive fora do store: sem isto, o caso anterior o deixava aberto aqui.
      if (dialog) {
        openBotCategoryNameDialog({ mode: 'rename', categoryId: 'support', name: 'Atendimento' })
      } else {
        closeBotCategoryNameDialog()
      }
      if (menu !== undefined) {
        await new Promise((resolve) => setTimeout(resolve, 300))
        const trigger = frame.querySelector<HTMLElement>(`[aria-label^="${menu}"]`)
        trigger?.dispatchEvent(
          new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' })
        )
      }
    },
    render: () => (
      <ConfirmationDialogProvider>
        <div
          className="flex flex-col bg-worktree-sidebar pb-2 text-worktree-sidebar-foreground"
          style={{ minHeight: openMenu ? 520 : undefined }}
        >
          <SidebarBotsSection onOpenBot={() => {}} />
        </div>
      </ConfirmationDialogProvider>
    )
  })
}

/** Duas categorias abertas (uma ligada a projeto) e os demais bots em "Sem categoria". */
export const expanded = section(categories(false))
/** A categoria do projeto recolhida: contagem e quantos bots dela estão em execução. */
export const collapsedRunning = section(categories(true))
/** Sem nenhuma categoria a seção fica igual à de hoje. */
export const noCategories = section(undefined)
/** O menu de uma categoria: renomear, vincular a projeto, desvincular, excluir. */
export const categoryMenu = section(categories(false), { menu: 'Ações da categoria' })
/** Filtro por projeto ligado: a categoria do projeto aberto, o bot vinculado a ele por conta própria
 *  e, no fim, quantos ficaram ocultos. */
export const projectScoped = section(categories(false), { scoped: true })
/** O menu de opções com o filtro por projeto ligado. */
export const projectScopeOption = section(categories(false), {
  scoped: true,
  menu: 'Opções do bot'
})
/** O diálogo de renomear uma categoria, no molde unificado dos diálogos de formulário. */
export const nameDialog = section(categories(false), { dialog: true })
