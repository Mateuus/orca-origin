import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import { writeSecureFile } from '../../../shared/secure-storage/secure-file'
import { getMuseConfigPath } from '../../muse/hook-settings'

// Perfil de conta Muse do Orca Origin (provedor 'muse' do cofre de contas gerenciadas).
// O Muse não tem variável própria para a pasta de login: ele lê `$XDG_CONFIG_HOME/muse/auth.json`.
// Cada perfil é, então, um XDG_CONFIG_HOME só dele. As sessões (`XDG_DATA_HOME`) continuam
// compartilhadas, para o AI Vault, o status por hooks e o `muse resume` seguirem iguais.

const MAX_AUTH_BYTES = 256 * 1024

const museAuthSchema = lazyZodSchema(() =>
  z.looseObject({
    providers: z.looseObject({
      meta: z.looseObject({
        access_token: z.string().optional(),
        api_key: z.string().optional(),
        user_email: z.string().optional()
      })
    })
  })
)

function museAuthPath(configHome: string): string {
  return join(configHome, 'muse', 'auth.json')
}

async function readRegularFile(path: string, maxBytes: number): Promise<string> {
  const stat = await lstat(path)
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > maxBytes) {
    throw new Error('Muse credential capture requires a regular file.')
  }
  return readFile(path, 'utf8')
}

/** Copia o login que `muse login` gravou na pasta temporária para o perfil. Devolve o que o
 *  cartão da conta mostra como detalhe: o e-mail da conta Meta, quando o Muse o informa. */
export async function captureMuseCredentials(
  sourceConfigHome: string,
  destinationConfigHome: string
): Promise<string[]> {
  const content = await readRegularFile(museAuthPath(sourceConfigHome), MAX_AUTH_BYTES)
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new Error('Unsupported Muse credential format.')
  }
  const auth = museAuthSchema.safeParse(parsed)
  const meta = auth.success ? auth.data.providers.meta : null
  if (!meta || !(meta.access_token?.trim() || meta.api_key?.trim())) {
    throw new Error('Muse login did not save a Meta account credential.')
  }
  if (!writeSecureFile(museAuthPath(destinationConfigHome), content, { durable: true })) {
    throw new Error('Could not restrict Muse credential file permissions.')
  }
  const email = meta.user_email?.trim()
  return [email && email.length <= 254 ? email : 'meta']
}

/** O cofre dá a cada perfil uma pasta `data/`; no Muse ela é o XDG_CONFIG_HOME do perfil
 *  (onde fica `muse/auth.json`). XDG_DATA_HOME e XDG_STATE_HOME não mudam. */
export function museProfileEnvironment(
  vaultEnvironment: Readonly<Record<string, string>>
): Record<string, string> {
  const configHome = vaultEnvironment.XDG_DATA_HOME
  return configHome ? { XDG_CONFIG_HOME: configHome } : {}
}

/** O `settings.json` do perfil é um espelho do principal: preferências e hooks do Orca
 *  (managed_hooks_path) valem igual em todas as contas. Assíncrono e tolerante a falhas: roda
 *  enquanto o shell do terminal sobe, e uma falha não impede o lançamento. */
export async function mirrorMuseSettingsIntoProfile(profileConfigHome: string): Promise<void> {
  const source = getMuseConfigPath()
  const target = join(profileConfigHome, 'muse', 'settings.json')
  if (source === target) {
    return
  }
  try {
    const content = await readRegularFile(source, 1024 * 1024).catch(() => null)
    if (content === null) {
      return
    }
    const current = await readFile(target, 'utf8').catch(() => null)
    if (current === content) {
      return
    }
    await mkdir(dirname(target), { recursive: true, mode: 0o700 })
    await writeFile(target, content, { mode: 0o600 })
  } catch {
    console.warn('[muse-accounts] Could not mirror Muse settings into the account profile.')
  }
}
