import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'

export type WorktreeStartupDraftPaste = { agent: TuiAgent; content: string }
export type WorktreeStartupFollowup = {
  agent: TuiAgent
  prompt: string
  beforePaste?: (ptyId: string) => Promise<string | undefined>
}
