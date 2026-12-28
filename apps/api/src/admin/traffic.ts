import { CloudWatchClient, GetMetricStatisticsCommand } from '@aws-sdk/client-cloudwatch'
import { adminConfig, type AdminOverview, toLocalDate } from '@gainframe/shared'

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS

interface HourCount {
  at: Date
  count: number
}

export interface Traffic {
  requests: HourCount[]
  errors: HourCount[]
}

export type ReadTraffic = (now: Date) => Promise<Traffic>

/** The hourly counts summed into the owner's days, a day without any as zero. */
export function trafficDays({ requests, errors }: Traffic, now: Date): AdminOverview['days'] {
  const dayOf = (instant: Date) => toLocalDate(instant.toISOString(), adminConfig.timeZone)
  const sumOn = (date: string, hours: HourCount[]) =>
    hours.filter(({ at }) => dayOf(at) === date).reduce((sum, { count }) => sum + count, 0)
  return Array.from({ length: adminConfig.trafficDays }, (_, index) => {
    const daysAgo = adminConfig.trafficDays - 1 - index
    const date = dayOf(new Date(now.getTime() - daysAgo * DAY_MS))
    return { date, requests: sumOn(date, requests), errors: sumOn(date, errors) }
  })
}

// Requests are the invocations of the functions behind `/api/*`; errors are the
// lines the alarm counts (infra/modules/monitoring). GetMetricStatistics is in
// CloudWatch's free tier, GetMetricData is not
// (https://aws.amazon.com/cloudwatch/pricing/). Hourly sums, because CloudWatch
// aligns daily ones to UTC; the 336 of 14 days fit one answer (1,440 at most).
export function cloudWatchTraffic(functions: string[], errorNamespace: string): ReadTraffic {
  const client = new CloudWatchClient({})
  const hourly = async (
    now: Date,
    metric: { Namespace: string; MetricName: string; FunctionName?: string },
  ): Promise<HourCount[]> => {
    const { FunctionName, ...name } = metric
    // On the hour, so that each count covers one clock hour.
    const hour = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS
    const { Datapoints = [] } = await client.send(
      new GetMetricStatisticsCommand({
        ...name,
        Dimensions:
          FunctionName === undefined ? [] : [{ Name: 'FunctionName', Value: FunctionName }],
        StartTime: new Date(hour - adminConfig.trafficDays * DAY_MS),
        EndTime: now,
        Period: HOUR_MS / 1000,
        Statistics: ['Sum'],
      }),
    )
    return Datapoints.flatMap(({ Timestamp, Sum }) =>
      Timestamp === undefined || Sum === undefined ? [] : [{ at: Timestamp, count: Sum }],
    )
  }
  return async (now) => {
    const [errors, ...requests] = await Promise.all([
      hourly(now, { Namespace: errorNamespace, MetricName: 'ErrorLines' }),
      ...functions.map((FunctionName) =>
        hourly(now, { Namespace: 'AWS/Lambda', MetricName: 'Invocations', FunctionName }),
      ),
    ])
    return { requests: requests.flat(), errors }
  }
}
