'use client'

import { leadingWarmUps, supersetLabels, supersetValue } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

import { workoutSession } from '@/db/client'
import { useLiveSource } from '@/db/use-live-query'
import type { ActiveWorkoutState } from '@/db/workout-session-active'
import { Button } from '@/ui/button'
import { SupersetBlock } from '@/ui/superset-block'
import { Toast } from '@/ui/toast'

import { findLibraryEntry, formatRest } from '../exercises/library'
import { estimateRemainingS, itemRestS } from '../plans/estimate'
import { DonePanel } from './done-panel'
import { asksWeight, findExercise } from './exercise-info'
import { summaryPath, useLeaveWorkout } from './finish-confirm'
import { ExerciseRow } from './exercise-row'
import { useExerciseSwap } from './exercise-swap'
import { OpenInPlace } from './open-in-place'
import { watchRestCue } from './rest-cue'
import { type NextSet, RestCountdown, useRest } from './rest-timer'
import { SessionHeader } from './session-header'
import { useSetCompletion } from './set-completion'
import { useSetInView } from './set-in-view'
import { useBarSettings } from './plate-row'
import { SetPanel } from './set-panel'
import { useSetSelection } from './set-selection'
import { SetTable } from './set-table'
import { setName, setTextFor } from './set-text'
import { useRestAlarm } from './use-rest-alarm'
import { useWorkoutExercises } from './workout-exercises'
import { repRangeOf, type SheetContent, WorkoutSheet } from './workout-sheet'

export function ActiveWorkout({ state }: { state: ActiveWorkoutState }) {
  const t = useTranslations('workout')
  const exercises = useWorkoutExercises()
  const { custom, nameOf, unitOf } = exercises
  const selection = useSetSelection(state)
  const { selected, blocks, openBlock, openId, choose, chooseStored } = selection
  const [sheet, setSheet] = useState<SheetContent | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const { swapTo, undoSwap, dismissSwap, swapToast } = useExerciseSwap(state, selection, nameOf)
  const { workout } = state
  const rest = useRest(workout)
  const leaveWorkout = useLeaveWorkout(workout)
  useEffect(watchRestCue, [])
  const labels = supersetLabels(state.slots.map(({ slot }) => slot))
  useSetInView(selected?.set.id ?? null, openId)
  const total = state.slots.reduce((count, { sets }) => count + sets.length, 0)
  // The set the panel shows, which the rest sheet and the lock-screen alert name.
  const nextSet: NextSet | null = selected
    ? {
        set: selected.set,
        name: nameOf(selected.exerciseId),
        place: `${setName(selected, t)}/${String(selected.of)}`,
        text: setTextFor(
          findExercise(selected.exerciseId, custom),
          unitOf(selected.exerciseId),
          t,
        ).full(selected.set),
      }
    : null
  useRestAlarm(workout.restEndsAt, nextSet)

  function open(content: SheetContent) {
    setSheet(content)
    setSheetOpen(true)
  }
  const close = () => {
    setSheetOpen(false)
  }

  const { doneSets, volumeKg, recordIds, toggleDone, tapCheck } = useSetCompletion(
    state,
    custom,
    selection,
    open,
  )
  const done = doneSets.length
  const barSettings = useBarSettings()
  const remainingS = estimateRemainingS(state.slots, custom)
  // The rest sheet closes by itself when the rest ends; closed while the rest
  // runs, it leaves the countdown in the docked panel.
  const shown = sheetOpen && !(sheet?.kind === 'rest' && rest === null)
  const countdown = (
    <RestCountdown
      workout={workout}
      rest={rest}
      onOpen={() => {
        open({ kind: 'rest' })
      }}
    />
  )

  // One exercise: its card when it is open, else its row.
  function slotCard(slotId: string, isOpen: boolean) {
    const slotState = state.slots.find(({ slot }) => slot.id === slotId)
    if (slotState === undefined) return null
    if (!isOpen) {
      return (
        <ExerciseRow
          key={slotId}
          sets={slotState.sets}
          previous={slotState.previous}
          exercise={findExercise(slotState.slot.exerciseId, custom)}
          unit={unitOf(slotState.slot.exerciseId)}
          supersetLabel={labels.get(slotId) ?? null}
          current={selected?.slotId === slotId}
          record={slotState.sets.findLast(({ id }) => recordIds.has(id))}
          onOpen={() => {
            selection.openExercise(slotId)
          }}
        />
      )
    }
    return (
      <SetTable
        key={slotId}
        state={slotState}
        exercise={findExercise(slotState.slot.exerciseId, custom)}
        unit={unitOf(slotState.slot.exerciseId)}
        selectedId={selected?.set.id ?? null}
        onSelect={(set, n) => {
          if (set.completedAt === null) choose({ slotId, setId: set.id })
          else open({ kind: 'set', setId: set.id, n })
        }}
        onActions={() => {
          void workoutSession.swapOptions(slotId).then((swaps) => {
            open({ kind: 'actions', slotId, swaps })
          })
        }}
        onInfo={
          findLibraryEntry(slotState.slot.exerciseId, custom)
            ? () => {
                open({ kind: 'exercise', exerciseId: slotState.slot.exerciseId })
              }
            : null
        }
        supersetLabel={labels.get(slotId) ?? null}
        recordIds={recordIds}
        onToggle={tapCheck}
        onAddSet={() => {
          chooseStored(workoutSession.addSet(slotId).then(({ id }) => ({ slotId, setId: id })))
        }}
        onAddWarmUps={() => {
          // The panel turns to the warm-ups when it stands on this exercise,
          // and stays where it is when they are for another one.
          const here = selected?.slotId === slotId
          const adding = workoutSession.addWarmUps(slotId)
          if (here) {
            chooseStored(adding.then((first) => first && { slotId, setId: first.id }))
          }
        }}
        onRemoveWarmUps={() => {
          if (selected?.slotId === slotId && selected.warmUp) {
            const next = slotState.sets.find(
              ({ kind, completedAt }) => kind !== 'warmup' && completedAt === null,
            )
            choose({ slotId, setId: next?.id ?? null })
          }
          void workoutSession.removeWarmUps(slotId)
        }}
      />
    )
  }

  // The superset's round in progress, "2/3": the first round some member has
  // not finished, out of the most sets any member has.
  function roundOf(slotIds: readonly string[]): string {
    const members = state.slots.filter(({ slot }) => slotIds.includes(slot.id))
    const rounds = Math.max(...members.map(({ sets }) => sets.length - leadingWarmUps(sets)))
    const finished = Math.min(
      ...members.map(({ sets }) => {
        const next = sets.findIndex((set) => set.completedAt === null)
        return Math.max(0, (next === -1 ? sets.length : next) - leadingWarmUps(sets))
      }),
    )
    return t('supersetRound', { round: Math.min(finished + 1, rounds), rounds })
  }

  return (
    <>
      <SessionHeader
        workout={workout}
        lighter={state.lighter}
        done={done}
        total={total}
        remainingS={remainingS}
        onFinish={() => {
          open({ kind: 'finish' })
        }}
      />
      {state.slots.length === 0 && <p className="text-body text-ink-2">{t('noExercises')}</p>}
      {blocks.length > 0 && (
        <OpenInPlace openId={openId}>
          {blocks.map((block) => {
            const { letter, items } = block
            const cards = items.map((slot) => slotCard(slot.id, block === openBlock))
            return (
              <div key={letter ?? items[0]?.id} data-block={items[0]?.id}>
                {letter === null ? (
                  cards
                ) : (
                  <SupersetBlock
                    title={t('supersetTitle', { letter })}
                    detail={t('supersetDetail', {
                      round: roundOf(items.map(({ id }) => id)),
                      time: formatRest(supersetValue(items, (slot) => itemRestS(slot, custom))),
                    })}
                    onEdit={() => {
                      if (items[0]) open({ kind: 'superset', slotId: items[0].id })
                    }}
                  >
                    {cards}
                  </SupersetBlock>
                )}
              </div>
            )
          })}
        </OpenInPlace>
      )}
      <Button
        kind="second"
        size="small"
        onClick={() => {
          open({ kind: 'picker' })
        }}
      >
        {t('addExercise')}
      </Button>
      {(selected !== undefined || done > 0 || rest !== null) && (
        <div className="screen-dock-band">
          <div className="relative">
            <Toast
              docked
              toast={swapToast}
              actionLabel={t('swapUndo')}
              onAction={undoSwap}
              onDone={dismissSwap}
            />
            {selected ? (
              <SetPanel
                key={selected.set.id}
                set={selected.set}
                n={selected.n}
                place={`${setName(selected, t)}/${String(selected.of)}`}
                exerciseId={selected.exerciseId}
                exercise={findExercise(selected.exerciseId, custom)}
                supersetLabel={labels.get(selected.slotId) ?? null}
                unit={unitOf(selected.exerciseId)}
                repRange={repRangeOf(state, selected.slotId)}
                barSettings={barSettings}
                asksWeight={state.slots.some(
                  (slot) =>
                    slot.slot.id === selected.slotId &&
                    asksWeight(findExercise(selected.exerciseId, custom), selected.set, slot),
                )}
                countdown={countdown}
                resting={rest !== null}
                onDetails={() => {
                  open({ kind: 'set', setId: selected.set.id, n: selected.n })
                }}
                onComplete={() => {
                  toggleDone(selected.set)
                }}
              />
            ) : done > 0 ? (
              <DonePanel
                done={done}
                volumeKg={volumeKg}
                records={recordIds.size}
                countdown={countdown}
                onFinish={() => {
                  // With every set done nothing can be lost. A workout without
                  // a plan day still asks, as it can be saved as one.
                  if (workout.planDayId === null) open({ kind: 'finish' })
                  else leaveWorkout(workoutSession.finish(workout.id), summaryPath(workout))
                }}
              />
            ) : (
              // Every set was deleted during the rest, which can still be ended.
              <div className="flex justify-center">{countdown}</div>
            )}
          </div>
        </div>
      )}
      <WorkoutSheet
        state={state}
        exercises={exercises}
        sheet={sheet}
        open={shown}
        done={done}
        rest={rest}
        nextSet={nextSet}
        onClose={close}
        onSwitch={setSheet}
        onSwap={(slotId, exerciseId) => {
          close()
          swapTo(slotId, exerciseId)
        }}
        onComplete={toggleDone}
      />
    </>
  )
}

// The workout in progress; null when there is none, undefined while loading.
export function useActiveWorkout(): ActiveWorkoutState | null | undefined {
  return useLiveSource(workoutSession.active)
}
