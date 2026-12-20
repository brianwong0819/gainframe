'use client'

import { useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'

// The intro page's pictures of the sample (M7-02, M7-07), each in the light
// or dark version that follows the system colour scheme. Clips come from
// scripts/demo-clips.ts and screenshots from scripts/about-shots.ts.

const DARK = '(prefers-color-scheme: dark)'

/** A screenshot at 390×844, sized for a 2x screen (a static export has no image optimizer). */
export function AboutShot({
  name,
  locale,
  label,
}: {
  name: string
  locale: string
  label: string
}) {
  return (
    <picture>
      <source media={DARK} srcSet={`/about/${name}-${locale}-dark.jpg`} />
      <img
        src={`/about/${name}-${locale}-light.jpg`}
        alt={label}
        width={390}
        height={844}
        loading="lazy"
        className="about-shot"
      />
    </picture>
  )
}

/**
 * A short silent clip that plays while at least half of it is on screen and
 * pauses once it leaves. Under Reduce Motion it waits on its poster with the
 * player's controls instead.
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
  }, [reduce])

  const base = `/about/clip-${name}-${locale}`
  // The first frame waits under the video as a picture, so the colour scheme
  // picks it without script and nothing shifts before the clip loads.
  return (
    <div className="about-clip">
      <picture>
        <source media={DARK} srcSet={`${base}-dark.jpg`} />
        <img src={`${base}-light.jpg`} alt="" width={390} height={844} className="about-shot" />
      </picture>
      <video
        ref={video}
        aria-label={label}
        muted
        loop
        playsInline
        preload="metadata"
        controls={reduce}
      >
        <source media={DARK} src={`${base}-dark.mp4`} type="video/mp4" />
        <source src={`${base}-light.mp4`} type="video/mp4" />
      </video>
    </div>
  )
}
