import type { ComponentProps } from 'react'
import { ManagedDataAccountsSection } from '@/components/settings/accounts/providers/ManagedDataAccountsSection'

type SectionProps = Omit<ComponentProps<typeof ManagedDataAccountsSection>, 'provider'>

/** Orca Origin: a seção Devin do upstream seguida da seção Muse (login Meta em perfil próprio).
 *  Fica num componente só para o AccountsPane do upstream mudar uma linha. */
export function DevinAndMuseAccountsSections(props: SectionProps): React.JSX.Element {
  return (
    <>
      <ManagedDataAccountsSection provider="devin" {...props} />
      <ManagedDataAccountsSection provider="muse" {...props} />
    </>
  )
}
