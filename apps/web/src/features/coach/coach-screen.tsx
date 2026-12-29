'use client'

import { COACH_QUESTION_CHARS_MAX, localeSchema, toLocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState } from 'react'

import { db } from '@/db/client'
import { clearCoachTurns, coachTurns, deleteCoachTurn } from '@/db/coach-turns'
import type { CoachTurn } from '@/db/schema'
import { useLiveQuery } from '@/db/use-live-query'
import { reportError } from '@/diagnostics/report'
import { useOnline } from '@/features/account/use-online'
import { AiRequest } from '@/features/ai-access/ai-request'
import { useAiAccess } from '@/features/ai-access/use-ai-access'
import { deviceTimeZone } from '@/i18n/time-zone'
import { api } from '@/sync/backup'
import { ConfirmButton } from '@/ui/confirm-button'
import { Pressable } from '@/ui/pressable'

import { askCoach, settleInterruptedTurns } from './ask'
import { CoachTurnCard } from './coach-turn'
import { pendingQuestion, setPendingQuestion } from './pending'
import { useStarterQuestions } from './starters'
import { PageHeader } from '@/ui/page-header'
import { Group } from '@/ui/group'

const readTurns = () => coachTurns(db)

// Within this distance (px) of the end, the conversation counts as read to
// the end and follows a growing answer.
const FOLLOW_SLACK = 40

const deps = {
  db,
  api,
  isOnline: () => navigator.onLine,
  report: (reason: unknown) => {
    reportError('api', reason)
  },
}

/**
 * The coach (/coach, M6-04; "Coach" in docs/design/coach.md): the
 * conversation kept on this device, newest at the bottom, and a field docked
 * above the keyboard. Rendered in a `.viewport-screen`: the back link and
 * header stay at the top while the conversation scrolls on its own (L-067).
 * One question at a time; the field stays closed while an answer streams,
 * and offline. Without AI access what AI does and the request for it stand in the
 * field's place (M6-09); earlier answers can still be read.
 */
export function CoachScreen({ back }: { back: { href: string; label: string } }) {
  const t = useTranslations('coach')
  const locale = localeSchema.catch('zh').parse(useLocale())
  const turns = useLiveQuery(readTurns)
  const access = useAiAccess()
  const online = useOnline()
  const fieldId = useId()
  const [text, setText] = useState(pendingQuestion)
  const starters = useStarterQuestions()
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  // The box's height when it last scrolled: a scroll that comes with a new
  // height was caused by the resize (the keyboard, the tab bar), not by the
  // person, and runs before the ResizeObserver in the same frame.
  const scrolledHeight = useRef(0)

  // The handed-over question is read once; a later visit starts empty.
  useEffect(() => {
    setPendingQuestion('')
    void settleInterruptedTurns(db)
  }, [])

  // Keeps the end of the conversation in view while an answer grows and when
  // the keyboard shortens the screen, unless the person scrolled back to read.
  useEffect(() => {
    const box = scroller.current
    const inner = content.current
    if (!box || !inner) return
    const follow = new ResizeObserver(() => {
      scrolledHeight.current = box.clientHeight
      if (following.current) box.scrollTop = box.scrollHeight
    })
    follow.observe(box)
    follow.observe(inner)
    return () => {
      follow.disconnect()
    }
  }, [])

  // A new question always brings the end into view.
  const count = turns?.length ?? 0
  useEffect(() => {
    const box = scroller.current
    if (count === 0 || !box) return
    following.current = true
    box.scrollTop = box.scrollHeight
  }, [count])

  const answering = turns?.some(({ status }) => status === 'answering') ?? true
  const canClear = count > 0 && !answering
  const allowed = access?.state === 'allowed'
  const canAsk = allowed && online && !answering

  const ask = (question: string) => {
    if (!canAsk || question === '') return
    setText('')
    const today = toLocalDate(new Date().toISOString(), deviceTimeZone())
    void askCoach(deps, { question, locale, today })
  }
  const retry = (turn: CoachTurn) => {
    if (!canAsk) return
    void deleteCoachTurn(db, turn.id).then(() => {
      ask(turn.question)
    })
  }

  return (
    <>
      <div className="shrink-0 pb-20">
        <PageHeader
          back={back}
          title={t('title')}
          line={t('notice')}
          action={
            // Keeps its place while hidden, so the line beside it does not wrap
            // again when the turns have loaded or an answer ends.
            <div className={`shrink-0 ${canClear ? '' : 'invisible'}`}>
              <ConfirmButton
                key={String(canClear)}
                label={t('clear')}
                confirmLabel={t('clearConfirm')}
                onConfirm={() => {
                  void clearCoachTurns(db)
                }}
              />
            </div>
          }
        />
      </div>
      <div
        ref={scroller}
        className="viewport-screen-scroll"
        onScroll={(event) => {
          const box = event.currentTarget
          const resized = box.clientHeight !== scrolledHeight.current
          scrolledHeight.current = box.clientHeight
          if (resized) return
          following.current = box.scrollHeight - box.scrollTop - box.clientHeight < FOLLOW_SLACK
        }}
      >
        <div ref={content} className="flex flex-col gap-20 pb-20">
          {turns !== undefined && count === 0 && starters !== undefined && (
            <Group heading={t('startersHeading')}>
              <div className="flex flex-col rounded-group bg-surface">
                {starters.map((question) => (
                  <Pressable
                    key={question}
                    disabled={!canAsk}
                    onClick={() => {
                      ask(question)
                    }}
                    className="border-b border-line px-16 py-16 text-left text-body text-ink last:border-b-0 disabled:text-ink-3"
                  >
                    {question}
                  </Pressable>
                ))}
              </div>
            </Group>
          )}
          {turns?.map((turn) => (
            <CoachTurnCard
              key={turn.id}
              turn={turn}
              onRetry={() => {
                retry(turn)
              }}
            />
          ))}
        </div>
      </div>
      <div className="viewport-screen-dock flex shrink-0 flex-col gap-8">
        {access === undefined || access.state === 'allowed' ? (
          <form
            className="flex items-end gap-8"
            onSubmit={(event) => {
              event.preventDefault()
              ask(text.trim())
            }}
          >
            <label htmlFor={fieldId} className="sr-only">
              {t('label')}
            </label>
            <textarea
              id={fieldId}
              value={text}
              rows={1}
              maxLength={COACH_QUESTION_CHARS_MAX}
              enterKeyHint="send"
              disabled={!allowed || !online}
              placeholder={online ? t('placeholder') : t('offline')}
              onChange={(event) => {
                setText(event.target.value)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  ask(text.trim())
                }
              }}
              className="min-w-0 flex-1 resize-none rounded-ctl bg-surface px-16 py-12 text-input text-ink placeholder:text-ink-3 disabled:bg-sunk"
            />
            <Pressable
              type="submit"
              aria-label={t('send')}
              disabled={!canAsk || text.trim() === ''}
              className="group -mr-4 shrink-0 p-4"
            >
              <span className="flex size-40 items-center justify-center rounded-full bg-accent text-accent-ink group-disabled:bg-sunk group-disabled:text-ink-3">
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  className="size-20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 19V5M6 11l6-6 6 6" />
                </svg>
              </span>
            </Pressable>
          </form>
        ) : (
          <>
            <p className="text-label text-ink-2">{t('whatAiDoes')}</p>
            <AiRequest access={access} />
          </>
        )}
      </div>
    </>
  )
}
