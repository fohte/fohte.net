import { describe, expect, it } from 'vitest'

import { isAffiliateLink } from '#lib/is-affiliate-link'

describe('isAffiliateLink', () => {
  it.each([
    'https://amazon.co.jp/dp/EXAMPLE?tag=example-22',
    'https://www.amazon.com/item?tag=associate-22',
    'https://www.amazon.co.jp/dp/EXAMPLE?&linkCode=ll1&tag=example-22&language=ja_JP',
    'https://amzn.to/3M3eKM4',
  ])('recognizes affiliate URL %s', (href) => {
    expect(isAffiliateLink(href)).toBe(true)
  })

  it.each([
    'https://www.amazon.co.jp/dp/EXAMPLE',
    'https://amazon.com/item?tag=',
    'https://amazon.co.jp.attacker.example/item?tag=example-22',
    'https://example.com/item?tag=example-22',
    'https://amzn.to/not-verified',
    '/posts/example?tag=example-22',
    'not a URL',
  ])('rejects non-affiliate URL %s', (href) => {
    expect(isAffiliateLink(href)).toBe(false)
  })
})
