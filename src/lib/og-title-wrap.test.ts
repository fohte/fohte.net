import { describe, expect, it } from 'vitest'

import { layoutOgTitle } from '#lib/og-title-wrap'

const estimateTitleWidth = (text: string) =>
  Array.from(text).reduce((width, character) => {
    if (/\s/u.test(character)) return width + 15
    if (
      /\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Han}/u.test(character)
    ) {
      return width + 56
    }
    if (/\p{Number}/u.test(character)) return width + 34
    if (/\p{Script=Latin}/u.test(character)) return width + 31
    return width + 28
  }, 0)

describe('layoutOgTitle', () => {
  it.each([
    {
      name: 'Japanese noun phrase',
      title: 'はじめての小型潜水艦づくり',
      expected: {
        lines: ['はじめての', '小型潜水艦づくり'],
        widestUnbreakableWidth: 448,
      },
    },
    {
      name: 'Japanese verb phrase',
      title: '小さく組み立てて長く使う木工の工夫',
      expected: {
        lines: ['小さく組み立てて', '長く使う木工の工夫'],
        widestUnbreakableWidth: 280,
      },
    },
    {
      name: 'English',
      title: 'A Pocket Guide to Quiet Paper Airplanes',
      expected: {
        lines: ['A Pocket Guide to', 'Quiet Paper', 'Airplanes'],
        widestUnbreakableWidth: 279,
      },
    },
    {
      name: 'mixed-language',
      title: 'AI の記録から始める小さな工作机',
      expected: {
        lines: ['AI の記録から', '始める小さな工作机'],
        widestUnbreakableWidth: 224,
      },
    },
    {
      name: 'numbered Japanese',
      title: '2030 年の小さな木製船を作る',
      expected: {
        lines: ['2030 年の小さな', '木製船を作る'],
        widestUnbreakableWidth: 263,
      },
    },
  ])('wraps a $name title at phrase boundaries', ({ title, expected }) => {
    expect(layoutOgTitle(title, 520, estimateTitleWidth)).toEqual(expected)
  })

  it('keeps Japanese phrases intact after an oversized Latin word', () => {
    const title = `${'z'.repeat(40)} 小型潜水艦設計支援システムを作る`

    expect(layoutOgTitle(title, 520, estimateTitleWidth)).toEqual({
      lines: ['z'.repeat(40), '小型潜水艦設計支援システムを', '作る'],
      widestUnbreakableWidth: 1240,
    })
  })

  it('keeps whitespace before a number with the preceding word', () => {
    expect(layoutOgTitle('Paper Kit 2', 290, estimateTitleWidth)).toEqual({
      lines: ['Paper', 'Kit 2'],
      widestUnbreakableWidth: 155,
    })
  })

  it('keeps whitespace before a Japanese number with the preceding phrase', () => {
    expect(
      layoutOgTitle('図書館で借りた本 1つ選んで', 520, estimateTitleWidth),
    ).toEqual({
      lines: ['図書館で借りた', '本 1つ選んで'],
      widestUnbreakableWidth: 224,
    })
  })

  it('reports the width of an unbroken title that exceeds the column', () => {
    const title = 'z'.repeat(48)

    expect(layoutOgTitle(title, 520, estimateTitleWidth)).toEqual({
      lines: [title],
      widestUnbreakableWidth: 1488,
    })
  })

  it('omits trailing whitespace from title lines', () => {
    expect(layoutOgTitle('A short title   ', 520, estimateTitleWidth)).toEqual({
      lines: ['A short title'],
      widestUnbreakableWidth: 155,
    })
  })
})
