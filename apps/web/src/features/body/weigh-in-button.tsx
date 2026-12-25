'use client'

import type { BodyMetric, LocalDate } from '@gainframe/shared'
import { useState } from 'react'

import { Button } from '@/ui/button'

import { WeighInSheet } from './weigh-in-sheet'

// The button that opens the weigh-in sheet, on Today's weight card and docked
// on the weight page. `rows` are the live weigh-ins, oldest first; the sheet
// is mounted afresh on each opening so it starts from the latest one.
export function WeighInButton({
  rows,
  today,
  kind,
  className = '',
  children,
}: {
  rows: readonly BodyMetric[]
  today: LocalDate
  kind: 'main' | 'second'
  className?: string
  children: string
}) {
  const [sheet, setSheet] = useState({ open: false, key: 0 })
  return (
    <>
      <Button
        kind={kind}
        onClick={() => {
          setSheet(({ key }) => ({ open: true, key: key + 1 }))
        }}
        className={className}
      >
        {children}
      </Button>
      <WeighInSheet
        key={sheet.key}
        open={sheet.open}
        onClose={() => {
          setSheet(({ key }) => ({ open: false, key }))
        }}
        today={today}
        rows={rows}
      />
    </>
  )
}
