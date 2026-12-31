import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { CardLink } from '#components/mdx/CardLink.tsx'
import { Link } from '#components/mdx/Link.tsx'

vi.mock('#data/ogp.json', () => ({
  default: {
    'https://www.amazon.co.jp/dp/EXAMPLE?tag=example-22': {
      title: 'Example product',
      description: null,
      image: null,
    },
    'https://www.amazon.co.jp/dp/PLAIN': {
      title: 'Plain product',
      description: null,
      image: null,
    },
  },
}))

describe('affiliate link rendering', () => {
  it('adds sponsored to Amazon Markdown links and retains the external rel values', () => {
    expect(
      renderToStaticMarkup(
        <Link href="https://www.amazon.co.jp/dp/EXAMPLE?tag=example-22">
          Amazon
        </Link>,
      ),
    ).toBe(
      '<a href="https://www.amazon.co.jp/dp/EXAMPLE?tag=example-22" class="break-all text-[var(--primary)] no-underline hover:underline" target="_blank" rel="noopener noreferrer sponsored">Amazon</a>',
    )
  })

  it('does not add sponsored to non-affiliate Markdown links', () => {
    expect(
      renderToStaticMarkup(
        <Link href="https://www.amazon.co.jp/dp/PLAIN">Amazon</Link>,
      ),
    ).toBe(
      '<a href="https://www.amazon.co.jp/dp/PLAIN" class="break-all text-[var(--primary)] no-underline hover:underline" target="_blank" rel="noopener noreferrer">Amazon</a>',
    )
  })

  it('adds sponsored to affiliate CardLinks', () => {
    expect(
      renderToStaticMarkup(
        <CardLink href="https://www.amazon.co.jp/dp/EXAMPLE?tag=example-22" />,
      ),
    ).toBe(
      '<a href="https://www.amazon.co.jp/dp/EXAMPLE?tag=example-22" class="my-4 flex items-center justify-center gap-6 overflow-hidden border border-[var(--color-border)] px-4 py-4 no-underline transition-colors hover:border-[var(--muted-foreground)]" rel="sponsored"><div class="flex-1"><p class="font-[family-name:var(--font-mono-ui)] text-[15px] font-bold">Example product</p><p class="text-sm text-[var(--muted-foreground)]">www.amazon.co.jp</p></div></a>',
    )
  })

  it('leaves non-affiliate CardLinks without rel', () => {
    expect(
      renderToStaticMarkup(
        <CardLink href="https://www.amazon.co.jp/dp/PLAIN" />,
      ),
    ).toBe(
      '<a href="https://www.amazon.co.jp/dp/PLAIN" class="my-4 flex items-center justify-center gap-6 overflow-hidden border border-[var(--color-border)] px-4 py-4 no-underline transition-colors hover:border-[var(--muted-foreground)]"><div class="flex-1"><p class="font-[family-name:var(--font-mono-ui)] text-[15px] font-bold">Plain product</p><p class="text-sm text-[var(--muted-foreground)]">www.amazon.co.jp</p></div></a>',
    )
  })
})
