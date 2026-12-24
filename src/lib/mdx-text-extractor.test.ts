import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
  computeContentHash,
  extractTextFromFile,
} from '#lib/mdx-text-extractor'

let tmpDir: string

beforeAll(async () => {
  tmpDir = await mkdtemp(path.join(tmpdir(), 'mdx-text-extractor-test-'))
})

afterAll(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

async function extract(content: string) {
  const filePath = path.join(tmpDir, 'post.mdx')
  await writeFile(filePath, content)
  return extractTextFromFile(filePath)
}

async function extractBody(markdown: string) {
  return (await extract(markdown)).body
}

describe('extractTextFromFile body', () => {
  it('removes heading markers', async () => {
    expect(await extractBody('## Hello World')).toBe('Hello World')
  })

  it('removes bold and italic markers', async () => {
    expect(await extractBody('**bold** and *italic*')).toBe('bold and italic')
  })

  it('converts links to plain text', async () => {
    expect(await extractBody('[click here](https://example.com)')).toBe(
      'click here',
    )
  })

  it('removes images', async () => {
    expect(await extractBody('![alt text](image.png)')).toBe('')
  })

  it('removes inline code', async () => {
    expect(await extractBody('use `git push` to deploy')).toBe('use  to deploy')
  })

  it('removes fenced code blocks', async () => {
    const input = `before

\`\`\`js
const x = 1
\`\`\`

after`
    expect(await extractBody(input)).toBe('before\n\nafter')
  })

  it('removes self-closing JSX components', async () => {
    expect(await extractBody('<CardLink href="https://example.com" />')).toBe(
      '',
    )
  })

  it('preserves text children of JSX components', async () => {
    expect(await extractBody('<Kbd>Ctrl</Kbd> + <Kbd>C</Kbd>')).toBe('Ctrl + C')
  })

  it('removes import/export statements', async () => {
    const input = `import { Foo } from './foo'

Hello world.`
    expect(await extractBody(input)).toBe('Hello world.')
  })

  it('removes footnote references', async () => {
    const input = `Some text[^1] here.

[^1]: This is a footnote.`
    expect(await extractBody(input)).toBe(
      'Some text here.\n\nThis is a footnote.',
    )
  })

  it('removes horizontal rules', async () => {
    const input = `before\n\n---\n\nafter`
    expect(await extractBody(input)).toBe('before\n\nafter')
  })
})

describe('extractTextFromFile', () => {
  it('extracts title from frontmatter and strips body', async () => {
    const mdx = `---
title: 'My Post Title'
date: '2024-01-01'
tags: [test]
---

## Introduction

This is **bold** text with a [link](https://example.com).
`
    const result = await extract(mdx)
    expect(result.title).toBe('My Post Title')
    expect(result.body).toBe('Introduction\n\nThis is bold text with a link.')
  })

  it('handles MDX without frontmatter title', async () => {
    const mdx = `---
date: '2024-01-01'
---

Hello world.
`
    const result = await extract(mdx)
    expect(result.title).toBe('')
    expect(result.body).toBe('Hello world.')
  })

  it('removes all frontmatter fields from body', async () => {
    const mdx = `---
title: 'Test'
date: '2024-01-01'
description: 'A description'
tags: [a, b]
imagePath: '/img.png'
---

Body content here.
`
    const result = await extract(mdx)
    expect(result.body).not.toContain('description')
    expect(result.body).not.toContain('imagePath')
    expect(result.body).toBe('Body content here.')
  })

  it('handles Japanese content', async () => {
    const mdx = `---
title: 'ブログ始めました'
date: '2024-01-01'
---

これは**テスト**です。
`
    const result = await extract(mdx)
    expect(result.title).toBe('ブログ始めました')
    expect(result.body).toBe('これはテストです。')
  })
})

describe('computeContentHash', () => {
  it('produces a cache key in model:hash format', () => {
    const hash = computeContentHash('hello world')
    expect(hash).toMatch(/^voyage-4:[a-f0-9]{64}$/)
  })

  it('returns the same hash for the same content', () => {
    const a = computeContentHash('identical content')
    const b = computeContentHash('identical content')
    expect(a).toBe(b)
  })

  it('returns different hashes for different content', () => {
    const a = computeContentHash('content A')
    const b = computeContentHash('content B')
    expect(a).not.toBe(b)
  })

  it('uses a custom model name in the cache key', () => {
    const hash = computeContentHash('test', 'voyage-3')
    expect(hash).toMatch(/^voyage-3:[a-f0-9]{64}$/)
  })

  it('changes when model name changes even with same content', () => {
    const a = computeContentHash('same content', 'voyage-4')
    const b = computeContentHash('same content', 'voyage-3')
    expect(a).not.toBe(b)
  })
})
