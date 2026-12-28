'use client'

import { useReducedMotion } from 'motion/react'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

import { reportError } from '@/diagnostics/report'
import { SITE_ADDRESS } from '@/site-address'
import { Button } from '@/ui/button'
import { Chevron } from '@/ui/chevron'
import { Pressable } from '@/ui/pressable'
import { Unfold } from '@/ui/unfold'

import { MoreIcon, PageMenuIcon, ShareIcon } from './install-icons'
import { installPrompt, useInstallState } from './install-prompt'
import { InstallScene, type StepsWay } from './install-scene'
import { installWay } from './install-way'

const STEP_MS = 2600
const STEP_COUNT = 3
// The picture runs through the steps twice, then rests on the first one.
const STEPS_SHOWN = 2 * STEP_COUNT

const firstStep = {
  safariMenu: 'stepPageMenu',
  safariMore: 'stepMore',
  share: 'stepShare',
  chromeMenu: 'stepChromeMenu',
} as const

const icons = {
  menu: () => <PageMenuIcon />,
  more: () => <MoreIcon />,
  dots: () => <MoreIcon upright />,
  share: () => <ShareIcon />,
}

/** The three steps, with a picture that shows them in turn until one is tapped; under Reduce Motion only the tap changes it. */
function Steps({ way }: { way: StepsWay }) {
  const t = useTranslations('install')
  const [shown, setShown] = useState(0)
  const reduce = useReducedMotion() === true
  const [stopped, setStopped] = useState(false)
  const step = shown % STEP_COUNT

  useEffect(() => {
    if (reduce || stopped || shown === STEPS_SHOWN) return
    const next = window.setTimeout(() => {
      setShown(shown + 1)
    }, STEP_MS)
    return () => {
      window.clearTimeout(next)
    }
  }, [reduce, stopped, shown])

  const android = way === 'chromeMenu'
  const toolbarMayShare = way === 'safariMenu' || way === 'safariMore'
  const steps = [
    {
      text: t.rich(firstStep[way], icons),
      hint: toolbarMayShare ? t.rich('stepShareHint', icons) : null,
    },
    android
      ? { text: t('stepInstallMenu'), hint: t('stepInstallMenuHint') }
      : { text: t('stepAddToHome'), hint: t('stepAddToHomeHint') },
    { text: t(android ? 'stepInstall' : 'stepAdd'), hint: null },
  ]

  return (
    <div className="flex flex-col gap-12">
      <InstallScene way={way} step={step} />
      <ol className="flex flex-col">
        {steps.map(({ text, hint }, index) => (
          <li key={index}>
            <Pressable
              aria-current={index === step ? 'step' : undefined}
              onClick={() => {
                setStopped(true)
                setShown(index)
              }}
              className="flex min-h-tap w-full items-start gap-12 py-8 text-left"
            >
              <span
                className={`fade-colors num flex size-28 shrink-0 items-center justify-center rounded-full text-label ${index === step ? 'bg-accent text-accent-ink' : 'bg-sunk text-ink-2'}`}
              >
                {index + 1}
              </span>
              <span className="flex min-w-0 flex-col gap-4 py-4">
                <span className="text-body text-ink">{text}</span>
                {hint !== null && <span className="text-label text-ink-2">{hint}</span>}
              </span>
            </Pressable>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** For a browser that cannot do it: the address, to be opened in one that can. */
function OpenElsewhere() {
  const t = useTranslations('install')
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')
  return (
    <div className="flex flex-col gap-12">
      <p className="select-text rounded-group bg-sunk p-16 text-center text-body font-semibold">
        {SITE_ADDRESS.replace('https://', '')}
      </p>
      <Button
        kind="main"
        onClick={() => {
          // Inside the tap, as Safari asks; a refusal is shown, not recorded.
          navigator.clipboard.writeText(SITE_ADDRESS).then(
            () => {
              setCopy('copied')
            },
            () => {
              setCopy('failed')
            },
          )
        }}
      >
        {t(copy)}
      </Button>
    </div>
  )
}

function Way() {
  const t = useTranslations('install')
  const state = useInstallState()
  const way = installWay(navigator)

  if (state === 'installed') return <p className="text-body text-ink-2">{t('installed')}</p>
  if (way === 'computer') {
    return (
      <div className="flex items-center gap-20">
        {/* A fixed picture of SITE_ADDRESS; a static export has no image optimizer. */}
        <picture className="shrink-0">
          <img
            src="/about/phone-qr.svg"
            alt={t('qrLabel')}
            width={140}
            height={140}
            className="rounded-ctl"
          />
        </picture>
        <p className="text-body text-ink-2">{t('leadComputer')}</p>
      </div>
    )
  }
  if (way === 'openSafari' || way === 'openChrome') {
    return (
      <>
        <p className="text-body text-ink-2">
          {t(way === 'openSafari' ? 'leadOpenSafari' : 'leadOpenChrome')}
        </p>
        <OpenElsewhere />
      </>
    )
  }
  if (state === 'ready' || state === 'asking') {
    return (
      <>
        <p className="text-body text-ink-2">{t('leadAndroid')}</p>
        <Button
          kind="main"
          disabled={state === 'asking'}
          onClick={() => {
            installPrompt.ask().catch((reason: unknown) => {
              reportError('unhandledrejection', reason)
            })
          }}
        >
          {t(state === 'asking' ? 'installing' : 'installNow')}
        </Button>
      </>
    )
  }
  return (
    <>
      <p className="text-body text-ink-2">{t(way === 'chromeMenu' ? 'leadAndroid' : 'leadIos')}</p>
      <Steps way={way} />
    </>
  )
}

/**
 * How to put the app on the home screen, for this device only (M7-40), and why
 * it is not in a store. Mounted while its sheet is open, so it can read the
 * browser as it renders.
 */
export function InstallGuide() {
  const t = useTranslations('install')
  const [whyOpen, setWhyOpen] = useState(false)
  return (
    <>
      <Way />
      <div className="border-t border-line">
        <Pressable
          aria-expanded={whyOpen}
          onClick={() => {
            setWhyOpen(!whyOpen)
          }}
          className="flex min-h-tap w-full items-center justify-between gap-12 text-left text-label text-ink-2"
        >
          {t('whyTitle')}
          <span className="text-ink-3">
            <Chevron direction="right" open={whyOpen} />
          </span>
        </Pressable>
        <Unfold open={whyOpen}>
          <p className="text-label text-ink-2">{t('whyText')}</p>
        </Unfold>
      </div>
    </>
  )
}
