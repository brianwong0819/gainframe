import type { ComponentProps } from 'react'

import { Pressable, PressableLink } from './pressable'

type ButtonKind = 'main' | 'second' | 'quiet' | 'delete'
type ButtonSize = 'large' | 'small'

const kindClass: Record<ButtonKind, string> = {
  main: 'bg-accent text-accent-ink',
  second: 'bg-sunk text-ink',
  quiet: 'bg-surface text-ink',
  delete: 'bg-sunk text-ink-2',
}

const disabledClass: Record<ButtonKind, string> = {
  main: 'disabled:bg-sunk disabled:text-ink-3',
  second: 'disabled:text-ink-3',
  quiet: 'disabled:text-ink-3',
  delete: 'disabled:text-ink-3',
}

// Both at least --tap high. One line of a small button is lower than that, so
// its text is centred in the height.
const sizeClass: Record<ButtonSize, string> = {
  large: 'py-12 text-center text-body',
  small: 'inline-flex min-h-tap items-center justify-center py-8 text-center text-label',
}

interface ButtonLook {
  kind: ButtonKind
  size?: ButtonSize | undefined
  /** Where the button stands (`flex-1`, `self-start`), never how it looks. */
  className?: string | undefined
}

/**
 * The look alone, for what is no button of its own: the words of a row that is
 * a link as a whole, or the label of a file input.
 */
export function buttonClass({ kind, size = 'large', className = '' }: ButtonLook): string {
  return `fade-colors rounded-full px-16 font-semibold ${sizeClass[size]} ${kindClass[kind]} ${className}`
}

type ButtonProps = Omit<ComponentProps<typeof Pressable>, 'className'> &
  ButtonLook & {
    /** Its own tap is being carried out: it takes no second one, and keeps its look. */
    busy?: boolean
  }

/** The one button with words on it; which kind goes where: "Buttons" in docs/design-system.md. */
export function Button({
  kind,
  size,
  className = '',
  busy = false,
  disabled = false,
  ...props
}: ButtonProps) {
  const look = busy ? className : `${disabledClass[kind]} ${className}`
  return (
    <Pressable
      {...props}
      disabled={disabled || busy}
      className={buttonClass({ kind, size, className: look })}
    />
  )
}

/** A link that looks and presses like <Button>, for one that opens a page. */
export function ButtonLink({
  kind,
  size,
  className,
  ...props
}: Omit<ComponentProps<typeof PressableLink>, 'className'> & ButtonLook) {
  return <PressableLink {...props} className={buttonClass({ kind, size, className })} />
}
