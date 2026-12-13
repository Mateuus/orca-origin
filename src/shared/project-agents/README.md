# Agentes de projeto ("Project agents") — contrato para a UI

Recurso nativo do Orca Origin que substitui o plugin `origin-agents`. Não confundir com
**Settings > Agents** (`AgentsPane`), que configura os CLIs de agente do Orca; aqui são os
**agentes do projeto**: perfis `.md` versionados no repositório, cada um com provedor, modelo,
conta (por apelido) e fila de fallback.

Sem configuração nada muda no Orca: nenhum arquivo é criado ou lido além de `.orca/agents/`,
`.orca/agent-routing.json` e (só para mostrar o estado) `CLAUDE.md`/`AGENTS.md`/`GEMINI.md`.

## Onde fica cada dado

| Dado                         | Onde                                                                                                         | Escopo                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------ |
| Perfil do agente             | `.orca/agents/<id>.md` (frontmatter + instruções)                                                            | projeto (versionado)     |
| Roteamento                   | `.orca/agent-routing.json` (`schemaVersion: 1`)                                                              | projeto (versionado)     |
| Bloco gerenciado             | entre `<!-- origin-agents:begin -->` e `<!-- origin-agents:end -->` em `CLAUDE.md`, `AGENTS.md`, `GEMINI.md` | projeto                  |
| Apelidos de conta            | `<perfil do Orca>/project-agents.json` → `aliases`                                                           | host (todos os projetos) |
| Estado local do projeto      | mesmo arquivo → `projects[repoId]` (`defaultEnvironment`, `autoFallback`)                                    | host, por projeto        |
| Sessões lançadas e cooldowns | mesmo arquivo → `launches`, `cooldowns` (máx. 200 registros)                                                 | host                     |

Os nomes de arquivo e os marcadores são os mesmos do plugin: um projeto já configurado por ele
continua funcionando e o bloco é atualizado no lugar. O roteamento preserva chaves desconhecidas
na raiz, em cada agente e em `fallback` (ex.: `stickUntilDone` do plugin). Chaves desconhecidas
**dentro** de `primary`/alternativas não são preservadas.

`project-agents.json` guarda só nomes de apelido e `accountId` de contas que o Orca já gerencia
(`claudeManagedAccounts`/`codexManagedAccounts`). Nenhum token, caminho de credencial ou cookie.

## Transporte

Tudo é método do runtime (`projectAgents.*`), registrado como grupo lazy em
`src/main/runtime/rpc/methods/lazy-rpc-method-groups.ts`. Por isso não há `window.api.projectAgents`
no preload: o mesmo método atende projeto local (IPC `window.api.runtime.call`) e projeto num
servidor Orca remoto (`callRuntimeRpc` com alvo `environment`), sempre no host dono dos arquivos.

No renderer use o cliente tipado:

```ts
import { projectAgentsClient } from '@/runtime/project-agents/runtime-project-agents-client'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'

const target = ipcOrRuntimeTargetForHostId(repo.hostId) // null → host não roteável
const api = projectAgentsClient(target)
const snapshot = await api.snapshot(repo.id)
```

Para abrir um perfil no editor: `openProjectAgentProfile({ worktreeId, worktreePath, relativePath })`
em `src/renderer/src/lib/project-agents/open-project-agent-profile.ts` (aba fixa, modo edição).

### Disponibilidade

`snapshot.availability`:

- `ok` — arquivos lidos.
- `ssh-unsupported` — projeto aberto por SSH direto. Igual a outros recursos que leem arquivos do
  projeto no host (ex.: comando de issue), não é suportado; a UI deve explicar e não oferecer ações.
- `wsl-distro-stopped` — projeto no WSL com a distro parada. Leituras (snapshot) **não acordam** a
  distro; ações do usuário (salvar, criar, lançar...) acordam.

Erros de escrita: `project_agent_conflict` (`ProjectAgentConflictError`) quando o arquivo mudou desde
a leitura — nada foi escrito; recarregue e tente de novo. Demais erros chegam com mensagem em pt-BR.

## Métodos

Todos os métodos exigem permissão `workspace` e não são compartilhados com bots (`notShared`).
`repo` é o `repo.id` do Orca. Hashes são os devolvidos pela última leitura (`null` = arquivo não
existia).

### Projeto

| Método                            | Parâmetros                                                                                                                          | Retorno                                        |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `projectAgents.snapshot`          | `{ repo }`                                                                                                                          | `ProjectAgentsSnapshot`                        |
| `projectAgents.readProfile`       | `{ repo, agentId }`                                                                                                                 | `ProjectAgentProfileDocument`                  |
| `projectAgents.saveProfile`       | `{ repo, agentId, profile?: { name?, description?, body?, expectedHash }, routing?: { entry: ProjectAgentRouting, expectedHash } }` | `ProjectAgentWriteResult`                      |
| `projectAgents.createProfile`     | `{ repo, agentId, name?, description?, body?, routing?, expectedRoutingHash? }`                                                     | `ProjectAgentWriteResult`                      |
| `projectAgents.deleteProfile`     | `{ repo, agentId, profileHash, routingHash }`                                                                                       | `{ deletedProfile: string \| null }`           |
| `projectAgents.setOrchestrator`   | `{ repo, agentId \| null, expectedRoutingHash? }`                                                                                   | `{ routingHash }`                              |
| `projectAgents.setProjectState`   | `{ repo, defaultEnvironment?: env \| null, autoFallback?: boolean }`                                                                | `{ ok: true }`                                 |
| `projectAgents.instructionsPlan`  | `{ repo, createMissingFiles }`                                                                                                      | `{ changes: ProjectAgentInstructionChange[] }` |
| `projectAgents.instructionsApply` | `{ repo, createMissingFiles, expected: { path, hash }[] }`                                                                          | `{ written: string[] }`                        |

- **snapshot**: lista agentes (`ProjectAgentView`: perfil, roteamento salvo ou derivado, estado,
  `issues`/`warnings`, conta resolvida, superfícies possíveis, ordem de fallback), arquivos de
  instrução, contas gerenciadas de todos os ambientes, apelidos citados e o **guia de configuração**
  (`guide.steps`: `accounts`, `agents`, `orchestrator`, `aliases`, `instructions`).
- **saveProfile**: o perfil é editado sem round-trip de YAML — só as linhas de `name`/`description`
  mudam e o corpo é trocado; campos desconhecidos, listas, comentários, BOM e CRLF ficam byte a byte.
  `profile` e `routing` podem ir juntos ou separados, cada um com seu hash.
- **createProfile**: nunca sobrescreve (`.md` existente → conflito).
- **deleteProfile**: confere o hash do roteamento e do `.md`, exige que o caminho real (após links)
  esteja dentro do projeto, remove a entrada do roteamento e apaga só o `.md` (um link é apagado, o
  alvo nunca).
- **setOrchestrator**: um único orquestrador padrão; cria a entrada derivada se o agente ainda não
  tem roteamento salvo e marca o papel `orchestrator`. `null` remove.
- **instructionsPlan/Apply**: a prévia mostra o conteúdo completo de cada arquivo; aplicar recusa se
  algum hash mudou desde a prévia. Só o trecho entre os marcadores é reescrito (idempotente). Sem
  `createMissingFiles`, arquivos ausentes não são criados.

### Host (apelidos de conta)

| Método                      | Parâmetros                                                        | Retorno                       |
| --------------------------- | ----------------------------------------------------------------- | ----------------------------- |
| `projectAgents.aliases`     | —                                                                 | `ProjectAgentAliasesSnapshot` |
| `projectAgents.aliasCreate` | `{ name }`                                                        | `ProjectAgentAliasesSnapshot` |
| `projectAgents.aliasDelete` | `{ name }`                                                        | `ProjectAgentAliasesSnapshot` |
| `projectAgents.aliasBind`   | `{ name, provider: 'claude' \| 'codex', environment, accountId }` | `ProjectAgentAliasesSnapshot` |
| `projectAgents.aliasUnbind` | `{ name, provider, environment }`                                 | `ProjectAgentAliasesSnapshot` |

Um apelido (`trabalho`, `pessoal`...) aponta, **por provedor e por ambiente**, para uma conta
gerenciada: `trabalho` pode ser a conta X no Windows e a conta Y no WSL (Ubuntu). O projeto só
cita o apelido; a conta é resolvida no ambiente do projeto. `aliasBind` só aceita conta que o Orca já
gerencia naquele provedor e ambiente. Gemini não tem contas gerenciadas.

Ambientes: `windows`, `linux`, `macos`, `wsl:<distro>`. O ambiente do projeto é detectado pelo
caminho (`\\wsl.localhost\<distro>\...` num host Windows → `wsl:<distro>`) e pode ser fixado em
`setProjectState({ defaultEnvironment })`.

### Lançamento e sessões

| Método                         | Parâmetros                                                                  | Retorno                                   |
| ------------------------------ | --------------------------------------------------------------------------- | ----------------------------------------- |
| `projectAgents.launchPreview`  | `{ repo, agentId, surface?, task?, overrides? }`                            | `ProjectAgentLaunchPreview`               |
| `projectAgents.launch`         | `{ repo, agentId, worktree, surface?, task?, overrides?, promptDelivery? }` | `ProjectAgentLaunchResult`                |
| `projectAgents.sessions`       | `{ repo }`                                                                  | `{ sessions: ProjectAgentSessionView[] }` |
| `projectAgents.fallbackAction` | `{ recordId, action: 'retry' \| 'dismiss' }`                                | `{ ok: true }`                            |

- `worktree`: id do worktree (vira `id:<id>`) ou seletor `identity:...`.
- `surface`: `chat` (padrão) ou `terminal`. `overrides` sobrepõe campos do alvo principal (trocar o
  provedor zera modelo/esforço herdados).
- `promptDelivery`: `submit` (padrão) envia o brief do papel + tarefa; `draft` só preenche.
- O lançamento chama o `agent.launch` do próprio runtime (o mesmo da CLI), com
  `launchSource: 'project-agents'`. Problemas de resolução voltam em `{ ok: false, issues }`, sem
  lançar nada.
- **Orquestrador**: modelo e esforço do agente são só a semente do seletor do chat
  (`sessionOptions` → `structuredLaunchModelSeedOptions`); nada força `--model`. A regra está
  documentada em `src/main/project-agents/launch/agent-launch-request.ts`.

### Conta por sessão (`accountId`)

Ligada a `feat/account`. Toda a montagem dos parâmetros está num único adaptador,
`src/main/project-agents/launch/agent-launch-request.ts`: quando o resolvedor decide
`accountMode: 'per-launch'`, o `accountId` resolvido pelo apelido vai no próprio `agent.launch` (o
mesmo caminho da CLI e do renderer), que valida o pin antes de qualquer efeito. A seleção global
nunca é trocada e nunca serve de plano B.

O pin vale **por ambiente**, com a mesma regra do `agent.launch`
(`src/main/project-agents/launch/project-agent-account-pin.ts`):

| Ambiente do projeto                                                 | Pin | `accountPinRefusal` |
| ------------------------------------------------------------------- | --- | ------------------- |
| Windows/macOS/Linux local (nativo)                                  | sim | `null`              |
| `wsl:<distro>` num desktop Windows (conta da mesma distro)          | sim | `null`              |
| `wsl:<distro>` sem o serviço de contas WSL neste processo           | não | `wsl`               |
| host remoto (orcad no WSL), ambiente de outro host, serviço ausente | não | `unsupported-host`  |

No WSL o pin vale para **terminais**: o chat estruturado do desktop não roda numa distro (o Orca
recusa um chat pedido explicitamente e cai em terminal quando o chat é só o padrão). O Claude fixado
usa um ponteiro próprio da conta dentro da distro
(`~/.local/share/orca/claude-profiles/pinned-wsl-<build>/<accountId>`), e o Codex a home WSL da
própria conta; o ponteiro e a conta selecionados na distro não mudam. Um projeto movido para o host
WSL (orcad na distro) continua sem pin: aquele servidor não tem as contas do desktop.

SSH já não tem agentes de projeto (`availability: 'ssh-unsupported'`); fork e resume não fazem parte
do lançamento de um agente (só lançamentos novos levam pin).

- `snapshot.accountPerLaunch` diz se o host fixa a conta no ambiente do projeto e
  `snapshot.accountPinRefusal`, por que não.
- Com pin, um apelido lança com `accountMode: 'per-launch'` e a prévia mostra a conta fixada.
- Sem pin, um apelido que resolve para a conta **já selecionada** no ambiente lança pela seleção
  (`accountMode: 'global-selection'`, sem `accountId`); um apelido que resolve para **outra** conta é
  recusado com `account-per-launch-unavailable`, e a mensagem diz o motivo do ambiente.
- Se o host ainda assim recusar o pin (`agent_launch_account_invalid`), `projectAgents.launch`
  devolve `{ ok: false, issues }` com `account-per-launch-unavailable`, sem lançar nada.

### Fallback

Quando uma sessão **de terminal do Claude** lançada por aqui para de trabalhar, o host lê o fim do
transcript (via hooks do Orca) e classifica a falha. Só `usage-limit`, `model-limit` e `credits`
autorizam trocar; `auth`, `rate-limit`, `network` e `unavailable` nunca trocam de conta. A fila só
anda para frente, pula alternativas na mesma conta real (quando o limite é da conta), em cooldown,
sem vínculo, ou proibidas pela política (`allowAccountChange`/`allowModelChange`/`allowProviderChange`),
respeita `maxAttempts` e, com `whenLimited: 'wait'`, espera o reset da principal. A troca fecha o
terminal antigo e abre o próximo alvo com um brief de continuação. Desligado por agente
(`fallback.enabled`, padrão `false`) e por projeto (`autoFallback`).

Uma execução pausada (`paused`) ou em espera (`waiting`) aceita `fallbackAction`: `retry` relança
agora o alvo atual da fila (ex.: o usuário sabe que o limite já voltou) e `dismiss` encerra a fila.

Não coberto: sessões de **chat** e de Codex/Gemini não são observadas — aparecem em `sessions`
(status `running`), mas não trocam de conta sozinhas.

## Eventos

`projectAgents.subscribe` (`{ repo? }`, streaming) emite `ProjectAgentsEvent`:

- `{ type: 'ready', subscriptionId }` — assinatura ativa.
- `{ type: 'changed', scope, repoId, reason }` — `scope`: `project` (perfis, roteamento, estado,
  instruções), `aliases` (apelidos; `repoId: null`, vale para todos os projetos) ou `sessions`
  (lançamento, troca, espera, fim). O evento não carrega dados: recarregue com `snapshot`,
  `aliases` ou `sessions`.
- `{ type: 'end' }` — assinatura encerrada (o cliente também emite ao fechar a conexão remota).

Com `repo`, recebe só os eventos daquele projeto e os globais. Mudanças feitas fora do Orca (editar
o `.md` à mão, `git pull`) e mudanças nas contas gerenciadas **não** geram evento: recarregue o
snapshot ao focar a tela.

## Tipos

Todos em `project-agent-types.ts` (domínio) e `project-agent-api-types.ts` (respostas); schemas de
parâmetros em `project-agent-rpc-schemas.ts`. Códigos de problema (`ProjectAgentIssueCode`):
`incomplete`, `account-not-found`, `alias-unbound`, `unsupported`, `account-per-launch-unavailable`,
`profile-missing`, `profile-unreadable`, `routing-invalid`.
