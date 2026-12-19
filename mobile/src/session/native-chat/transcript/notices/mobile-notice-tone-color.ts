import type { NativeChatNoticeTone } from '../../../../../../src/shared/native-chat/transcript/notices/native-chat-notice'
import type { MobilePalette } from '../../../../theme/mobile-theme'

export function toneColor(colors: MobilePalette, tone: NativeChatNoticeTone): string {
  return { warning: colors.statusAmber, error: colors.statusRed, notice: colors.textMuted }[tone]
}

// Render system notices separately so they cannot read as the agent’s own prose.
