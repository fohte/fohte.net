import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { RelatedPostsLoaderError } from '#lib/load-related-posts'
import { relatedPostsLoader } from '#lib/related-posts-loader'

describe('relatedPostsLoader', () => {
  it('returns the correct loader name', () => {
    const loader = relatedPostsLoader()
    expect(loader.name).toBe('related-posts-loader')
  })

  it('exposes the schema', () => {
    const loader = relatedPostsLoader()
    expect(loader).toHaveProperty('schema')
  })

  it('throws RelatedPostsLoaderError when loadRelatedPosts fails', async () => {
    const tmpDir = await mkdtemp(
      path.join(tmpdir(), 'related-posts-loader-test-'),
    )
    const postsDir = path.join(tmpDir, 'posts')
    const subDir = path.join(postsDir, 'blog')
    await mkdir(subDir, { recursive: true })
    await writeFile(
      path.join(subDir, 'nested-post.mdx'),
      '---\ntitle: "Nested"\ndate: 2024-01-01\n---\n\nContent\n',
    )

    const loader = relatedPostsLoader({ postsDir })
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- only `logger` is read before the failure branch returns
    const context = {
      logger: { info: () => {}, warn: () => {} },
    } as unknown as Parameters<typeof loader.load>[0]

    await expect(loader.load(context)).rejects.toThrow(RelatedPostsLoaderError)

    await rm(tmpDir, { recursive: true, force: true })
  })
})
