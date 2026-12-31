import { execFileSync } from 'node:child_process'

import matter from 'gray-matter'
import { describe, expect, it } from 'vitest'

function formatExport(source: string) {
  const formatted = execFileSync(
    'pnpm',
    [
      'exec',
      'prettier',
      '--stdin-filepath',
      'src/content/posts/2030-07-11-example-post.mdx',
    ],
    {
      encoding: 'utf8',
      input: source,
    },
  )
  const parsedTitle: unknown = matter(formatted).data.title

  return {
    formatted,
    title: typeof parsedTitle === 'string' ? parsedTitle : undefined,
  }
}

describe('published post formatting', () => {
  it('preserves Blog Writer exports and their frontmatter values', () => {
    const title = `A 'quoted' "title" with \\ backslash`
    const source = `---
title: ${JSON.stringify(title)}
date: "2030-07-11"
---

See [the example](https://example.invalid/?a=one\\&b=two).

| 項目 | 説明    |
| -- | ----- |
| 架空 | 日本語の表 |
`

    expect(formatExport(source)).toEqual({
      formatted: source,
      title,
    })
  })
})
