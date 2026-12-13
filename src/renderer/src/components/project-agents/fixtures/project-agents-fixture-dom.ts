// Ajudantes de interação das fixtures: agem como o usuário, sem tocar no estado do componente.

export const settleFixture = (ms = 200): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms))

/** Digita como o usuário: o setter nativo mais `input`, que é o que o React escuta. */
export function typeIntoFixtureInput(input: HTMLInputElement | null, value: string): void {
  if (!input) {
    return
  }
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

export function fixtureButtonByText(
  frame: HTMLElement,
  text: RegExp
): HTMLButtonElement | undefined {
  return [...frame.querySelectorAll('button')].find((button) => text.test(button.textContent ?? ''))
}
