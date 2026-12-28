'use client'

import type { PlanDay, PlanItem } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useLayoutEffect, useRef } from 'react'

import { Button } from '@/ui/button'
import { Pressable } from '@/ui/pressable'

import { ExerciseDetailView } from '../exercises/exercise-detail-view'
import { exerciseName, type LibraryEntry } from '../exercises/library'
import { ExercisePicker } from '../workout/exercise-picker'

function Mark({ added }: { added: boolean }) {
  return (
    <span
      className={`fade-colors flex size-40 items-center justify-center rounded-full ${added ? 'bg-accent-wash text-accent' : 'bg-sunk'}`}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className="size-20 fill-none stroke-current"
        strokeWidth={added ? 2.4 : 1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={added ? 'M6 12.5l4 4L18 8' : 'M6 12h12M12 6v12'} />
      </svg>
    </span>
  )
}

// Adding exercises to a plan day (M7-94). A row's plus adds the exercise with
// one tap and the list stays, so a whole day is built in one visit; the plus
// turns into a tick that takes it out again. A tap on the name shows the same
// detail as the library (muscle map, cues) with a button that adds it. The list
// stays mounted while the detail shows, so its search survives "back", and its
// scroll position is restored. An exercise created from the list is added at
// once: its detail would only repeat what was just entered.
export function PlanExercisePicker({
  day,
  items,
  before,
  picked,
  onPick,
  onBack,
  onAdd,
  onRemove,
  onDone,
}: {
  day: PlanDay
  items: readonly PlanItem[]
  // The day's items as the sheet opened: the list keeps the order it had then,
  // so no row moves under a tap.
  before: readonly PlanItem[]
  picked: LibraryEntry | null
  onPick: (exercise: LibraryEntry) => void
  onBack: () => void
  onAdd: (exercise: LibraryEntry) => void
  onRemove: (item: PlanItem) => void
  onDone: () => void
}) {
  const t = useTranslations('plans')
  const locale = useLocale()
  const root = useRef<HTMLDivElement>(null)
  const listScrollTop = useRef(0)
  // The scrolling element is the sheet's panel (src/ui/sheet.tsx).
  const panel = () => root.current?.closest('.sheet-panel') ?? null
  const taken = new Set(before.map(({ exerciseId }) => exerciseId))
  const known = new Set(before.map(({ id }) => id))
  const added = items.filter(({ id }) => !known.has(id))

  useLayoutEffect(() => {
    const element = panel()
    if (element && picked === null) element.scrollTop = listScrollTop.current
  }, [picked])

  return (
    <div ref={root} className="flex flex-col gap-16">
      <div hidden={picked !== null}>
        <ExercisePicker
          taken={taken}
          onPick={(exercise) => {
            listScrollTop.current = panel()?.scrollTop ?? 0
            onPick(exercise)
          }}
          onCreated={onAdd}
          side={(exercise) => {
            const item = added.find(({ exerciseId }) => exerciseId === exercise.id)
            const name = exerciseName(exercise, locale)
            return (
              <>
                {taken.has(exercise.id) && item === undefined && (
                  <span className="shrink-0 text-label text-ink-3">{t('inDay')}</span>
                )}
                <Pressable
                  aria-label={t(item === undefined ? 'addNamed' : 'takeOutNamed', { name })}
                  onClick={() => {
                    if (item === undefined) onAdd(exercise)
                    else onRemove(item)
                  }}
                  className="-mr-4 shrink-0 p-4 text-ink"
                >
                  <Mark added={item !== undefined} />
                </Pressable>
              </>
            )
          }}
        />
        <div className="sheet-footer">
          <Button kind="main" onClick={onDone} className="w-full">
            {t('addingDone', { count: added.length })}
          </Button>
        </div>
      </div>
      {picked && (
        <ExerciseDetailView exercise={picked} backLabel={t('backToPicker')} onBack={onBack}>
          <div className="sheet-footer">
            <Button
              kind="main"
              onClick={() => {
                onAdd(picked)
              }}
              className="w-full"
            >
              {t('addToDay', { day: day.name })}
            </Button>
          </div>
        </ExerciseDetailView>
      )}
    </div>
  )
}
