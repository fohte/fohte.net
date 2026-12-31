import { loadDefaultJapaneseParser } from 'budoux'

const parser = loadDefaultJapaneseParser()

export const normalizeOgTitleSpaces = (title: string) =>
  title.replace(/[ \u00a0]+/gu, ' ')

const keepsWhitespace = (previous: string, next: string) =>
  /\p{Number}$/u.test(previous) ||
  /^\s+[\p{Number}\p{Script=Hiragana}]/u.test(next)

const titlePhrases = (title: string) => {
  const phrases: string[] = []
  let space = ''
  for (const chunk of parser.parse(title.trim())) {
    const text = space + chunk
    space = text.slice(text.trimEnd().length)
    for (const token of text.match(/\s*\S+/gu) ?? []) {
      const previous = phrases.at(-1)
      if (
        previous !== undefined &&
        /^\s/u.test(token) &&
        keepsWhitespace(previous, token)
      ) {
        phrases[phrases.length - 1] = previous + token
      } else {
        phrases.push(token)
      }
    }
  }
  return phrases
}

export const getTitleMeasurementTexts = (title: string) =>
  Array.from(
    new Set(
      titlePhrases(title).flatMap((phrase) => [phrase, phrase.trimStart()]),
    ),
  )

export const layoutOgTitle = (
  title: string,
  maxWidth: number,
  measureWidth: (text: string) => number,
) => {
  const lines: string[] = []
  let line = ''
  let lineWidth = 0
  let widestUnbreakableWidth = 0

  for (const phrase of titlePhrases(title)) {
    const phraseWidth = measureWidth(phrase)
    const phraseAtLineStart = phrase.trimStart()
    const lineStartWidth = measureWidth(phraseAtLineStart)
    widestUnbreakableWidth = Math.max(widestUnbreakableWidth, lineStartWidth)

    if (line === '' || lineWidth + phraseWidth > maxWidth) {
      if (line !== '') lines.push(line)
      line = phraseAtLineStart
      lineWidth = lineStartWidth
    } else {
      line += phrase
      lineWidth += phraseWidth
    }
  }

  lines.push(line)

  return { lines, widestUnbreakableWidth }
}
