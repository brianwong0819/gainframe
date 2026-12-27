'use client'

import { motion } from 'motion/react'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { Mark } from '@/pwa/mark-svg'
import { std } from '@/ui/motion'

import { AddIcon, MoreIcon, PageMenuIcon, ShareIcon } from './install-icons'
import type { InstallWay } from './install-way'

export type StepsWay = Extract<InstallWay, 'safariMenu' | 'safariMore' | 'share' | 'chromeMenu'>

// The picture above the steps: the end of a phone's screen where the browser's
// bar is, and what the picked step opens there. Decorative; the steps say the
// same in words.

/** What to tap in the picture. */
function Target({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`install-target ${className}`}>{children}</span>
}

const Line = ({ className }: { className: string }) => (
  <span className={`block h-8 rounded-full bg-sunk ${className}`} />
)

/** One layer of the picture, in place while its step is picked. */
function Layer({
  shown,
  className,
  children,
}: {
  shown: boolean
  className: string
  children: ReactNode
}) {
  return (
    <motion.div
      className={`install-layer ${className}`}
      initial={false}
      animate={{ opacity: shown ? 1 : 0, y: shown ? 0 : 20 }}
      transition={std}
    >
      {children}
    </motion.div>
  )
}

function Bar({ way, active }: { way: StepsWay; active: boolean }) {
  const mark = (icon: ReactNode) =>
    active ? <Target>{icon}</Target> : <span className="p-8">{icon}</span>
  return (
    <div className="install-bar">
      {way === 'safariMenu' && mark(<PageMenuIcon />)}
      <span className="min-w-0 flex-1 truncate text-center text-label text-ink-2">gainframe</span>
      {way === 'safariMore' && mark(<MoreIcon />)}
      {way === 'share' && mark(<ShareIcon />)}
      {way === 'chromeMenu' && mark(<MoreIcon upright />)}
    </div>
  )
}

export function InstallScene({ way, step }: { way: StepsWay; step: number }) {
  const t = useTranslations('install')
  const android = way === 'chromeMenu'
  return (
    <div
      aria-hidden
      data-testid="install-scene"
      className={`install-scene ${android ? 'install-scene-top' : ''}`}
    >
      <div className="install-screen">
        <div className="flex flex-1 flex-col justify-center gap-8 px-20">
          <Mark className="about-mark" />
          <Line className="w-full" />
          <Line className="w-1/2" />
        </div>
        <Bar way={way} active={step === 0} />

        {(way === 'safariMenu' || way === 'safariMore') && (
          <Layer
            shown={step === 0}
            className={`install-menu ${way === 'safariMenu' ? 'left-8' : 'right-8'}`}
          >
            <Line className="w-3/4" />
            <Target className="text-label">
              <ShareIcon />
              {t('labelShare')}
            </Target>
          </Layer>
        )}

        <Layer shown={step === 1} className={android ? 'install-menu right-8' : 'install-panel'}>
          <Line className="w-1/2" />
          <Line className="w-3/4" />
          <Target className="text-label">
            <AddIcon />
            {t(android ? 'labelInstallMenu' : 'labelAddToHome')}
          </Target>
        </Layer>

        <Layer shown={step === 2} className="install-panel">
          <span className="flex items-center gap-12">
            <span className="flex size-40 shrink-0 items-center justify-center rounded-ctl bg-sunk">
              <Mark className="w-28" />
            </span>
            <span className="min-w-0 flex-1 truncate text-body font-semibold">Gainframe</span>
            <Target className="text-label">{t(android ? 'labelInstall' : 'labelAdd')}</Target>
          </span>
          {!android && (
            <span className="flex items-center justify-between gap-12 text-label text-ink-2">
              {t('labelOpenAsApp')}
              <span className="flex h-20 w-40 shrink-0 justify-end rounded-full bg-accent p-4">
                <span className="size-12 rounded-full bg-accent-ink" />
              </span>
            </span>
          )}
        </Layer>
      </div>
    </div>
  )
}
