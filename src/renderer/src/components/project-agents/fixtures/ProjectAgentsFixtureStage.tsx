import React, { useState } from 'react'
import { PortalContainerContext } from '@/components/ui/portal-container-context'
import { cn } from '@/lib/class-names'

/**
 * Palco das fixtures com diálogo ou gaveta: uma caixa transformada faz o papel da janela, e os
 * portais renderizam dentro dela (mesmo molde do AutomationEditorDialog.fixture).
 */
export function ProjectAgentsFixtureStage({
  height,
  className,
  children
}: {
  height: number
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  const [box, setBox] = useState<HTMLElement | null>(null)
  return (
    <div
      ref={setBox}
      className={cn('relative w-full translate-x-0 overflow-hidden bg-background', className)}
      style={{ height }}
    >
      {box ? (
        <PortalContainerContext.Provider value={box}>{children}</PortalContainerContext.Provider>
      ) : null}
    </div>
  )
}
