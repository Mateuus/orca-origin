# Orca Origin

Fork do [Orca](https://github.com/stablyai/orca) (licença MIT, © Lovecast Inc.) mantido em
[Mateuus/orca-origin](https://github.com/Mateuus/orca-origin).

O que muda em relação ao Orca oficial:

- **Agentes nativos**: perfis por projeto em `.orca/agents/*.md`, roteamento em
  `.orca/agent-routing.json` (provedor, modelo, esforço, conta, ambiente, Chat ou Terminal,
  fila de fallback), orquestrador padrão e guia de configuração. Substitui o plugin
  "Origin Agents".
- **Conta por sessão**: cada agente pode abrir, em Chat ou Terminal, numa conta específica
  sem mudar a conta selecionada globalmente nem as outras sessões.
- No orquestrador (o chat que você abre), o modelo e o esforço escolhidos no seletor do chat
  valem sobre o modelo configurado no agente.
- **Identidade própria**: instala e roda ao lado do Orca oficial (veja abaixo).

### Versão e nome da versão

- **Versão técnica** = sempre **igual à do Orca oficial** em que o fork se baseia (ex.: `1.4.308`).
  É a do `package.json`, a que vai no `latest.yml`/`stable.yml`, a que o updater compara e a que
  vai nos protocolos com o celular e os servidores. Não mude: o updater trata qualquer `-` como RC
  e, no semver, `1.4.308-origin` < `1.4.308`.
- **Nome da versão** = `<versão oficial>-origin` (ex.: `1.4.308-origin`). É o que aparece para quem
  usa o app (Configurações, Sobre, cartões e avisos de atualização, relatório de falha,
  `orca --version`), a tag do release (`v1.4.308-origin`), o título do release
  (`Orca Origin 1.4.308-origin`) e a branch de release (`release/v1.4.308-origin`).
- O sufixo mora num ponto só: `ORIGIN_VERSION_LABEL_SUFFIX` em
  `src/shared/origin/origin-product-identity.ts`; `formatOriginVersionLabel` e
  `formatOriginReleaseTag` (`src/shared/origin/origin-version-label.ts`) montam o nome e a tag. O
  updater remove o sufixo ao ler as tags do fork (`normalizeTagToVersion`).

## Convivência com o Orca oficial

Os dois apps podem ficar instalados e abertos ao mesmo tempo:

|                                             | Orca oficial                             | Orca Origin                                        |
| ------------------------------------------- | ---------------------------------------- | -------------------------------------------------- |
| appId / AUMID (Windows)                     | `com.stablyai.orca`                      | `dev.mateuus.orca-origin`                          |
| Nome no SO, janela, instalador              | Orca                                     | Orca Origin                                        |
| Pasta de dados (userData)                   | `%APPDATA%\orca`                         | `%APPDATA%\orca-origin`                            |
| Pasta de instalação (Windows)               | `%LOCALAPPDATA%\Programs\orca`           | `%LOCALAPPDATA%\Programs\orca-origin`              |
| Porta WebSocket padrão (celular/servidores) | 6768                                     | 6868                                               |
| Atualizações                                | `stablyai/orca`                          | `Mateuus/orca-origin`                              |
| Instalador Windows                          | `orca-windows-setup.exe`                 | `orca-origin-windows-setup.exe`                    |
| Linux                                       | `orca-linux.AppImage`, pacote `orca-ide` | `orca-origin-linux.AppImage`, pacote `orca-origin` |

O que isso significa na prática:

- **Pasta de dados separada**: o Orca Origin começa vazio na primeira execução. Projetos,
  workspaces e configurações do oficial não aparecem lá.
  - Para copiar a configuração durável (projetos, workspaces, settings, alvos SSH) do oficial,
    feche os dois apps e, num checkout do fork com dependências instaladas, rode uma vez:
    ```powershell
    corepack pnpm dev:seed-profile --from=$env:APPDATA\orca --to=$env:APPDATA\orca-origin
    ```
    O script só copia (não altera a pasta do oficial) e recusa um destino que já tenha dados
    (`--reset` força). Sessões de terminal, automações e telemetria não são copiadas.
- **Celular**: o pareamento é por app. Pareie o celular de novo com o Orca Origin (ele escuta na
  porta 6868). O protocolo é o mesmo do oficial, então o app do celular funciona com os dois.
- **Contas e integrações**: refaça o login das contas (Claude, Codex, GitHub, etc.) no Orca Origin.
  Os segredos são cifrados com a chave de cada app (safeStorage), então não passam de um para o
  outro.
- **Risco do `~/.orca`**: a pasta `~/.orca` (hooks de agentes, credenciais de integrações,
  ferramentas de bots) é a mesma para os dois apps; o Orca não tem variável de ambiente simples
  para separá-la. Cada app cifra as credenciais com a própria chave, então **não faça login na
  mesma integração nos dois apps** (um sobrescreve o arquivo do outro e o primeiro passa a não
  conseguir decifrá-lo). Os hooks de agentes em `~/.orca/agent-hooks` são compartilhados e
  compatíveis entre as mesmas versões.
- **Links `orca://`**: continuam com o Orca oficial. O Orca Origin só registra o esquema no
  Windows se nenhum app o tiver registrado, e no Linux não o declara.
- **Comando `orca` no terminal**: o comando global (`orca` no PATH / `orca-ide` no Linux) continua
  sendo do oficial. O Orca Origin não o registra (Configurações > Linha de comando mostra o
  motivo). Dentro dos terminais do Orca Origin, `orca` já aponta para o CLI do Orca Origin. Para
  registrar mesmo assim num caminho seu, defina `ORCA_CLI_INSTALL_PATH` (ex.: um
  `orca-origin.cmd` numa pasta do PATH).
- **Feedback e changelog**: o botão de feedback não envia nada para a equipe do Orca oficial; ele
  aponta para as [issues do fork](https://github.com/Mateuus/orca-origin/issues). O "what's new"
  do orca.dev não aparece. As flags de rollout/kill switch do orca.dev continuam valendo.
- **Desinstalar o Orca Origin** não mexe no oficial: o instalador do fork não mata processos
  `Orca.exe`/`orca-terminal-daemon.exe` por nome, não remove `~/.orca/agent-hooks` nem
  `%LOCALAPPDATA%\Orca`, e usa ProgIDs próprios (`OrcaOrigin.Markdown`). Feche o Orca Origin
  antes de desinstalar: um `orca-terminal-daemon.exe` dele que esteja rodando fora da pasta de
  instalação continua até você encerrá-lo (Gerenciador de Tarefas) ou fazer logoff.
- **Limites conhecidos**:
  - o lock de instalação `%LOCALAPPDATA%\Orca\install.lock` é o mesmo nos dois instaladores
    (inofensivo: só dura enquanto um instalador roda);
  - no Linux, o `.deb`/`.rpm` do fork não instala junto com o do oficial (os ícones usam o mesmo
    nome de executável `orca-ide`). Use o AppImage do Orca Origin.

## Onde fica o código do fork

- `origin/`: documentação e scripts do fork (este README, `scripts/sync-upstream.*`).
- `config/origin/`: empacotamento do fork (`electron-builder.origin.cjs`, NSIS e pós-instalação
  Linux) e a trava `verify-origin-identity.mjs`.
- `src/shared/origin/origin-product-identity.ts`: nome, AUMID, pasta de dados, porta e repo de
  atualização, num ponto só.
- `.github/workflows/origin-release.yml`: build e release manual.
- Mudanças em arquivos do Orca levam o marcador `ORCA-ORIGIN:` num comentário curto. Liste com
  `git grep -n "ORCA-ORIGIN"`.

## Sincronizar com o Orca oficial (fila de patches)

O Orca oficial **não** publica releases a partir da `main`: cada tag (`v1.4.308`, ...) vive numa
linha própria com reverts e cherry-picks, e a `main` recebe milhares de commits por semana. Por
isso o fork não faz merge da `main`. O modelo é:

- `origin-patches` = tag de release do oficial + commits do fork por cima;
- a cada release novo, os commits do fork são **reaplicados** sobre a tag nova:
  `git rebase --onto <tag nova> <tag atual> origin-patches`;
- `release/vX.Y.Z-origin` = foto da `origin-patches` usada para gerar o release `vX.Y.Z-origin`.

Na raiz do repositório, na branch `origin-patches`, com a árvore limpa:

```powershell
powershell -ExecutionPolicy Bypass -File origin/scripts/sync-upstream.ps1 -DryRun     # mostra o que entraria
powershell -ExecutionPolicy Bypass -File origin/scripts/sync-upstream.ps1             # última tag estável vX.Y.Z
powershell -ExecutionPolicy Bypass -File origin/scripts/sync-upstream.ps1 v1.4.310    # tag específica
```

```bash
origin/scripts/sync-upstream.sh [vX.Y.Z] [--dry-run] [--skip-checks]
```

O script:

1. confere a branch (`origin-patches`), a árvore limpa e liga `rerere.enabled`/`rerere.autoUpdate`
   (o Git lembra como você resolveu cada conflito e reaplica no próximo sync);
2. `git fetch upstream --tags --prune --force` e `git fetch origin --no-tags` (as tags locais
   espelham as do oficial);
3. escolhe o alvo (argumento ou a maior tag `vX.Y.Z`) e a base atual
   (`git describe --tags --match 'v[0-9]*' --exclude '*-origin' --abbrev=0 origin-patches`; as tags
   `-origin` do próprio fork ficam de fora); sai se já estiver nela;
4. cria `backup/origin-patches-<data>` e roda o rebase;
5. em conflito, lista os arquivos e sai com código 2. Resolva (o marcador `ORCA-ORIGIN` explica
   cada mudança do fork), `git add`, `git rebase --continue` e **rode o script de novo**: ele vê
   que a base já é a nova e segue para as checagens. Para desistir: `git rebase --abort`. Para
   voltar ao estado anterior: `git reset --hard backup/origin-patches-<data>`;
6. checa: `pnpm install --frozen-lockfile`, `pnpm -C mobile install --frozen-lockfile`,
   `verify-origin-identity`, `tc:node`/`tc:web`/`tc:cli`, oxlint nos arquivos do fork e os testes
   do updater (com `ORCA_BACKGROUND_LAUNCH=1`). Falhou: corrija com commits novos e rode de novo
   (código 3);
7. cria `release/vX.Y.Z-origin` e **só imprime** os comandos de push. Ele nunca faz push.

Depois, você mesmo:

```powershell
git push --force-with-lease origin origin-patches
git push origin release/vX.Y.Z-origin
```

## Instalação de dependências no Windows

```powershell
$env:VCToolsVersion = '14.44.35207'
$env:ELECTRON_CACHE = 'D:/caches/electron'
$env:ELECTRON_BUILDER_CACHE = 'D:/caches/electron-builder'
$env:COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
corepack pnpm install --store-dir D:/caches/pnpm-store --frozen-lockfile
corepack pnpm -C mobile install --frozen-lockfile
```

Se a compilação do `node-pty` falhar com `LNK1181 ... delayimp.lib`, a versão padrão do MSVC
instalada não tem as bibliotecas x64. Aponte para uma versão completa antes de instalar, como
acima (`$env:VCToolsVersion`; veja as versões em
`C:\Program Files\Microsoft Visual Studio\2022\*\VC\Tools\MSVC`). O script de sync usa
`ORCA_ORIGIN_PNPM_STORE` (padrão `D:/caches/pnpm-store`) como store do pnpm.

## Gerar o instalador localmente

Use sempre a config do fork (`config/origin/electron-builder.origin.cjs`). **Não** use
`pnpm build:win`: ele não roda `build:native` e usa a identidade do Orca oficial.

Windows (gera `dist\orca-origin-windows-setup.exe`, `.blockmap` e `latest.yml`):

```powershell
$env:ORCA_BACKGROUND_LAUNCH = '1'
corepack pnpm install --frozen-lockfile
corepack pnpm -C mobile install --frozen-lockfile
corepack pnpm build:release            # inclui build:native e build:mobile-web (bundle web do celular)
node config/origin/verify-origin-identity.mjs
corepack pnpm ensure:electron-runtime
corepack pnpm exec electron-builder --config config/origin/electron-builder.origin.cjs --win --publish never
```

Para só conferir o empacotamento sem gerar instalador, troque `--win` por `--win --dir`
(sai em `dist\win-unpacked`).

Linux (AppImage; `deb` também é aceito, com a ressalva acima):

```bash
pnpm exec electron-builder --config config/origin/electron-builder.origin.cjs --linux AppImage --publish never
```

O build não é assinado. No Windows, o SmartScreen avisa na primeira instalação ("Mais
informações" > "Executar assim mesmo"). O updater aceita builds sem assinatura porque a config do
fork não define `publisherName`.

## Publicar um release

O app atualiza a partir de `https://github.com/Mateuus/orca-origin/releases/latest/download`.
Cada release precisa ter: `orca-origin-windows-setup.exe`, `orca-origin-windows-setup.exe.blockmap`,
`latest.yml`, `stable.yml` (cópia do `latest.yml`: o app no Windows lê o `stable.yml`),
`orca-origin-linux.AppImage` e `latest-linux.yml`. O release tem que estar **publicado** (não
draft nem prerelease), com a tag `vX.Y.Z-origin` (versão do `package.json` + `-origin`) e o
título `Orca Origin X.Y.Z-origin`. O feed `releases/latest/download/stable.yml` não depende do nome
da tag: ele segue o release marcado como _latest_, e o app lê a versão técnica de dentro do yml.

Passos (confirme cada um antes):

1. Rode o sync (acima) e confira que ele terminou sem erros e criou `release/vX.Y.Z-origin`.
2. Publique as branches: `git push --force-with-lease origin origin-patches` e
   `git push origin release/vX.Y.Z-origin`.
3. Dispare o workflow manual na branch de release:
   ```powershell
   gh workflow run origin-release.yml --ref release/vX.Y.Z-origin -R Mateuus/orca-origin
   gh run watch -R Mateuus/orca-origin
   ```
   Ele gera Windows x64 e AppImage Linux x64 sem assinatura, cria o `stable.yml` e publica o
   release com o `GITHUB_TOKEN`, depois confere se todos os arquivos estão lá. Ele recusa
   refazer um release que já existe (apague-o à mão se precisar).
4. No Orca Origin instalado, Configurações > Sobre > procurar atualizações.

Sobre a tag: como a tag do fork é `vX.Y.Z-origin`, ela não colide com a tag `vX.Y.Z` do oficial
que um fork do GitHub costuma herdar. Se a `vX.Y.Z-origin` já existir em outro commit, o workflow
avisa e reaproveita a tag (o "Source code" anexado pelo GitHub será o dela).

Release manual (sem workflow), com os arquivos gerados localmente:

```powershell
Copy-Item dist\latest.yml dist\stable.yml
gh release create vX.Y.Z-origin dist\orca-origin-windows-setup.exe dist\orca-origin-windows-setup.exe.blockmap `
  dist\latest.yml dist\stable.yml -R Mateuus/orca-origin --title "Orca Origin X.Y.Z-origin" --notes "Baseado no Orca vX.Y.Z" --latest
```

## Desativar os workflows do Orca oficial no fork

O repositório herda dezenas de workflows do oficial. A maioria tem guarda
`if: github.repository == 'stablyai/orca'`, mas alguns rodariam em push/PR e gastariam minutos.
Desative todos menos o `origin-release.yml` (rode você; isso altera o repositório no GitHub):

```bash
gh workflow list -R Mateuus/orca-origin --all --json path,state \
  --jq '.[] | select(.state == "active") | .path | split("/") | last | select(. != "origin-release.yml")' |
  while read -r wf; do gh workflow disable "$wf" -R Mateuus/orca-origin; done
```

```powershell
gh workflow list -R Mateuus/orca-origin --all --json path,state |
  ConvertFrom-Json | Where-Object { $_.state -eq 'active' } |
  ForEach-Object { Split-Path $_.path -Leaf } | Where-Object { $_ -ne 'origin-release.yml' } |
  ForEach-Object { gh workflow disable $_ -R Mateuus/orca-origin }
```

Confira com `gh workflow list -R Mateuus/orca-origin --all`. Workflows novos que vierem num sync
chegam ativos: rode o comando de novo depois de publicar a `origin-patches`.
