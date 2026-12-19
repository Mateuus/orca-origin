// Orca Origin: textos e flags da criação direta por agente (`orca bot create` sem --offer)
// e da descoberta `orca bot discover`. O spec do upstream (src/cli/specs/bot.ts) só espalha
// estas constantes, para o diff lá ficar mínimo.
import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const BOT_CREATE_USAGE =
  'orca bot create --name <name> --purpose <one sentence> [--agent <agent>] [--model <id>] [--effort <level>] [--project <id|name>] [--persona <PERSONA.md>] [--json]\n       orca bot create --persona <path/.orca/bot/<folder>/PERSONA.md> [--name <name>] [--project <id|name>] [--json]\n       orca bot create --offer --name <name> --purpose <one sentence> [--on <saved Orca server>] [--template <id>] [--agent <agent>] [--model <id>] [--effort <level>] [--watches <text>] [--does <text>] [--reports <text>] [--worktree <selector>]... [--json]'

export const BOT_AGENT_CREATE_FLAGS = ['project', 'persona'] as const

export const BOT_AGENT_CREATE_NOTES = [
  'Sem --offer (Orca Origin): cria o bot na hora, de qualquer sessão de agente, terminal ou chat. O host recusa quando o dono desliga "Agentes podem criar bots" em Configurações › Bots; aí use --offer. O bot nasce com os padrões do Orca (sem permissão a mais, sem automações) e não roda nenhum turno: começa quando o dono falar com ele. O dono vê um aviso no app.',
  '--project <id|nome> vincula o bot a um Projeto Orca deste host. --persona <caminho> cria a partir de um PERSONA.md: nome do `bot-name:` do frontmatter ou `<prefixo do projeto>-<pasta>`, agente/modelo/esforço dos campos `agent`, `model` e `effort`, e um SOUL.md curto que aponta para a persona. --name, --purpose, --agent, --model e --effort valem sobre a persona.'
]

export const BOT_DISCOVER_SPEC: CommandSpec = {
  path: ['bot', 'discover'],
  summary:
    'Scan this host’s repositories now for .orca/bot/<folder>/PERSONA.md and create or link their bots',
  usage: 'orca bot discover [--json]',
  allowedFlags: [...GLOBAL_FLAGS],
  notes: [
    'Orca Origin. Cada `<raiz do repositório>/.orca/bot/<pasta>/PERSONA.md` vira um bot vinculado ao Projeto Orca do repositório, sem turno inicial. Um bot cujo SOUL.md já cita o caminho da persona é ligado, não duplicado; um bot que o dono apagou não volta. Lê só os nomes das pastas e o PERSONA.md.',
    'Roda sozinho na partida, quando a lista de repositórios ou projetos muda e a cada 10 minutos. Recusa quando o dono desliga "Criar bots a partir de .orca/bot/*/PERSONA.md" em Configurações › Bots.'
  ]
}
