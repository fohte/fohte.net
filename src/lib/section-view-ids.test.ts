import { describe, expect, it } from 'vitest'

import { createSectionViewEntries } from '#lib/section-view-ids'

describe('createSectionViewEntries', () => {
  it('keeps ordered body headings, excludes footnotes, and bounds encoded IDs', () => {
    const sharedPrefix = '長'.repeat(34)
    const headings = [
      { slug: 'short-id', depth: 2, text: 'Short title' },
      { slug: 'footnote-label', depth: 2, text: 'Footnotes' },
      { slug: `${sharedPrefix}-one`, depth: 4, text: 'Long title one' },
      { slug: `${sharedPrefix}-two`, depth: 5, text: 'Long title two' },
    ]

    expect(createSectionViewEntries(headings)).toEqual([
      {
        headingId: 'short-id',
        sectionId: 'short-id',
        depth: 2,
        text: 'Short title',
      },
      {
        headingId: `${sharedPrefix}-one`,
        sectionId:
          '長長長-aa3b56496d0a99488bd386651dc948fc005caf0c21cd3cc49487e70ae07b2683',
        depth: 4,
        text: 'Long title one',
      },
      {
        headingId: `${sharedPrefix}-two`,
        sectionId:
          '長長長-e7f6e9cb8a9053d3df5e98b75ddd30a0cdff79ce4b609ac2bbb49b9b64dcdd3d',
        depth: 5,
        text: 'Long title two',
      },
    ])
  })
})
