import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'

import { err, ok, type Result } from 'neverthrow'

import { BoundaryError } from '#errors'
import { getOrCreateEmbedding } from '#lib/embedding-cache'
import { EMBEDDING_MODEL } from '#lib/embedding-constants'
import {
  computeContentHash,
  extractTextFromFile,
} from '#lib/mdx-text-extractor'
import {
  findRelatedPosts,
  type PostEmbedding,
  type ScoredSlug,
} from '#lib/related-posts'

export interface LoadResult {
  relatedPostsMap: Record<string, ScoredSlug[]>
  totalPosts: number
  cacheHits: number
  apiCalls: number
  skippedPosts: number
  elapsedMs: number
}

export interface Logger {
  info: (message: string) => void
  warn: (message: string) => void
}

export class RelatedPostsLoaderError extends BoundaryError {}

/**
 * Compute related posts for every `.mdx` file directly under `postsDir`.
 *
 * A post whose embedding cannot be generated is logged and counted in
 * `skippedPosts`. Returns an error if a subdirectory of `postsDir` contains
 * `.mdx` files; filesystem failures reject the promise.
 */
export async function loadRelatedPosts(
  options: {
    postsDir: string
    embeddingsDir?: string
    maxRelatedPosts: number
  },
  logger: Logger,
): Promise<Result<LoadResult, Error>> {
  const startTime = performance.now()

  // Read MDX files from filesystem (loader execution order is not guaranteed)
  // Only flat directory structure is supported — subdirectories require
  // embedding cache changes to handle slugs with path separators.
  const resolvedPostsDir = path.resolve(options.postsDir)
  const entries = await readdir(resolvedPostsDir)

  // Fail loudly if subdirectories contain MDX files, so the developer
  // knows to extend the loader and embedding cache for nested paths.
  for (const entry of entries) {
    const entryPath = path.join(resolvedPostsDir, entry)
    const entryStat = await stat(entryPath)
    if (entryStat.isDirectory()) {
      const subFiles = await readdir(entryPath)
      const hasMdx = subFiles.some((f) => f.endsWith('.mdx'))
      if (hasMdx) {
        return err(
          new Error(
            `MDX files found in subdirectory "${entry}" of postsDir. ` +
              'The related posts loader only supports a flat directory structure. ' +
              'To add subdirectory support, update the loader and embedding cache module.',
          ),
        )
      }
    }
  }

  const mdxFiles = entries.filter((f) => f.endsWith('.mdx'))

  logger.info(`Found ${String(mdxFiles.length)} MDX files`)

  // Extract text and compute embeddings for each post
  const postEmbeddings: PostEmbedding[] = []
  let cacheHits = 0
  let apiCalls = 0
  let skippedPosts = 0

  for (const file of mdxFiles) {
    const slug = path.basename(file, '.mdx')
    const filePath = path.join(resolvedPostsDir, file)

    const extracted = await extractTextFromFile(filePath)
    const text = `${extracted.title}\n\n${extracted.body}`
    const cacheKey = computeContentHash(text, EMBEDDING_MODEL)

    // Track whether generate callback was invoked (cache miss)
    const callTracker = { called: false }
    const vectorResult = await getOrCreateEmbedding(
      slug,
      cacheKey,
      async () => {
        callTracker.called = true
        // Dynamic import to avoid voyageai SDK resolution at astro sync time
        const { generateEmbedding } = await import('#lib/voyage-embeddings')
        const result = await generateEmbedding(text)
        return result.andThen((embedding) =>
          embedding == null
            ? err(
                new Error(
                  `Failed to generate embedding for "${slug}": API key not configured`,
                ),
              )
            : ok(embedding.vector),
        )
      },
      options.embeddingsDir,
    )

    if (vectorResult.isErr()) {
      // Graceful degradation: skip posts that fail embedding generation
      logger.warn(`Skipping "${slug}": ${vectorResult.error.message}`)
      skippedPosts++
      continue
    }

    if (callTracker.called) {
      apiCalls++
    } else {
      cacheHits++
    }

    postEmbeddings.push({ slug, vector: vectorResult.value })
  }

  // Compute related posts via cosine similarity
  const relatedPostsMap = findRelatedPosts(
    postEmbeddings,
    options.maxRelatedPosts,
  )

  const elapsedMs = Math.round(performance.now() - startTime)

  return ok({
    relatedPostsMap,
    totalPosts: postEmbeddings.length,
    cacheHits,
    apiCalls,
    skippedPosts,
    elapsedMs,
  })
}
