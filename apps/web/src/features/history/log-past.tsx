'use client'

import { addDays, daysBetween, type LocalDate, type WorkoutSummaryEntry } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useMemo, useState } from 'react'

import { planStore, workoutSession } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import type { WorkoutSummaryState } from '@/db/workout-summary'
import type { PastDraft } from '@/db/workout-session-past'
import { deviceTimeZone } from '@/i18n/time-zone'
import { useToday } from '@/i18n/use-today'
import { Button } from '@/ui/button'
import { ChoiceGroup } from '@/ui/choice-group'
import { DayButtons } from '@/ui/day-buttons'
import { Sheet } from '@/ui/sheet'
import { useOpenPage } from '@/ui/use-open-page'

import { findExercise } from '../workout/exercise-info'
import { setTextFor } from '../workout/set-text'
import { useWorkoutExercises } from '../workout/workout-exercises'
import { formatDay } from './dates'

// The choice of a workout that followed no plan day.
const NO_PLAN = 'none'

/** The button on History that logs a whole workout for an earlier day (M1-34), with its sheet. */
export function LogPast({ entries }: { entries: readonly WorkoutSummaryState[] }) {
  const t = useTranslations('logPast')
  const tWorkout = useTranslations('workout')
  const [open, setOpen] = useState(false)
  const close = () => {
    setOpen(false)
  }
  return (
    <>
      <Button
        kind="quiet"
        size="small"
        onClick={() => {
          setOpen(true)
        }}
      >
        {t('open')}
      </Button>
      <Sheet open={open} onClose={close} closeLabel={tWorkout('close')} title={t('open')}>
        {open && <PastForm entries={entries} />}
      </Sheet>
    </>
  )
}

// The day (yesterday first), the plan day that was due then or another, and
// every set that would be logged. Nothing is stored before the button, which
// opens the workout, where each set can be corrected.
function PastForm({ entries }: { entries: readonly WorkoutSummaryEntry[] }) {
  const t = useTranslations('logPast')
  const locale = useLocale()
  const openPage = useOpenPage()
  const today = useToday()
  const [date, setDate] = useState<LocalDate>(() => addDays(today, -1))
  // Null while the user has not picked: the day that was due is shown.
  const [picked, setPicked] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // The rotation as it stood before that day.
  const loadDue = useMemo(() => async () => ({ date, due: await planStore.upNext(date) }), [date])
  const read = useLiveQuery(loadDue)
  const due = read?.due ?? null
  const choice = picked ?? due?.day.id ?? NO_PLAN
  const ready = read?.date === date
  const loadDraft = useMemo(
    () => async () => ({
      key: `${date} ${choice}`,
      draft: ready
        ? await workoutSession.draftPast(date, choice === NO_PLAN ? null : choice, deviceTimeZone())
        : null,
    }),
    [date, choice, ready],
  )
  const result = useLiveQuery(loadDraft)
  // The last draft stays until the next is read, but cannot be logged.
  const draft = result?.draft ?? null
  const current = ready && result?.key === `${date} ${choice}` && draft !== null
  const names = new Map(due?.days.map(({ id, name }) => [id, name]))
  const sameDay = entries.filter(({ workout }) => workout.localDate === date)
  const done = draft?.sets.filter(({ completedAt }) => completedAt !== null).length ?? 0

  if (read === undefined || draft === null) return null
  return (
    <div className="flex flex-col gap-20">
      <div className="flex items-center justify-between gap-12">
        <div className="flex flex-col gap-4">
          <p className="text-body font-semibold text-ink" aria-live="polite">
            {formatDay(date, locale)}
          </p>
          <p className="text-label text-ink-3">
            {sameDay.length > 0
              ? t('already', { count: sameDay.length })
              : t('daysAgo', { days: daysBetween(date, today) })}
          </p>
        </div>
        <DayButtons date={date} today={today} onChange={setDate} ground="bg-sunk" />
      </div>
      {due !== null && (
        <ChoiceGroup
          label={t('planDay')}
          options={[...names.keys(), NO_PLAN]}
          value={choice}
          onChange={setPicked}
          optionLabel={(id) => names.get(id) ?? t('noPlan')}
          chips
        />
      )}
      {draft.slots.length === 0 ? (
        <p className="text-body text-ink-2">{t('emptyHint')}</p>
      ) : (
        <DraftList draft={draft} />
      )}
      <Button
        kind="main"
        opensPage
        disabled={!current}
        busy={saving}
        onClick={() => {
          setSaving(true)
          void workoutSession.logPast(draft).then(({ id }) => {
            openPage(`/workout/past#${id}`)
          })
        }}
      >
        {done === 0 ? t('next') : t('log', { sets: done })}
      </Button>
    </div>
  )
}

// Each exercise with the sets it would be logged with.
function DraftList({ draft: { slots, sets } }: { draft: PastDraft }) {
  const t = useTranslations('logPast')
  const tWorkout = useTranslations('workout')
  const { custom, nameOf, unitOf } = useWorkoutExercises()
  return (
    <div className="flex flex-col gap-8">
      <p className="text-label text-ink-3">{t('asLastTime')}</p>
      <ul>
        {slots.map((slot) => {
          const own = sets.filter(({ workoutExerciseId }) => workoutExerciseId === slot.id)
          const known = own.some(({ completedAt }) => completedAt !== null)
          const text = setTextFor(
            findExercise(slot.exerciseId, custom),
            unitOf(slot.exerciseId),
            tWorkout,
          )
          return (
            <li key={slot.id} className="flex flex-col border-t border-line py-8 first:border-t-0">
              <span className="text-body text-ink">{nameOf(slot.exerciseId)}</span>
              <span className={`text-label text-ink-2 ${known ? 'num' : ''}`}>
                {known ? own.map((set) => text.full(set)).join(', ') : t('neverDone')}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
