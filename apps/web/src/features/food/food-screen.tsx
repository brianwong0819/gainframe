'use client'

import { addDays, type LocalDate, toLocalDate } from '@gainframe/shared'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'

import { db, repositories } from '@/db/client'
import { foodDay } from '@/db/food'
import { pendingPhotosOn } from '@/db/pending-photos'
import { currentTargets } from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Chevron } from '@/ui/chevron'
import { Pressable, PressableLink } from '@/ui/pressable'
import { SettleGate } from '@/ui/settle-gate'
import { Toast } from '@/ui/toast'
import { useIdFromHash } from '@/ui/use-id-from-hash'
import { useOpenPage } from '@/ui/use-open-page'
import { WideColumns } from '@/ui/wide-columns'

import { formatDay } from '../history/dates'
import { DayCard } from './day-card'
import { FrequentFoods } from './frequent-foods'
import { KeptPhotos } from './kept-photos'
import { dayHash, LogDayNote, useLogDay } from './log-day'
import { MealList } from './meal-list'
import { MealOffer } from './meal-offer'
import { useAiAccess } from './ai-access'
import { setPendingPhoto } from './photo'
import { PhotoPicker } from './photo-picker'
import { TARGETS_HASH } from './targets-link'
import { TargetsSheet } from './targets-sheet'

const readTargets = () => currentTargets(db)

// The Food tab: one day's protein and energy against the targets and its
// meals. The header steps between days; the next day stops at today. An
// earlier day keeps the photo and manual entries, which log for that day;
// `/food#<date>` opens on that day, where a meal logged for it returns. Without
// AI access there is no photo entry, and the manual one is the main button. The
// cards show together once each has read its data (`SettleGate`), so the offers
// do not push the entry buttons down under a tap.
export function FoodScreen() {
  const t = useTranslations('food')
  const locale = useLocale()
  const router = useRouter()
  const openPage = useOpenPage()
  const [today] = useState(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  const [date, setDate] = useState<LocalDate>(today)
  const hashDay = useLogDay()
  // The day in the URL is applied once per change, then the arrows step on.
  const [openedDay, setOpenedDay] = useState<LocalDate | null | undefined>(undefined)
  if (hashDay !== openedDay) {
    setOpenedDay(hashDay)
    if (hashDay !== undefined) setDate(hashDay ?? today)
  }
  // `/food#targets` opens the targets sheet; closing it drops the fragment, so
  // coming back to this entry does not open it again.
  const wantsTargets = useIdFromHash() === TARGETS_HASH
  const [openedTargets, setOpenedTargets] = useState(false)
  const [editingTargets, setEditingTargets] = useState(false)
  if (wantsTargets !== openedTargets) {
    setOpenedTargets(wantsTargets)
    if (wantsTargets) setEditingTargets(true)
  }
  const pastDay = date < today ? date : null
  const readDay = useCallback(() => foodDay(db, date), [date])
  const day = useLiveQuery(readDay)
  const readKept = useCallback(() => pendingPhotosOn(db, date), [date])
  const keptRows = useLiveQuery(readKept)
  const kept = keptRows ?? []
  const targets = useLiveQuery(readTargets)
  const aiAccess = useAiAccess()
  const [logged, setLogged] = useState<{ id: string; message: string } | null>(null)
  const dismissToast = useCallback(() => {
    setLogged(null)
  }, [])
  const step = (days: number) => {
    setDate((current) => addDays(current, days))
  }
  const dayButton = (days: -1 | 1, label: string, disabled: boolean) => (
    <Pressable
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        step(days)
      }}
      className="p-4 text-ink disabled:text-ink-3"
    >
      <span className="flex size-40 items-center justify-center rounded-full bg-surface">
        <Chevron direction={days === -1 ? 'left' : 'right'} />
      </span>
    </Pressable>
  )
  return (
    <main className="flex flex-col gap-20">
      <header className="flex items-center justify-between gap-12">
        <div className="flex flex-col gap-4">
          <h1 className="text-title">{t('title')}</h1>
          <p className="text-label text-ink-3">
            {date === today ? t('today') : formatDay(date, locale)}
          </p>
        </div>
        <div className="flex">
          {dayButton(-1, t('previousDay'), false)}
          {dayButton(1, t('nextDay'), date >= today)}
        </div>
      </header>
      {day !== undefined && targets !== undefined && aiAccess !== undefined && (
        <>
          <SettleGate ready={keptRows !== undefined}>
            <WideColumns
              start={
                <>
                  <DayCard
                    meals={day.meals}
                    totals={day.totals}
                    targets={targets}
                    past={date < today}
                    onEditTargets={() => {
                      setEditingTargets(true)
                    }}
                  />
                  {date === today && (
                    <MealOffer
                      onLogged={(mealId, name) => {
                        setLogged({ id: mealId, message: t('loggedAgain', { name }) })
                      }}
                    />
                  )}
                  {date === today && (
                    <FrequentFoods
                      onLogged={(mealId, name) => {
                        setLogged({ id: mealId, message: t('loggedFood', { name }) })
                      }}
                    />
                  )}
                  <div className="flex flex-col gap-8">
                    <LogDayNote day={pastDay} />
                    <div className="flex gap-8">
                      {aiAccess === 'allowed' && (
                        <PhotoPicker
                          onPick={(photo) => {
                            setPendingPhoto({ photo, day: pastDay })
                            openPage('/food/photo')
                          }}
                          className="min-w-0 flex-1 rounded-full bg-accent px-16 py-12 text-center text-body font-semibold text-accent-ink"
                        >
                          {t('addPhoto')}
                        </PhotoPicker>
                      )}
                      <PressableLink
                        href={`/food/add${dayHash(pastDay)}`}
                        className={`min-w-0 flex-1 rounded-full px-16 py-12 text-center text-body font-semibold ${aiAccess === 'allowed' ? 'bg-surface text-ink' : 'bg-accent text-accent-ink'}`}
                      >
                        {t('addManual')}
                      </PressableLink>
                    </div>
                  </div>
                </>
              }
              end={
                <>
                  <KeptPhotos rows={kept} />
                  {day.meals.length === 0 ? (
                    kept.length === 0 && (
                      <p className="text-body text-ink-2">
                        {date === today ? t('empty') : t('emptyDay')}
                      </p>
                    )
                  ) : (
                    <MealList
                      meals={day.meals}
                      onLoggedAgain={(mealId, name) => {
                        setLogged({ id: mealId, message: t('loggedAgain', { name }) })
                      }}
                    />
                  )}
                </>
              }
            />
          </SettleGate>
          <Toast
            toast={logged}
            actionLabel={t('undo')}
            onAction={() => {
              if (logged !== null) void repositories.meals.remove(logged.id)
              setLogged(null)
            }}
            onDone={dismissToast}
          />
          <TargetsSheet
            open={editingTargets}
            onClose={() => {
              setEditingTargets(false)
              if (wantsTargets) router.replace('/food')
            }}
          />
        </>
      )}
    </main>
  )
}
