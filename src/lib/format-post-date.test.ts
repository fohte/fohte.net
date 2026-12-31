import { describe, expect, it } from 'vitest'

import { formatPostDate } from '#lib/format-post-date'

describe('formatPostDate', () => {
  it('formats dates in JST independently of the runtime timezone', () => {
    const dates = [
      new Date('2030-04-15T00:00:00+09:00'),
      new Date('2030-04-15T08:59:00+09:00'),
      new Date('2031-01-01T00:00:00+09:00'),
    ]

    expect(dates.map(formatPostDate)).toEqual([
      '2030-04-15',
      '2030-04-15',
      '2031-01-01',
    ])
  })
})
