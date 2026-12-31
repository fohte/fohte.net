import { describe, expect, it } from 'vitest'

import {
  findCurrentPhoneTocIndex,
  normalizePhoneTocHeadings,
} from '#lib/phone-toc'

describe('normalizePhoneTocHeadings', () => {
  it('uses the shallowest heading as the first level and keeps source depth marks', () => {
    expect(
      normalizePhoneTocHeadings([
        { depth: 2, slug: 'overview', text: 'Overview' },
        { depth: 3, slug: 'details', text: 'Details' },
        { depth: 2, slug: 'ending', text: 'Ending' },
      ]),
    ).toEqual([
      {
        depth: 2,
        slug: 'overview',
        text: 'Overview',
        level: 1,
        mark: undefined,
      },
      {
        depth: 3,
        slug: 'details',
        text: 'Details',
        level: 2,
        mark: '###',
      },
      {
        depth: 2,
        slug: 'ending',
        text: 'Ending',
        level: 1,
        mark: undefined,
      },
    ])
  })

  it('keeps the original heading levels when an h1 is present', () => {
    expect(
      normalizePhoneTocHeadings([
        { depth: 1, slug: 'intro', text: 'Intro' },
        { depth: 2, slug: 'chapter', text: 'Chapter' },
        { depth: 3, slug: 'section', text: 'Section' },
      ]),
    ).toEqual([
      {
        depth: 1,
        slug: 'intro',
        text: 'Intro',
        level: 1,
        mark: undefined,
      },
      {
        depth: 2,
        slug: 'chapter',
        text: 'Chapter',
        level: 2,
        mark: '##',
      },
      {
        depth: 3,
        slug: 'section',
        text: 'Section',
        level: 3,
        mark: '###',
      },
    ])
  })

  it('returns an empty list when the article has no TOC headings', () => {
    expect(normalizePhoneTocHeadings([])).toEqual([])
  })
})

describe('findCurrentPhoneTocIndex', () => {
  it('returns the last heading whose top has reached the threshold', () => {
    expect(findCurrentPhoneTocIndex([480, 121, 120, 42, 160])).toBe(3)
  })

  it('returns -1 before the first heading reaches the threshold', () => {
    expect(findCurrentPhoneTocIndex([480, 121])).toBe(-1)
  })
})
