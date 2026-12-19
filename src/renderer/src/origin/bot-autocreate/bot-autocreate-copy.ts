// ORCA-ORIGIN: os textos das opções de bots criados sem o diálogo "Novo bot", usados na tela e na busca
// de Configurações.

import type { Translate } from '@/i18n/use-translate'

export function agentCreateCopy(t: Translate): { title: string; description: string } {
  return {
    title: t('settings.bots.agentCreate', 'Agents can create bots'),
    description: t(
      'settings.bots.agentCreateDescription',
      'Agents in any session can create a bot right away with orca bot create, using Orca’s defaults and no first turn. When off, they can only propose one with a card.'
    )
  }
}

export function personaDiscoveryCopy(t: Translate): { title: string; description: string } {
  return {
    title: t('settings.bots.personaDiscovery', 'Create bots from .orca/bot/*/PERSONA.md'),
    description: t(
      'settings.bots.personaDiscoveryDescription',
      'Each repository’s .orca/bot/<folder>/PERSONA.md becomes a bot linked to its project, with no first turn. Bots you delete don’t come back.'
    )
  }
}

/** As entradas de busca das duas opções, na página Bots. */
export function botAutocreateSearchEntries(t: Translate): { title: string; description: string }[] {
  return [agentCreateCopy(t), personaDiscoveryCopy(t)]
}
