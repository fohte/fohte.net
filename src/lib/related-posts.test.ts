import { describe, expect, it } from 'vitest'

import { findRelatedPosts, type PostEmbedding } from '#lib/related-posts'

describe('findRelatedPosts', () => {
  function makePost(slug: string, vector: number[]): PostEmbedding {
    return { slug, vector }
  }

  it('excludes the post itself from its related posts', () => {
    const posts = [makePost('a', [1, 0]), makePost('b', [1, 0])]

    const result = findRelatedPosts(posts)

    expect(result.a.every((r) => r.slug !== 'a')).toBe(true)
  })

  it('returns posts sorted by descending similarity', () => {
    const posts = [
      makePost('target', [1, 0, 0]),
      makePost('closest', [0.9, 0.1, 0]),
      makePost('mid', [0.5, 0.5, 0]),
      makePost('far', [0, 0, 1]),
    ]

    const result = findRelatedPosts(posts)

    expect(result.target.map((r) => r.slug)).toEqual(['closest', 'mid', 'far'])
    expect(result.target[0].score).toBeGreaterThan(result.target[1].score)
    expect(result.target[1].score).toBeGreaterThan(result.target[2].score)
  })

  it('limits results to maxRelatedPosts', () => {
    const posts = [
      makePost('target', [1, 0]),
      makePost('a', [0.9, 0.1]),
      makePost('b', [0.8, 0.2]),
      makePost('c', [0.7, 0.3]),
      makePost('d', [0.6, 0.4]),
    ]

    const result = findRelatedPosts(posts, 2)

    expect(result.target).toHaveLength(2)
    expect(result.target[0].slug).toBe('a')
    expect(result.target[1].slug).toBe('b')
  })

  it('returns an empty object for empty input', () => {
    const result = findRelatedPosts([])
    expect(Object.keys(result)).toHaveLength(0)
  })

  it('returns an empty related list for a single post', () => {
    const posts = [makePost('only', [1, 0])]
    const result = findRelatedPosts(posts)
    expect(result.only).toEqual([])
  })
})
