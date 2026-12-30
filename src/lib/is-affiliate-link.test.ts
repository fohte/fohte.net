import { describe, expect, it } from 'vitest'

import { isAffiliateLink } from '#lib/is-affiliate-link'

const contentFiles = import.meta.glob<string>('../content/**/*.{md,mdx}', {
  eager: true,
  query: '?raw',
  import: 'default',
})

const shortLinksInContent = [
  ...new Set(
    Object.values(contentFiles).flatMap((content) =>
      Array.from(
        content.matchAll(/https:\/\/amzn\.to\/[A-Za-z0-9]+/g),
        ([href]) => href,
      ),
    ),
  ),
]

describe('isAffiliateLink', () => {
  it.each([
    'https://amazon.co.jp/dp/EXAMPLE?tag=fohte-22',
    'https://www.amazon.com/item?tag=associate-22',
    'https://store.amazon.co.jp/item?tag=&tag=fohte-22',
  ])('recognizes affiliate URL %s', (href) => {
    expect(isAffiliateLink(href)).toBe(true)
  })

  it('finds all 17 short links used in article content', () => {
    expect(shortLinksInContent.length).toBe(17)
  })

  it.each(shortLinksInContent)('recognizes article short link %s', (href) => {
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
