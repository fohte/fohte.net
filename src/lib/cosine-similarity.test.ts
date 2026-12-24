import { err } from 'neverthrow'
import { describe, expect, it } from 'vitest'

import { cosineSimilarity } from '#lib/cosine-similarity'

describe('cosineSimilarity', () => {
  it('returns 1 for identical unit vectors', () => {
    const v = [1, 0, 0]
    expect(cosineSimilarity(v, v)._unsafeUnwrap()).toBeCloseTo(1)
  })

  it('returns 0 for orthogonal vectors', () => {
    const a = [1, 0, 0]
    const b = [0, 1, 0]
    expect(cosineSimilarity(a, b)._unsafeUnwrap()).toBeCloseTo(0)
  })

  it('returns 0 when either vector is a zero vector', () => {
    const zero = [0, 0, 0]
    const v = [1, 2, 3]

    expect(cosineSimilarity(zero, v)._unsafeUnwrap()).toBe(0)
    expect(cosineSimilarity(v, zero)._unsafeUnwrap()).toBe(0)
  })

  it('returns -1 for opposite vectors', () => {
    const a = [1, 0]
    const b = [-1, 0]
    expect(cosineSimilarity(a, b)._unsafeUnwrap()).toBeCloseTo(-1)
  })

  it('computes a known similarity value', () => {
    // cos([1,2,3], [4,5,6]) = 32 / (sqrt(14) * sqrt(77)) ≈ 0.9746
    const a = [1, 2, 3]
    const b = [4, 5, 6]
    const expected = 32 / (Math.sqrt(14) * Math.sqrt(77))
    expect(cosineSimilarity(a, b)._unsafeUnwrap()).toBeCloseTo(expected)
  })

  it('is invariant to vector magnitude', () => {
    const a = [1, 2, 3]
    const b = [2, 4, 6]
    expect(cosineSimilarity(a, b)._unsafeUnwrap()).toBeCloseTo(1)
  })

  it('returns an error when vectors have different lengths', () => {
    const a = [1, 2, 3]
    const b = [1, 2]
    expect(cosineSimilarity(a, b)).toEqual(
      err(new Error('Vectors must have the same length (got 3 and 2)')),
    )
  })
})
