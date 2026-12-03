import { describe, expect, it } from 'vitest'

import { notificationSubscriptionSchema } from './notification.ts'

const subscription = {
  endpoint: 'https://web.push.apple.com/QGuQyavXutnMH',
  keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) },
  appUrl: 'https://d1example.cloudfront.net/',
}

const accepts = (change: Partial<typeof subscription>) =>
  notificationSubscriptionSchema.safeParse({ ...subscription, ...change }).success

describe('notificationSubscriptionSchema', () => {
  it.each([
    'https://web.push.apple.com/abc',
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-sg2p.notify.windows.com/w/?token=abc',
  ])('accepts the push service endpoint %s', (endpoint) => {
    expect(accepts({ endpoint })).toBe(true)
  })

  it.each([
    'http://web.push.apple.com/abc',
    'https://evilpush.apple.com/abc',
    'https://web.push.apple.com.example.com/abc',
    'https://169.254.169.254/latest/meta-data',
    'https://localhost/abc',
  ])('refuses the endpoint %s', (endpoint) => {
    expect(accepts({ endpoint })).toBe(false)
  })

  it.each(['https://d1example.cloudfront.net/', 'http://localhost:3000/'])(
    'accepts the app address %s',
    (appUrl) => {
      expect(accepts({ appUrl })).toBe(true)
    },
  )

  it.each(['https://d1example.cloudfront.net', 'https://a.test/settings', 'http://a.test/'])(
    'refuses the app address %s',
    (appUrl) => {
      expect(accepts({ appUrl })).toBe(false)
    },
  )

  it('refuses device keys of the wrong length or alphabet', () => {
    expect(accepts({ keys: { ...subscription.keys, auth: 'A'.repeat(21) } })).toBe(false)
    expect(accepts({ keys: { ...subscription.keys, p256dh: `${'B'.repeat(86)}=` } })).toBe(false)
  })
})
