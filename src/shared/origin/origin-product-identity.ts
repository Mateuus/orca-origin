// ORCA-ORIGIN: identidade do fork num ponto só, para conviver com o Orca oficial na mesma máquina.

/** Nome do produto no SO, no título da janela e no Sobre. */
export const ORIGIN_PRODUCT_NAME = 'Orca Origin'

/** AUMID do Windows; igual ao appId do instalador (config/origin/electron-builder.origin.cjs). */
export const ORIGIN_APP_USER_MODEL_ID = 'dev.mateuus.orca-origin'

/** Pasta de dados (`name` empacotado); o oficial usa `orca`. */
export const ORIGIN_USER_DATA_DIR_NAME = 'orca-origin'

/** Porta WebSocket padrão do runtime; o oficial usa 6768. */
export const ORIGIN_DEFAULT_WS_PORT = 6868

/** Só o updater do desktop usa este repo; orcad, Bun e regras continuam baixando do upstream. */
export const DESKTOP_UPDATE_REPO = 'Mateuus/orca-origin'

export const DESKTOP_UPDATE_REPO_URL = `https://github.com/${DESKTOP_UPDATE_REPO}`

/** Repo escapado para montar as regex de URL do GitHub (feed Atom, redirect de /releases/latest). */
export const DESKTOP_UPDATE_REPO_PATTERN = DESKTOP_UPDATE_REPO.replace(
  /[.*+?^${}()|[\]\\/]/g,
  '\\$&'
)

export const ORIGIN_ISSUES_URL = `${DESKTOP_UPDATE_REPO_URL}/issues`

/** O changelog do orca.dev descreve os releases oficiais, não os do fork. */
export const ORIGIN_SHOWS_UPSTREAM_CHANGELOG = false

/** O comando global `orca` (PATH/~/.local/bin) pertence ao Orca oficial. */
export const ORIGIN_CLI_REGISTRATION_DETAIL =
  "Orca Origin doesn't register the global orca command, so the official Orca keeps it. Terminals opened in Orca Origin already use its own CLI."

/** Feedback e relatórios de falha do fork não vão para a equipe do Orca oficial. */
export const ORIGIN_FEEDBACK_DISABLED_MESSAGE = `Orca Origin doesn't send feedback to the official Orca team. Report it at ${ORIGIN_ISSUES_URL}.`

/** Sufixo do *nome* exibido da versão (1.4.308-origin). A versão técnica continua a do upstream. */
export const ORIGIN_VERSION_LABEL_SUFFIX = '-origin'
