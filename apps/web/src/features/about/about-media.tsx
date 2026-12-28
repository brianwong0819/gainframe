'use client'

import { useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

import { Pressable } from '@/ui/pressable'

import sizes from './media-sizes.json'

// The intro page's pictures of the sample (M7-02, M7-07), each in the light
// or dark version that follows the system colour scheme: the cards a story is
// about, cut from their screens by scripts/about-shots.ts (stills) and
// scripts/demo-clips.ts (clips), at the sizes those scripts record.

const DARK = '(prefers-color-scheme: dark)'

const table: Readonly<Record<string, readonly number[]>> = sizes

function sizeOf(key: string): [number, number] {
  const [width = 390, height = 844] = table[key] ?? []
  return [width, height]
}

/** A still of one card. */
export function AboutShot({
  name,
  locale,
  label,
}: {
  name: string
  locale: string
  label: string
}) {
  const [width, height] = sizeOf(`${name}-${locale}`)
  return (
    <picture>
      <source media={DARK} srcSet={`/about/${name}-${locale}-dark.jpg`} />
      {/* A static export has no image optimizer; the files are cut at 2x. */}
      <img
        src={`/about/${name}-${locale}-light.jpg`}
        alt={label}
        width={width}
        height={height}
        loading="lazy"
        className="about-media"
      />
    </picture>
  )
}

/**
 * A short silent clip that plays while at least half of it is on screen and
 * pauses once it leaves. It plays over its poster, a picture that holds its
 * place until the video loads. Under Reduce Motion it waits on its poster
 * with the player's controls instead.
 */
export function AboutClip({
  name,
  locale,
  label,
}: {
  name: string
  locale: string
  label: string
}) {
  const video = useRef<HTMLVideoElement>(null)
  const reduce = useReducedMotion() === true
  const [width, height] = sizeOf(`clip-${name}-${locale}`)
  const base = `/about/clip-${name}-${locale}`

  useEffect(() => {
    const element = video.current
    if (element === null || reduce) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting === true) {
          // A browser may refuse to play (Low Power Mode); the poster stays.
          element.play().catch(() => undefined)
        } else {
          element.pause()
        }
      },
      { threshold: 0.5 },
    )
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [reduce, base])

  return (
    <div className="about-clip">
      <picture>
        <source media={DARK} srcSet={`${base}-dark.jpg`} />
        <img
          src={`${base}-light.jpg`}
          alt=""
          width={width}
          height={height}
          loading="lazy"
          className="about-media"
        />
      </picture>
      {/* A video keeps the file it first chose when its sources change, and
          the page switches from the prerendered language once it hydrates:
          another language gets a new element. */}
      <video
        key={base}
        ref={video}
        aria-label={label}
        muted
        loop
        playsInline
        preload="metadata"
        controls={reduce}
        className="about-media"
      >
        <source media={DARK} src={`${base}-dark.mp4`} type="video/mp4" />
        <source src={`${base}-light.mp4`} type="video/mp4" />
      </video>
    </div>
  )
}

/**
 * The intro film (M7-24), one version for every language and colour scheme.
 * It gets its file only on the tap that plays it: WebKit downloads a film that
 * is in the page even under `preload="none"`. Play starts inside the tap, as
 * Safari asks of a film with sound. The button is positioned because WebKit
 * otherwise paints a video above it and takes the tap (L-111).
 */
export function AboutFilm({ label, playLabel }: { label: string; playLabel: string }) {
  const video = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)

  function play() {
    const element = video.current
    if (element === null) return
    element.src = '/about/film.mp4'
    // A browser may still refuse to play; its own controls are there by then.
    element.play().catch(() => undefined)
    setStarted(true)
    element.focus({ preventScroll: true })
  }

  return (
    <div className="about-clip">
      <video
        ref={video}
        aria-label={label}
        tabIndex={-1}
        controls={started}
        playsInline
        poster="/about/film.jpg"
        width={1920}
        height={1080}
        className="about-media"
      />
      {!started && (
        <Pressable
          aria-label={playLabel}
          onClick={play}
          className="relative flex items-end justify-start p-12"
        >
          <span className="rounded-full bg-accent p-12 text-accent-ink">
            <svg viewBox="0 0 24 24" className="size-20" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </Pressable>
      )}
    </div>
  )
}
