import type { useTranslate } from '@/i18n/use-translate'
import { matchesSettingsSearch } from '../search/settings-search'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { ProjectAgentAliasesGroup } from '../project-agent-aliases/ProjectAgentAliasesGroup'
export function renderProjectAgentAliases(
  searchQuery: string,
  t: ReturnType<typeof useTranslate>,
  accountOwnerKey: string,
  accountOwner: RuntimeClientTarget
) {
  return matchesSettingsSearch(searchQuery, {
    title: t('projectAgents.aliases.title', 'Account aliases')
  }) ? (
    <ProjectAgentAliasesGroup key={`aliases:${accountOwnerKey}`} target={accountOwner} />
  ) : null
}
