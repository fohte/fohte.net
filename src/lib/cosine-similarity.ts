import { err, ok, type Result } from 'neverthrow'

/**
 * Compute cosine similarity between two vectors of equal length.
 *
 * Returns 0 when either vector is a zero vector (all components are 0)
 * to avoid division by zero.
 */
export function cosineSimilarity(
  a: number[],
  b: number[],
): Result<number, Error> {
  if (a.length !== b.length) {
    return err(
      new Error(
        `Vectors must have the same length (got ${String(a.length)} and ${String(b.length)})`,
      ),
    )
  }

  let dot = 0
  let normA = 0
  let normB = 0

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }

  if (normA === 0 || normB === 0) {
    return ok(0)
  }

  return ok(dot / (Math.sqrt(normA) * Math.sqrt(normB)))
}
