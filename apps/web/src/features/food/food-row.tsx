import { useLocale, useTranslations } from 'next-intl'

import { keepTogether } from '@/i18n/keep-together'
import { Pressable } from '@/ui/pressable'
import { RollingNumber } from '@/ui/rolling-number'

import type { NewFood } from './new-food-sheet'

function Sign({ plus }: { plus: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="size-16 fill-none stroke-current"
      strokeWidth={1.75}
      strokeLinecap="round"
    >
      <path d={plus ? 'M6 12h12M12 6v12' : 'M6 12h12'} />
    </svg>
  )
}

// One food of the manual screen's lists: its portion, chosen with plus and minus.
// A tap on the food itself asks how much of it was eaten.
export function FoodRow({
  food,
  count,
  edited,
  onMeasure,
  onChange,
}: {
  // One portion, and `count` how many of it are chosen.
  food: NewFood
  count: number
  // The user's edit of a food table entry.
  edited: boolean
  onMeasure: () => void
  onChange: (delta: 1 | -1) => void
}) {
  const t = useTranslations('manual')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const figures = {
    grams: whole.format(food.grams),
    protein: whole.format(food.proteinG),
    kcal: whole.format(food.kcal),
  }
  const portion =
    food.serving === undefined
      ? t('portion', figures)
      : t('servingPortion', { ...figures, serving: food.serving })
  return (
    <li className="flex items-center justify-between gap-8 py-8">
      <Pressable
        aria-label={t('amount', { name: food.name, portion })}
        onClick={onMeasure}
        className="tap-area flex min-w-0 flex-1 flex-col items-start text-left"
      >
        <span className="flex max-w-full items-center gap-8">
          <span className="line-clamp-2 min-w-0 text-body text-ink">{food.name}</span>
          {edited && <span className="shrink-0 text-label text-ink-3">{t('edited')}</span>}
        </span>
        <span className="text-label break-keep text-ink-3">{keepTogether(portion)}</span>
      </Pressable>
      {/* The minus and the count keep their room before the first tap, so
          that tap does not narrow the text and grow the row. */}
      <span className="-mr-4 flex shrink-0 items-center">
        {count > 0 ? (
          <>
            <Pressable
              aria-label={t('less', { name: food.name })}
              onClick={() => {
                onChange(-1)
              }}
              className="animate-appear p-4 text-ink"
            >
              <span className="flex size-40 items-center justify-center rounded-full bg-sunk">
                <Sign plus={false} />
              </span>
            </Pressable>
            <span className="sr-only" aria-live="polite">
              {count}
            </span>
            <span
              aria-hidden
              className="num flex w-16 animate-appear justify-center text-body text-ink"
            >
              <RollingNumber value={String(count)} />
            </span>
          </>
        ) : (
          <span aria-hidden className="flex">
            <span className="p-4">
              <span className="block size-40" />
            </span>
            <span className="w-16" />
          </span>
        )}
        <Pressable
          aria-label={t('more', { name: food.name })}
          onClick={() => {
            onChange(1)
          }}
          className="p-4 text-ink"
        >
          <span className="flex size-40 items-center justify-center rounded-full bg-sunk">
            <Sign plus />
          </span>
        </Pressable>
      </span>
    </li>
  )
}
