'use client'

import {
  exerciseLogType,
  type Exercise,
  movePlanDay,
  type PlanDay,
  type PlanItem,
  supersetBlocks,
  supersetLabels,
  supersetValue,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { db, planStore, repositories } from '@/db/client'
import type { PlanDayState, PlanState } from '@/db/plans'
import { useLiveQuery } from '@/db/use-live-query'
import { Button } from '@/ui/button'
import { Chevron } from '@/ui/chevron'
import { ConfirmButton } from '@/ui/confirm-button'
import { OrderActions } from '@/ui/order-actions'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'
import { SupersetBlock } from '@/ui/superset-block'
import { Tag } from '@/ui/tag'
import { UnfoldRow, UnfoldRows } from '@/ui/unfold'

import { exerciseName, formatRest, type LibraryEntry } from '../exercises/library'
import { useDurationText } from '../workout/duration'
import { findExercise } from '../workout/exercise-info'
import { estimateDayS, itemRestS } from './estimate'
import { formatRepRange } from './item-edit'
import { NameField } from './name-field'
import { PlanExercisePicker } from './plan-exercise-picker'
import { PlanFitCard } from './plan-fit-card'
import { PlanItemSheet } from './plan-item-sheet'
import { usePlanSets } from './plan-sets'
import { SupersetSheet } from './superset-sheet'

// Custom exercises including deleted ones, so names never go missing.
const allCustomExercises = (): Promise<Exercise[]> => db.exercises.toArray()

type SheetContent =
  | { kind: 'picker'; day: PlanDay; before: readonly PlanItem[]; picked: LibraryEntry | null }
  | { kind: 'item'; itemId: string }
  // A superset's rounds and rest, found through one of its members.
  | { kind: 'superset'; itemId: string }
  | { kind: 'day'; day: PlanDay }

function Day({
  state,
  n,
  custom,
  onAddExercise,
  onOpenItem,
  onOpenSuperset,
  onActions,
}: {
  state: PlanDayState
  n: number
  custom: readonly Exercise[]
  onAddExercise: () => void
  onOpenItem: (item: PlanItem) => void
  onOpenSuperset: (item: PlanItem) => void
  onActions: () => void
}) {
  const t = useTranslations('plans')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const duration = useDurationText()
  const { day, items } = state
  const labels = supersetLabels(items)
  const nameOf = (exerciseId: string) => exerciseName(findExercise(exerciseId, custom), locale)
  // Sets × reps and rest; a hold has no reps, and cardio no rest either.
  const itemSummary = (item: PlanItem) => {
    const logType = exerciseLogType(findExercise(item.exerciseId, custom))
    const sets =
      logType === 'weight_reps'
        ? t('itemSummary', { sets: item.targetSets, reps: formatRepRange(item) })
        : t('itemSets', { sets: item.targetSets })
    return logType === 'cardio'
      ? sets
      : `${sets} · ${t('rest', { time: formatRest(itemRestS(item, custom)) })}`
  }
  const row = (item: PlanItem) => (
    <Pressable
      key={item.id}
      onClick={() => {
        onOpenItem(item)
      }}
      className="flex w-full items-center justify-between gap-12 border-t border-line py-12 text-left first:border-t-0"
    >
      <span className="flex min-w-0 flex-col">
        <span className="flex items-center gap-8 text-body text-ink">
          {labels.has(item.id) && <Tag>{labels.get(item.id)}</Tag>}
          {nameOf(item.exerciseId)}
        </span>
        <span className="text-label text-ink-3">
          {labels.has(item.id)
            ? t('memberSummary', { reps: formatRepRange(item) })
            : itemSummary(item)}
        </span>
        {item.note !== null && <span className="truncate text-label text-ink-2">{item.note}</span>}
      </span>
      <span className="text-ink-3">
        <Chevron direction="right" />
      </span>
    </Pressable>
  )

  return (
    <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
      <div className="flex flex-col">
        <div className="flex items-center justify-between gap-12">
          <NameField
            value={day.name}
            label={t('dayNameLabel', { n })}
            onSave={(name) => {
              void repositories.planDays.update(day.id, { name })
            }}
            className="-mx-8 flex-1 px-8 py-4 text-input font-semibold"
          />
          <Pressable
            onClick={onActions}
            aria-label={t('dayActions', { name: day.name })}
            className="tap-area shrink-0 rounded-full text-ink-2"
          >
            <svg viewBox="0 0 24 24" aria-hidden className="size-20 fill-current">
              <circle cx="5" cy="12" r="1.75" />
              <circle cx="12" cy="12" r="1.75" />
              <circle cx="19" cy="12" r="1.75" />
            </svg>
          </Pressable>
        </div>
        <p className="text-label text-ink-3">
          {items.length === 0
            ? t('noItems')
            : t('dayFigures', {
                count: items.length,
                duration: duration(estimateDayS(items, custom)),
              })}
        </p>
      </div>
      {items.length > 0 && (
        <ul className="flex flex-col">
          <UnfoldRows>
            {supersetBlocks(items).flatMap(({ letter, items: members }) =>
              letter === null ? (
                members.map((item) => (
                  <UnfoldRow key={item.id} className="border-t border-line first:border-t-0">
                    {row(item)}
                  </UnfoldRow>
                ))
              ) : (
                <UnfoldRow key={letter}>
                  <div className="py-8">
                    <SupersetBlock
                      title={tWorkout('supersetTitle', { letter })}
                      detail={t('supersetSummary', {
                        rounds: supersetValue(members, ({ targetSets }) => targetSets),
                        time: formatRest(supersetValue(members, (item) => itemRestS(item, custom))),
                      })}
                      onEdit={() => {
                        if (members[0]) onOpenSuperset(members[0])
                      }}
                    >
                      <div className="flex flex-col rounded-ctl bg-surface px-8">
                        {members.map(row)}
                      </div>
                    </SupersetBlock>
                  </div>
                </UnfoldRow>
              ),
            )}
          </UnfoldRows>
        </ul>
      )}
      <Button kind="second" size="small" onClick={onAddExercise} className="self-start">
        {t('addExercise')}
      </Button>
    </section>
  )
}

// A plan's name, whether it is the active one, and its days in rotation
// order, each with its exercises.
export function PlanEditor({ state }: { state: PlanState }) {
  const t = useTranslations('plans')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const router = useRouter()
  const custom = useLiveQuery(allCustomExercises) ?? []
  const [sheet, setSheet] = useState<SheetContent | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const planSets = usePlanSets()
  const { plan, active, days } = state
  const planDays = days.map(({ day }) => day)
  const open = (content: SheetContent) => {
    setSheet(content)
    setSheetOpen(true)
  }
  // The sheet shows the live day and item, so a change shows at once: a name typed
  // just before the sheet opened is stored only after. The day it opened with
  // stands in while the sheet of a deleted day closes.
  const sheetDay =
    sheet?.kind === 'picker' || sheet?.kind === 'day'
      ? (planDays.find(({ id }) => id === sheet.day.id) ?? sheet.day)
      : undefined
  const sheetItem =
    sheet?.kind === 'item'
      ? days.flatMap(({ items }) => items).find((item) => item.id === sheet.itemId)
      : undefined
  const supersetBlock =
    sheet?.kind === 'superset'
      ? days
          .flatMap(({ items }) => supersetBlocks(items))
          .find(
            ({ letter, items }) => letter !== null && items.some(({ id }) => id === sheet.itemId),
          )
      : undefined
  const sheetTitle =
    sheet?.kind === 'picker'
      ? sheet.picked
        ? exerciseName(sheet.picked, locale)
        : t('pickerTitle', { day: sheetDay?.name ?? '' })
      : sheet?.kind === 'day'
        ? (sheetDay?.name ?? '')
        : sheet?.kind === 'superset'
          ? t('supersetSheetTitle', { letter: supersetBlock?.letter ?? '' })
          : sheetItem
            ? exerciseName(findExercise(sheetItem.exerciseId, custom), locale)
            : ''

  return (
    <>
      <div className="flex flex-col gap-4">
        <NameField
          value={plan.name}
          label={t('planName')}
          onSave={(name) => {
            void repositories.plans.update(plan.id, { name })
          }}
          className="-mx-8 px-8 text-title"
          wraps
        />
        {active && <p className="text-label text-ink-2">{t('isActive')}</p>}
      </div>
      {!active && (
        <Button
          kind="main"
          onClick={() => {
            void planStore.setActivePlan(plan.id)
          }}
        >
          {t('makeActive')}
        </Button>
      )}
      <PlanFitCard planId={plan.id} onApply={planSets.apply} />
      <div className="flex flex-col gap-8">
        {days.map((dayState, index) => (
          <Day
            key={dayState.day.id}
            state={dayState}
            n={index + 1}
            custom={custom}
            onAddExercise={() => {
              open({ kind: 'picker', day: dayState.day, before: dayState.items, picked: null })
            }}
            onOpenItem={(item) => {
              open({ kind: 'item', itemId: item.id })
            }}
            onOpenSuperset={(item) => {
              open({ kind: 'superset', itemId: item.id })
            }}
            onActions={() => {
              open({ kind: 'day', day: dayState.day })
            }}
          />
        ))}
      </div>
      <Button
        kind="second"
        onClick={() => {
          void planStore.addDay(plan.id, t('dayName', { n: days.length + 1 }))
        }}
      >
        {t('addDay')}
      </Button>
      <ConfirmButton
        label={t('deletePlan')}
        confirmLabel={t('deletePlanConfirm')}
        onConfirm={() => {
          void repositories.plans.remove(plan.id).then(() => {
            router.replace('/workout/plans')
          })
        }}
      />
      <Sheet
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false)
        }}
        closeLabel={t('close')}
        title={sheetTitle}
        fullHeight={sheet?.kind === 'picker'}
      >
        {sheet?.kind === 'picker' && sheetDay && (
          <PlanExercisePicker
            day={sheetDay}
            items={days.find(({ day }) => day.id === sheetDay.id)?.items ?? []}
            before={sheet.before}
            picked={sheet.picked}
            onPick={(picked) => {
              setSheet({ ...sheet, picked })
            }}
            onBack={() => {
              setSheet({ ...sheet, picked: null })
            }}
            onAdd={({ id }) => {
              setSheet({ ...sheet, picked: null })
              void planStore.addItem(sheet.day.id, id)
            }}
            onRemove={({ id }) => {
              void repositories.planItems.remove(id)
            }}
            onDone={() => {
              setSheetOpen(false)
            }}
          />
        )}
        {sheet?.kind === 'day' && (
          <div className="flex flex-col gap-28">
            {planDays.length > 1 && (
              <div className="flex flex-col gap-12">
                <p className="text-body text-ink">{planDays.map(({ name }) => name).join(' / ')}</p>
                <OrderActions
                  labels={{ up: tWorkout('moveUp'), down: tWorkout('moveDown') }}
                  canMove={(direction) => movePlanDay(planDays, sheet.day.id, direction).length > 0}
                  onMove={(direction) => {
                    void planStore.moveDay(sheet.day.id, direction)
                  }}
                  link={null}
                />
                <p className="text-label text-ink-3">{t('dayOrderHint')}</p>
              </div>
            )}
            <ConfirmButton
              key={sheet.day.id}
              label={t('deleteDay')}
              confirmLabel={t('deleteDayConfirm', { name: sheetDay?.name ?? '' })}
              onConfirm={() => {
                setSheetOpen(false)
                void repositories.planDays.remove(sheet.day.id)
              }}
            />
          </div>
        )}
        {sheetItem && (
          <PlanItemSheet
            key={sheetItem.id}
            item={sheetItem}
            dayItems={days.find(({ day }) => day.id === sheetItem.planDayId)?.items ?? []}
            custom={custom}
            onRemoved={() => {
              setSheetOpen(false)
            }}
            onOpenSuperset={() => {
              setSheet({ kind: 'superset', itemId: sheetItem.id })
            }}
          />
        )}
        {supersetBlock && (
          <SupersetSheet
            members={supersetBlock.items}
            names={supersetBlock.items.map(({ exerciseId }) =>
              exerciseName(findExercise(exerciseId, custom), locale),
            )}
            custom={custom}
          />
        )}
      </Sheet>
      {planSets.toast}
    </>
  )
}
