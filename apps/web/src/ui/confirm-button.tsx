'use client'

import { Button } from './button'
import { useState } from 'react'

/** A destructive button that asks once more: the first tap shows `confirmLabel`, the second acts. */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
}: {
  label: string
  confirmLabel: string
  onConfirm: () => void
}) {
  const [asking, setAsking] = useState(false)
  return (
    <Button
      kind="delete"
      size="small"
      onClick={() => {
        if (asking) onConfirm()
        else setAsking(true)
      }}
      className="self-start"
    >
      {asking ? confirmLabel : label}
    </Button>
  )
}
