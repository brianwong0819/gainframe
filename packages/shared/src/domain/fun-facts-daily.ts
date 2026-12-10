import { domainConfig, funFactReferences } from '../config.ts'
import { bar, type FunTemplate, mean, round, units } from './fun-fact-kit.ts'

const config = domainConfig.funFacts
const refs = funFactReferences

type Period = 'morning' | 'afternoon' | 'evening'
const periodOf = (hour: number): Period =>
  hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
const clock = (hour: number) => ({
  hour: Math.floor(hour),
  minute: Math.floor((hour % 1) * 60 + 1e-6),
})

export const time: FunTemplate[] = [
  {
    id: 'hoursTrained',
    group: 'time',
    uses: [],
    fact: ({ hours, restHours }) =>
      hours < 5 || restHours > hours
        ? null
        : {
            values: { hours: round(hours), restHours: round(restHours) },
            graphic: units(hours - restHours, 'tall', restHours),
          },
  },
  {
    id: 'restFootball',
    group: 'time',
    uses: ['footballMatchMin'],
    fact: ({ restHours }) => {
      const matches = (restHours * 60) / refs.footballMatchMin.value
      return matches < 1
        ? null
        : {
            values: { hours: round(restHours, 1), matches: round(matches, 1) },
            graphic: units(matches, 'wide'),
          }
    },
  },
  {
    id: 'shareOfTime',
    group: 'time',
    uses: [],
    fact: ({ hours, journey }) =>
      journey.day < 14 || hours <= 0
        ? null
        : {
            values: {
              hours: round(hours),
              days: journey.day,
              percent: round((hours / (journey.day * 24)) * 100, 1),
            },
            graphic: {
              kind: 'bars',
              rows: [
                bar('trained', round(hours), 'hours', true),
                bar('sinceDayOne', journey.day * 24, 'hours', false),
              ],
            },
          },
  },
  {
    id: 'startHabit',
    group: 'time',
    uses: [],
    fact: ({ starts }) => {
      if (starts.length < config.habitMinWorkouts) return null
      const groups = Map.groupBy(starts, periodOf)
      const top = [...groups].find(([, hours]) => hours.length / starts.length >= config.habitShare)
      if (top === undefined) return null
      return {
        values: { period: top[0], count: top[1].length, total: starts.length },
        graphic: { kind: 'day', hours: starts },
      }
    },
  },
  {
    id: 'earliestStart',
    group: 'time',
    uses: [],
    fact: ({ starts }) => {
      const earliest = Math.min(...starts)
      return starts.length < 5 || earliest >= 9
        ? null
        : { values: clock(earliest), graphic: { kind: 'day', hours: starts } }
    },
  },
  {
    id: 'latestStart',
    group: 'time',
    uses: [],
    fact: ({ starts }) => {
      const latest = Math.max(...starts)
      return starts.length < 5 || latest < 20
        ? null
        : { values: clock(latest), graphic: { kind: 'day', hours: starts } }
    },
  },
  {
    id: 'longestSession',
    group: 'time',
    uses: [],
    fact: ({ entries }) => {
      const minutes = entries.flatMap(({ summary, workout }) =>
        summary.durationS === null
          ? []
          : [{ minutes: summary.durationS / 60, date: workout.localDate }],
      )
      const longest = minutes.toSorted((a, b) => b.minutes - a.minutes)[0]
      const average = mean(minutes.map((each) => each.minutes))
      if (minutes.length < 3 || longest === undefined || average === null) return null
      return {
        values: { minutes: round(longest.minutes), date: longest.date, average: round(average) },
        graphic: {
          kind: 'bars',
          rows: [
            bar('longest', round(longest.minutes), 'minutes', true),
            bar('average', round(average), 'minutes', false),
          ],
        },
      }
    },
  },
]
