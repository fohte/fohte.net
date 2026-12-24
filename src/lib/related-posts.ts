import { cosineSimilarity } from '#lib/cosine-similarity'

export interface ScoredSlug {
  slug: string
  score: number
}

export interface PostEmbedding {
  slug: string
  vector: number[]
}

/**
 * Find the top-N most similar posts for each post based on cosine similarity.
 *
 * Each post is excluded from its own related list. Results are sorted by
 * descending similarity score.
 */
export function findRelatedPosts(
  posts: PostEmbedding[],
  maxRelatedPosts: number = 5,
): Record<string, ScoredSlug[]> {
  const result: Record<string, ScoredSlug[]> = {}

  for (const post of posts) {
    const scores: ScoredSlug[] = []

    for (const other of posts) {
      if (other.slug === post.slug) {
        continue
      }

      // Every cached or generated embedding has the same length
      const score = cosineSimilarity(post.vector, other.vector).unwrapOr(0)

      scores.push({ slug: other.slug, score })
    }

    scores.sort((a, b) => b.score - a.score)

    result[post.slug] = scores.slice(0, maxRelatedPosts)
  }

  return result
}
