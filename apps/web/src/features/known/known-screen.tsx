'use client'

import {
  type CorrectedFact,
  type FactBasis,
  type FactCorrectionValue,
  type FactNeeds,
  type FactUse,
  formatClock,
  type LearnedFact,
  type LocalDate,
  type PlanRestChange,
  toLocalDate,
} from '@gainframe/shared'
import { motion, useReducedMotion } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useCallback, useState } from 'react'

import { factCorrections, planStore } from '@/db/client'
import type { AppliedRest } from '@/db/plans'
import { exerciseName, findLibraryEntry } from '@/features/exercises/library'
import { formatShortDay, formatTimeOfDay, formatWeekday } from '@/features/history/dates'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Chevron } from '@/ui/chevron'
import { fade, reducedFade, std } from '@/ui/motion'
import { Pressable } from '@/ui/pressable'
import { Toast } from '@/ui/toast'

import { CorrectionEditor, weekdayDate } from './correction-editor'
import { type KnownView, useKnown } from './use-known'

type Group = 'body' | 'training' | 'food'
type FactId =
  'maintenance' | 'gain' | 'days' | 'start' | 'rest' | 'pace' | 'weekendProtein' | 'breakfast'

interface Item {
  id: FactId
  group: Group
  uses: readonly FactUse[]
  // What a learned fact rests on; null for the user's own value.
  basis: FactBasis | null
  // The fact in one sentence and an optional second line.
  statement: string
  detail: string | null
  action: ReactNode
  correction: Correction | null
}

// A fact the user can correct (M9-02): the value the editor starts from,
// whether it is the user's own, and, when it is, what the rules work out.
interface Correction {
  value: FactCorrectionValue
  corrected: boolean
  learned: string | null
}

const GROUPS: readonly Group[] = ['body', 'training', 'food']

interface Said {
  statement: string
  detail: string | null
}

// The item for a fact the user can correct: the learned fact while it is not
// corrected, else the user's value with the learned one kept for the sheet.
function correctable<Value, Own>(
  fact: CorrectedFact<Value, Own>,
  head: { id: FactId; group: Group },
  say: { learned: (value: Value) => Said; own: (value: Own) => string },
  toValue: {
    learned: (value: Value) => FactCorrectionValue
    own: (value: Own) => FactCorrectionValue
  },
): Item | null {
  const base = { ...head, uses: fact.uses, action: null }
  if (fact.status === 'known') {
    return {
      ...base,
      ...say.learned(fact.value),
      basis: fact.basis,
      correction: { value: toValue.learned(fact.value), corrected: false, learned: null },
    }
  }
  if (fact.status === 'corrected') {
    return {
      ...base,
      statement: say.own(fact.value),
      detail: null,
      basis: null,
      correction: {
        value: toValue.own(fact.value),
        corrected: true,
        learned: fact.learned.status === 'known' ? say.learned(fact.learned.value).statement : null,
      },
    }
  }
  return null
}

function useItems(
  view: KnownView,
  onApplyRests: (changes: PlanRestChange[], byS: number) => void,
): Item[] {
  const t = useTranslations('known.fact')
  const locale = useLocale()
  const signed = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  })
  const list = new Intl.ListFormat(locale, { type: 'conjunction' })
  const name = (exerciseId: string) => {
    const entry = findLibraryEntry(exerciseId, view.custom)
    return entry === undefined ? '' : exerciseName(entry, locale)
  }
  const { body, training, food } = view
  const known = <V, A>(
    fact: LearnedFact<V, A>,
    read: (value: V, action: A | null) => Omit<Item, 'uses' | 'basis'>,
  ): Item | null =>
    fact.status === 'known'
      ? { ...read(fact.value, fact.action), uses: fact.uses, basis: fact.basis }
      : null
  const base = { detail: null, action: null, correction: null }
  const daysSaid = (weekdays: readonly number[]) =>
    weekdays.length === 0
      ? t('daysNone')
      : t('days', {
          days: list.format(weekdays.map((day) => formatWeekday(weekdayDate(day), locale, 'long'))),
        })

  const items: (Item | null)[] = [
    correctable(
      body.maintenance,
      { id: 'maintenance', group: 'body' },
      {
        learned: ({ kcal, intakeKcal, kgPerWeek }) => ({
          statement: t('maintenance', { kcal }),
          detail: t('maintenanceDetail', { intake: intakeKcal, rate: signed.format(kgPerWeek) }),
        }),
        own: ({ kcal }) => t('maintenance', { kcal }),
      },
      {
        learned: ({ kcal }) => ({ fact: 'maintenanceEnergy', kcal }),
        own: ({ kcal }) => ({ fact: 'maintenanceEnergy', kcal }),
      },
    ),
    known(body.gain, (gain) => ({
      ...base,
      id: 'gain',
      group: 'body',
      statement: t(`gain.${gain.verdict}`),
      detail: t('gainDetail', {
        weight: signed.format(gain.weightKg),
        waist: signed.format(gain.waistCm),
        arm: gain.armCm === null ? 'none' : signed.format(gain.armCm),
        chest: gain.chestCm === null ? 'none' : signed.format(gain.chestCm),
      }),
    })),
    correctable(
      training.days,
      { id: 'days', group: 'training' },
      {
        learned: ({ weekdays }) => ({ statement: daysSaid(weekdays), detail: null }),
        own: ({ weekdays }) => daysSaid(weekdays),
      },
      {
        learned: ({ weekdays }) => ({ fact: 'trainingDays', weekdays }),
        own: ({ weekdays }) => ({ fact: 'trainingDays', weekdays }),
      },
    ),
    correctable(
      training.start,
      { id: 'start', group: 'training' },
      {
        learned: ({ hour, minute, steady }) => ({
          statement: t(steady ? 'start' : 'startLoose', {
            time: formatTimeOfDay(hour, minute, locale),
          }),
          detail: null,
        }),
        own: ({ hour, minute }) => t('start', { time: formatTimeOfDay(hour, minute, locale) }),
      },
      {
        learned: ({ hour, minute }) => ({ fact: 'startTime', hour, minute }),
        own: ({ hour, minute }) => ({ fact: 'startTime', hour, minute }),
      },
    ),
    known(training.rest, ({ plannedS, actualS }, action) => ({
      ...base,
      id: 'rest',
      group: 'training',
      statement: t('rest', { actual: formatClock(actualS), planned: formatClock(plannedS) }),
      detail:
        action === null
          ? null
          : t(action.byS > 0 ? 'restLonger' : 'restShorter', {
              difference: formatClock(Math.abs(action.byS)),
              count: action.changes.length,
            }),
      action:
        action === null ? null : (
          <Pressable
            onClick={() => {
              onApplyRests(action.changes, action.byS)
            }}
            className="self-start rounded-full bg-surface px-16 py-12 text-label font-semibold text-accent"
          >
            {t(action.byS > 0 ? 'restLengthen' : 'restShorten', {
              difference: formatClock(Math.abs(action.byS)),
            })}
          </Pressable>
        ),
    })),
    known(training.pace, ({ fastest, slowest }) => ({
      ...base,
      id: 'pace',
      group: 'training',
      statement: t('pace', { name: name(fastest.exerciseId) }),
      detail: t('paceDetail', {
        fast: signed.format(fastest.pctPerMonth),
        slow: name(slowest.exerciseId),
        slowPct: signed.format(slowest.pctPerMonth),
      }),
    })),
    known(food.weekendProtein, ({ weekendG, weekdayG }) => ({
      ...base,
      id: 'weekendProtein',
      group: 'food',
      statement: t('weekendProtein', { weekend: weekendG, weekday: weekdayG }),
    })),
    known(food.breakfast, ({ name: food, days }) => ({
      ...base,
      id: 'breakfast',
      group: 'food',
      statement: food === null ? t('breakfastNone') : t('breakfast', { food }),
      detail: food === null ? null : t('breakfastDetail', { days }),
    })),
  ]
  return items.filter((item) => item !== null)
}

// Where the editor starts for a fact the log cannot tell yet (M9-05): nothing
// picked or typed, and an early evening for the time field, which needs one.
const BLANK: Partial<Record<FactId, FactCorrectionValue>> = {
  maintenance: { fact: 'maintenanceEnergy', kcal: 0 },
  days: { fact: 'trainingDays', weekdays: [] },
  start: { fact: 'startTime', hour: 18, minute: 0 },
}

// The facts still being learned, in the page's order, with what each needs.
function learningOf(view: KnownView): { id: FactId; needs: FactNeeds }[] {
  const all: [FactId, CorrectedFact<unknown, unknown, unknown>][] = [
    ['maintenance', view.body.maintenance],
    ['gain', view.body.gain],
    ['days', view.training.days],
    ['start', view.training.start],
    ['rest', view.training.rest],
    ['pace', view.training.pace],
    ['weekendProtein', view.food.weekendProtein],
    ['breakfast', view.food.breakfast],
  ]
  return all.flatMap(([id, fact]) =>
    fact.status === 'learning' ? [{ id, needs: fact.needs }] : [],
  )
}

function FactRow({ item }: { item: Item }) {
  const t = useTranslations('known')
  const reduce = useReducedMotion() === true
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const { correction } = item
  return (
    <li className="border-b border-line last:border-b-0">
      <Pressable
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
          setEditing(false)
        }}
        className="flex w-full items-start justify-between gap-12 py-12 text-left"
      >
        <span className="flex flex-col gap-4">
          <span className="text-body">{item.statement}</span>
          <UsesLine uses={item.uses} own={correction?.corrected === true} />
        </span>
        <motion.span
          aria-hidden
          className="mt-4 shrink-0 text-ink-3"
          animate={{ rotate: open ? 90 : 0 }}
          transition={reduce ? reducedFade : std}
        >
          <Chevron direction="right" />
        </motion.span>
      </Pressable>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reduce ? reducedFade : fade}
          className="mb-12 flex flex-col gap-8 rounded-ctl bg-sunk p-12"
        >
          {editing && correction !== null ? (
            <CorrectionEditor
              initial={correction.value}
              onDone={() => {
                setEditing(false)
              }}
            />
          ) : (
            <>
              {item.detail !== null && <p className="text-label text-ink">{item.detail}</p>}
              {item.basis !== null && <BasisLines basis={item.basis} />}
              {correction?.corrected === true && (
                <p className="text-label text-ink-2">
                  {correction.learned === null
                    ? t('correct.learnedNone')
                    : t('correct.learned', { statement: correction.learned })}
                </p>
              )}
              {item.action}
              {correction !== null && (
                <div className="flex flex-wrap gap-8">
                  <Pressable
                    onClick={() => {
                      setEditing(true)
                    }}
                    className="rounded-full bg-surface px-16 py-8 text-label font-semibold text-accent"
                  >
                    {t(correction.corrected ? 'correct.change' : 'correct.edit')}
                  </Pressable>
                  {correction.corrected && (
                    <Pressable
                      onClick={() => {
                        void factCorrections.clear(correction.value.fact)
                      }}
                      className="rounded-full bg-surface px-16 py-8 text-label font-semibold text-ink-2"
                    >
                      {t('correct.reset')}
                    </Pressable>
                  )}
                </div>
              )}
            </>
          )}
        </motion.div>
      )}
    </li>
  )
}

function BasisLines({ basis }: { basis: FactBasis }) {
  const t = useTranslations('known')
  const locale = useLocale()
  return (
    <>
      <p className="text-label text-ink-2">
        {t(`basis.${basis.unit}`, {
          count: basis.count,
          from: formatShortDay(basis.from, locale),
          to: formatShortDay(basis.to, locale),
        })}
      </p>
      {basis.partialDays !== undefined && basis.partialDays > 0 && (
        <p className="text-label text-ink-2">{t('partialDays', { count: basis.partialDays })}</p>
      )}
    </>
  )
}

function UsesLine({ uses, own }: { uses: readonly FactUse[]; own: boolean }) {
  const t = useTranslations('known')
  const locale = useLocale()
  const list = new Intl.ListFormat(locale, { type: 'conjunction' })
  return (
    <span className="text-label text-ink-2">
      {own && <span className="mr-8 font-semibold text-accent">{t('correct.yours')}</span>}
      {t('uses', { uses: list.format(uses.map((use) => t(`use.${use}`))) })}
    </span>
  )
}

// A fact still being learned: what it needs, and, for a fact the user may
// already know (M9-05), the editor to set it now.
function LearningRow({ id, needs }: { id: FactId; needs: FactNeeds }) {
  const t = useTranslations('known')
  const reduce = useReducedMotion() === true
  const [editing, setEditing] = useState(false)
  const blank = BLANK[id]
  const line = (
    <span className="flex w-full items-baseline justify-between gap-12">
      <span className="text-body text-ink-2">{t(`name.${id}`)}</span>
      <span className="num shrink-0 text-label text-ink-3">
        {t(`needs.${needs.unit}`, { left: needs.need - needs.have })}
      </span>
    </span>
  )
  return (
    <li className="border-b border-line last:border-b-0">
      {blank === undefined ? (
        <div className="py-12">{line}</div>
      ) : (
        <Pressable
          aria-expanded={editing}
          onClick={() => {
            setEditing(!editing)
          }}
          className="flex w-full flex-col gap-4 py-12 text-left"
        >
          {line}
          <span className="text-label font-semibold text-accent">{t('correct.setNow')}</span>
        </Pressable>
      )}
      {editing && blank !== undefined && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reduce ? reducedFade : fade}
          className="mb-12 rounded-ctl bg-sunk p-12"
        >
          <CorrectionEditor
            initial={blank}
            learning
            onDone={() => {
              setEditing(false)
            }}
          />
        </motion.div>
      )}
    </li>
  )
}

/**
 * "What it knows about you" (M9-01, "Since day one" in docs/design/journey.md): what the
 * rules have worked out from the user's own log, grouped by body, training
 * and food. A meter counts the known facts; a tap on a fact shows what it is
 * based on, and a suggested change when there is one; "Still learning" lists the rest
 * with the data each still needs, and the user can set the ones they already
 * know. No model is called.
 */
export function KnownScreen() {
  const [today] = useState<LocalDate>(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  const view = useKnown(today)
  if (view === undefined) return null
  return <KnownList view={view} />
}

function KnownList({ view }: { view: KnownView }) {
  const t = useTranslations('known')
  const [rests, setRests] = useState<{
    id: string
    message: string
    applied: AppliedRest[]
  } | null>(null)
  const dismissToast = useCallback(() => {
    setRests(null)
  }, [])
  const items = useItems(view, (changes, byS) => {
    void planStore.applyRests(changes).then((applied) => {
      const [first] = applied
      if (first === undefined) return
      setRests({
        id: `${first.itemId}:${String(first.toS)}`,
        message: t(byS > 0 ? 'restLengthened' : 'restShortened', {
          difference: formatClock(Math.abs(byS)),
        }),
        applied,
      })
    })
  })
  const learning = learningOf(view)
  const total = items.length + learning.length
  return (
    <>
      <section className="flex flex-col gap-8 rounded-group bg-surface p-16">
        <p className="flex items-baseline justify-between gap-12">
          <span className="text-body font-semibold">{t('meter')}</span>
          <span className="num text-label text-ink-2">
            {t('meterCount', { known: items.length, total })}
          </span>
        </p>
        <div
          className="h-4 overflow-hidden rounded-full bg-sunk"
          role="meter"
          aria-label={t('meter')}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={items.length}
        >
          <div
            className="h-4 origin-left rounded-full bg-accent"
            style={{ transform: `scaleX(${String(total === 0 ? 0 : items.length / total)})` }}
          />
        </div>
        <p className="text-label text-ink-2">{t('intro')}</p>
      </section>
      {GROUPS.map((group) => {
        const rows = items.filter((item) => item.group === group)
        if (rows.length === 0) return null
        return (
          <section key={group} className="flex flex-col gap-8">
            <h2 className="px-4 text-label font-semibold text-ink-2">{t(`group.${group}`)}</h2>
            <ul className="flex flex-col rounded-group bg-surface px-16">
              {rows.map((item) => (
                <FactRow key={item.id} item={item} />
              ))}
            </ul>
          </section>
        )
      })}
      {learning.length > 0 && (
        <section className="flex flex-col gap-8">
          <h2 className="px-4 text-label font-semibold text-ink-2">{t('learning')}</h2>
          <ul className="flex flex-col rounded-group bg-surface px-16">
            {learning.map(({ id, needs }) => (
              <LearningRow key={id} id={id} needs={needs} />
            ))}
          </ul>
        </section>
      )}
      <Toast
        toast={rests}
        actionLabel={t('undo')}
        onAction={() => {
          if (rests !== null) void planStore.undoRests(rests.applied)
          setRests(null)
        }}
        onDone={dismissToast}
      />
    </>
  )
}
