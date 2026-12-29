'use client'

import type { LocalDate } from '@gainframe/shared'
import { usePathname, useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'

import { db, repositories } from '@/db/client'
import { foodDay } from '@/db/food'
import { pendingPhotosOn } from '@/db/pending-photos'
import { currentTargets } from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { AiAccessSheet } from '@/features/ai-access/ai-access-sheet'
import { useAiAccess } from '@/features/ai-access/use-ai-access'
import { useToday } from '@/i18n/use-today'
import { Button, buttonClass, ButtonLink } from '@/ui/button'
import { DayButtons } from '@/ui/day-buttons'
import { SettleGate } from '@/ui/settle-gate'
import { Toast } from '@/ui/toast'
import { Unfold } from '@/ui/unfold'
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
import { setPendingPhoto } from './photo'
import { PhotoPicker } from './photo-picker'
import { TARGETS_HASH } from './targets-link'
import { TargetsSheet } from './targets-sheet'
import { PageHeader } from '@/ui/page-header'

const readTargets = () => currentTargets(db)

// The Food tab: one day's protein and energy against the targets and its
// meals. The header steps between days; the next day stops at today. An
// earlier day keeps the photo and manual entries, which log for that day;
// `/food#<date>` opens on that day, where a meal logged for it returns. Without
// AI access the photo button is dimmed and opens the sheet that says what AI does
// and takes a request for it (M6-09), and the manual one is the main button. The
// cards show together once each has read its data (`SettleGate`), so the offers
// do not push the entry buttons down under a tap.
export function FoodScreen() {
  const t = useTranslations('food')
  const locale = useLocale()
  const router = useRouter()
  const openPage = useOpenPage()
  const today = useToday()
  // The earlier day the user chose; null follows today, past midnight too.
  const [chosen, setChosen] = useState<LocalDate | null>(null)
  const date = chosen ?? today
  const hashDay = useLogDay()
  // On a tab switch this screen stays until the next one is ready, while the
  // URL is already the next one's (`TabScreens`): it keeps its day.
  const isOpen = usePathname().startsWith('/food')
  // The day in the URL is applied once per change, then the arrows step on.
  const [openedDay, setOpenedDay] = useState<LocalDate | null | undefined>(undefined)
  if (isOpen && hashDay !== openedDay) {
    setOpenedDay(hashDay)
    if (hashDay !== undefined) setChosen(hashDay)
  }
  // `/food#targets` opens the targets sheet; closing it drops the fragment, so
  // coming back to this entry does not open it again.
  const wantsTargets = useIdFromHash() === TARGETS_HASH
  const [openedTargets, setOpenedTargets] = useState(false)
  const [editingTargets, setEditingTargets] = useState(false)
  const [askingForAi, setAskingForAi] = useState(false)
  if (wantsTargets !== openedTargets) {
    setOpenedTargets(wantsTargets)
    if (wantsTargets) setEditingTargets(true)
  }
  // One read with its own date: the cards below follow it, so they all change
  // to another day together.
  const readDay = useCallback(async () => {
    const [food, kept] = await Promise.all([foodDay(db, date), pendingPhotosOn(db, date)])
    return { ...food, date, kept }
  }, [date])
  const day = useLiveQuery(readDay)
  const pastDay = day !== undefined && day.date < today ? day.date : null
  const targets = useLiveQuery(readTargets)
  const aiAccess = useAiAccess()
  // What was just logged or moved, with the way to take it back.
  const [done, setDone] = useState<{ id: string; message: string; undo: () => void } | null>(null)
  const dismissToast = useCallback(() => {
    setDone(null)
  }, [])
  const logged = (mealId: string, message: string) => {
    setDone({ id: mealId, message, undo: () => void repositories.meals.remove(mealId) })
  }
  return (
    <main className="wide-page flex flex-col gap-20">
      <PageHeader
        title={t('title')}
        line={date === today ? t('today') : formatDay(date, locale)}
        action={
          <DayButtons
            date={date}
            today={today}
            onChange={(next) => {
              const past = next < today ? next : null
              setChosen(past)
              // In the URL too, so going back from a page finds the same day.
              window.history.replaceState(null, '', `/food${dayHash(past)}`)
            }}
          />
        }
      />
      {day !== undefined && targets !== undefined && aiAccess !== undefined && (
        <>
          <SettleGate>
            <WideColumns
              start={
                <>
                  <DayCard
                    date={day.date}
                    meals={day.meals}
                    totals={day.totals}
                    targets={targets}
                    past={pastDay !== null}
                    onEditTargets={() => {
                      setEditingTargets(true)
                    }}
                  />
                  {/* Hidden on an earlier day, not removed: read again on the way
                      back, they would push the entry buttons down. */}
                  <div className={pastDay === null ? 'contents' : 'hidden'}>
                    <MealOffer
                      onLogged={(mealId, name) => {
                        logged(mealId, t('loggedAgain', { name }))
                      }}
                    />
                    <FrequentFoods
                      onLogged={(mealId, name) => {
                        logged(mealId, t('loggedFood', { name }))
                      }}
                    />
                  </div>
                  <div className="flex flex-col gap-8">
                    <LogDayNote day={pastDay} />
                    <div className="flex gap-8">
                      {aiAccess.state === 'allowed' ? (
                        <PhotoPicker
                          onPick={(photo) => {
                            setPendingPhoto({ photo, day: pastDay })
                            openPage('/food/photo')
                          }}
                          className={buttonClass({ kind: 'main', className: 'min-w-0 flex-1' })}
                        >
                          {t('addPhoto')}
                        </PhotoPicker>
                      ) : (
                        <Button
                          kind="quiet"
                          aria-haspopup="dialog"
                          className="min-w-0 flex-1"
                          onClick={() => {
                            setAskingForAi(true)
                          }}
                        >
                          <span className="text-ink-3">
                            {t.rich(aiAccess.state === 'requested' ? 'photoAsked' : 'photoLocked', {
                              note: (chunks) => <span className="text-label">{chunks}</span>,
                            })}
                          </span>
                        </Button>
                      )}
                      <ButtonLink
                        kind={aiAccess.state === 'allowed' ? 'quiet' : 'main'}
                        className="min-w-0 flex-1"
                        href={`/food/add${dayHash(pastDay)}`}
                      >
                        {t('addManual')}
                      </ButtonLink>
                    </div>
                  </div>
                </>
              }
              end={
                <>
                  <KeptPhotos rows={day.kept} />
                  {day.meals.length === 0 && day.kept.length === 0 && (
                    <p className="text-body text-ink-2">
                      {pastDay === null ? t('empty') : t('emptyDay')}
                    </p>
                  )}
                  {/* The key: another day's meals replace these at once. */}
                  <Unfold key={day.date} open={day.meals.length > 0}>
                    <MealList
                      meals={day.meals}
                      onLoggedAgain={(mealId, name) => {
                        logged(mealId, t('loggedAgain', { name }))
                      }}
                      onMoved={(to, undo) => {
                        setDone({
                          id: crypto.randomUUID(),
                          message: t('mealMoved', { day: formatDay(to, locale) }),
                          undo,
                        })
                      }}
                    />
                  </Unfold>
                </>
              }
            />
          </SettleGate>
          <Toast
            toast={done}
            actionLabel={t('undo')}
            onAction={() => {
              done?.undo()
              setDone(null)
            }}
            onDone={dismissToast}
          />
          <AiAccessSheet
            open={askingForAi}
            onClose={() => {
              setAskingForAi(false)
            }}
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
