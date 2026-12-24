import type { Loader } from 'astro/loaders'
import { z } from 'astro/zod'

import {
  loadRelatedPosts,
  RelatedPostsLoaderError,
} from '#lib/load-related-posts'

export interface RelatedPostsLoaderOptions {
  maxRelatedPosts?: number
  postsDir?: string
  embeddingsDir?: string
}

const relatedPostsSchema = z.object({
  slug: z.string(),
  relatedSlugs: z.array(
    z.object({
      slug: z.string(),
      score: z.number(),
    }),
  ),
})

export function relatedPostsLoader(
  options?: RelatedPostsLoaderOptions,
): Loader {
  const maxRelatedPosts = options?.maxRelatedPosts ?? 5
  const postsDir = options?.postsDir ?? './src/content/posts'
  const embeddingsDir = options?.embeddingsDir

  return {
    name: 'related-posts-loader',
    load: async (context) => {
      const { store, logger } = context

      const loadResult = await loadRelatedPosts(
        { postsDir, embeddingsDir, maxRelatedPosts },
        logger,
      )

      if (loadResult.isErr()) {
        // Astro's Loader API signals a fatal load failure only by throwing —
        // there is no Result-based contract to propagate to here.
        // eslint-disable-next-line no-restricted-syntax -- interop boundary with Astro's Loader API
        throw new RelatedPostsLoaderError(
          'failed to load related posts',
          loadResult.error,
        )
      }
      const result = loadResult.value

      // Store results in Content Store
      store.clear()
      for (const [slug, relatedSlugs] of Object.entries(
        result.relatedPostsMap,
      )) {
        const rawData = { slug, relatedSlugs }
        const data = await context.parseData({ id: slug, data: rawData })
        const digest = context.generateDigest(data)
        store.set({ id: slug, data, digest })
      }

      const parts = [
        `${String(result.totalPosts)} posts processed`,
        `${String(result.cacheHits)} cache hits`,
        `${String(result.apiCalls)} API calls`,
      ]
      if (result.skippedPosts > 0) {
        parts.push(`${String(result.skippedPosts)} skipped`)
      }
      logger.info(
        `Completed in ${String(result.elapsedMs)}ms: ${parts.join(', ')}`,
      )
    },
    schema: relatedPostsSchema,
  }
}
