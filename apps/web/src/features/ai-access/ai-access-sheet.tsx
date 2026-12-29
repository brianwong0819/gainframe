'use client'

import { useTranslations } from 'next-intl'

import { Sheet } from '@/ui/sheet'

import { AiRequest } from './ai-request'
import { useAiAccess } from './use-ai-access'

const FEATURES = ['estimate', 'coach', 'plateau', 'report'] as const

/** What AI does in the app and how to get it, for a user without access (M6-09). */
export function AiAccessSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('aiAccess')
  const access = useAiAccess()
  // Closes by itself when the owner's yes arrives while it is open.
  const locked = access !== undefined && access.state !== 'allowed'
  return (
    <Sheet open={open && locked} onClose={onClose} title={t('title')} closeLabel={t('close')}>
      <div className="flex flex-col gap-20">
        <ul className="flex flex-col">
          {FEATURES.map((feature) => (
            <li key={feature} className="border-t border-line py-12 text-body first:border-t-0">
              {t(`features.${feature}`)}
            </li>
          ))}
        </ul>
        {locked && <AiRequest access={access} />}
      </div>
    </Sheet>
  )
}
