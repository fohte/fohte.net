import { describe, expect, it } from 'vitest'

import { isAffiliateLink } from '#lib/is-affiliate-link'

describe('isAffiliateLink', () => {
  it.each([
    'https://amazon.co.jp/dp/EXAMPLE?tag=fohte-22',
    'https://www.amazon.com/item?tag=associate-22',
    'https://store.amazon.co.jp/item?tag=&tag=fohte-22',
    'https://amzn.to/3M3eKM4',
    'https://amzn.to/3QrzTT5',
    'https://amzn.to/3S2lVY9',
    'https://amzn.to/3V4nwxq',
    'https://amzn.to/3Vf9Z62',
    'https://amzn.to/3WdoZ6l',
    'https://amzn.to/3Wg0t4s',
    'https://amzn.to/3XV0LyQ',
    'https://amzn.to/3ZTmxUM',
    'https://amzn.to/49ZmklU',
    'https://amzn.to/4cpoVW3',
    'https://amzn.to/4cy4Mho',
    'https://amzn.to/4dkFVOf',
    'https://amzn.to/4e6XW3r',
    'https://amzn.to/4efxvIN',
    'https://amzn.to/4eNv40u',
    'https://amzn.to/4eU91Fy',
  ])('recognizes affiliate URL %s', (href) => {
    expect(isAffiliateLink(href)).toBe(true)
  })

  it.each([
    'https://www.amazon.co.jp/dp/EXAMPLE',
    'https://amazon.com/item?tag=',
    'https://amazon.co.jp.attacker.example/item?tag=fohte-22',
    'https://example.com/item?tag=fohte-22',
    'https://amzn.to/not-verified',
    '/posts/example?tag=fohte-22',
    'not a URL',
  ])('rejects non-affiliate URL %s', (href) => {
    expect(isAffiliateLink(href)).toBe(false)
  })
})
