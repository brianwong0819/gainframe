const textField = "input:not([type='checkbox'], [type='radio']), textarea"

/**
 * Tells globals.css when to lay a screen out for the open keyboard, where the
 * tab bar is hidden and the dock stands lower. The focus alone is too early:
 * the press of a tap moves it, so the dock moved from under the finger, and
 * WebKit saw the press on a docked button and the release on the tab bar, so
 * no click. `data-typing` is "on" once the tap that enters a text field has
 * ended, and "leaving" from the field's blur until the tap that left it has
 * ended. iOS sends the press, the release and the click in one task once the
 * finger has lifted; a mouse sends them as they happen.
 */
export function holdTypingLayout(): void {
  const root = document.documentElement
  let pressed = false
  const settle = () => {
    setTimeout(() => {
      if (pressed) return
      if (document.activeElement?.matches(textField) === true) root.dataset.typing = 'on'
      else delete root.dataset.typing
    })
  }
  const lift = () => {
    pressed = false
    settle()
  }
  document.addEventListener(
    'pointerdown',
    () => {
      pressed = true
    },
    true,
  )
  document.addEventListener('pointerup', lift, true)
  document.addEventListener('pointercancel', lift, true)
  document.addEventListener('focusin', settle)
  document.addEventListener('focusout', () => {
    if (root.dataset.typing === 'on') root.dataset.typing = 'leaving'
    settle()
  })
  settle()
}
