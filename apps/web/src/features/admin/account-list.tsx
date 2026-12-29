'use client'

import { type AdminAccount, adminConfig, toLocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { formatShortDay } from '@/features/history/dates'
import { SEPARATOR } from '@/i18n/keep-together'
import { cardRowClass, CardRowContent } from '@/ui/card-row'
import { Chevron } from '@/ui/chevron'
import { Group } from '@/ui/group'
import { Pressable } from '@/ui/pressable'
import { Tag } from '@/ui/tag'

import { daysSinceUse, formatMb, spaceOf } from './figures'

/** "Used today", "Used 3 days ago", or that no use is recorded yet. */
export function useLastUsed(asOf: string): (account: AdminAccount) => string {
  const t = useTranslations('admin.accounts')
  return (account) => {
    const days = daysSinceUse(account, asOf)
    return days === null ? t('neverUsed') : t('used', { days })
  }
}

/** The accounts that ask for AI and wait for the owner's answer, the oldest request first. */
export function AiRequests({
  accounts,
  onOpen,
}: {
  accounts: readonly AdminAccount[]
  onOpen: (id: string) => void
}) {
  const t = useTranslations('admin.accounts')
  const locale = useLocale()
  const requests = accounts
    .flatMap(({ id, email, aiRequestedAt: at }) => (at === null ? [] : [{ id, email, at }]))
    .sort((a, b) => a.at.localeCompare(b.at))
  if (requests.length === 0) return null
  return (
    <Group heading={t('requests', { count: requests.length })}>
      <ul className="flex flex-col rounded-group bg-surface px-16">
        {requests.map(({ id, email, at }) => (
          <li key={id} className="border-t border-line first:border-t-0">
            <Pressable
              aria-haspopup="dialog"
              onClick={() => {
                onOpen(id)
              }}
              className={cardRowClass}
            >
              <CardRowContent
                title={<span className="wrap-anywhere">{email ?? t('noEmail')}</span>}
              >
                <span className="text-label text-accent">
                  {t('requested', {
                    day: formatShortDay(toLocalDate(at, adminConfig.timeZone), locale),
                  })}
                </span>
              </CardRowContent>
            </Pressable>
          </li>
        ))}
      </ul>
    </Group>
  )
}

/** Everyone who signed up, the account used last first; a row opens its settings. */
export function AccountList({
  accounts,
  asOf,
  onOpen,
}: {
  accounts: readonly AdminAccount[]
  asOf: string
  onOpen: (id: string) => void
}) {
  const t = useTranslations('admin.accounts')
  const locale = useLocale()
  const lastUsed = useLastUsed(asOf)

  const spaceLine = (account: AdminAccount) => {
    const space = spaceOf(account)
    const used = formatMb(account.storedBytes, locale)
    if (account.backupPaused) return { text: t('paused'), short: true }
    if (space === 'fine') return { text: `${used} MB`, short: false }
    return { text: t(space, { used, limit: account.limitMb }), short: true }
  }

  return (
    <Group heading={t('heading', { count: accounts.length })}>
      {accounts.length > 0 && (
        <ul className="flex flex-col rounded-group bg-surface px-16">
          {accounts.map((account) => {
            const space = spaceLine(account)
            return (
              <li key={account.id} className="border-t border-line first:border-t-0">
                <Pressable
                  aria-haspopup="dialog"
                  onClick={() => {
                    onOpen(account.id)
                  }}
                  className={cardRowClass}
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-body font-semibold">
                      {account.email ?? t('noEmail')}
                    </span>
                    <span className="text-label text-ink-2">
                      {lastUsed(account)}
                      {SEPARATOR}
                      <span className={space.short ? 'text-short' : ''}>{space.text}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-12 text-ink-3">
                    {account.aiAllowed && <Tag tone="plain">AI</Tag>}
                    <Chevron direction="right" />
                  </span>
                </Pressable>
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-label text-ink-3">{t('privacy')}</p>
    </Group>
  )
}
