import { loadDefaultJapaneseParser } from 'budoux'

const parser = loadDefaultJapaneseParser()

const keepsWhitespace = (previous: string, next: string) =>
  /\p{Number}$/u.test(previous) ||
  /^\s+[\p{Number}\p{Script=Hiragana}]/u.test(next)

const titlePhrases = (title: string) => {
  const phrases: string[] = []
  for (const chunk of parser.parse(title.trim())) {
    for (const token of chunk.match(/\s*\S+|\s+$/gu) ?? []) {
      const previous = phrases.at(-1)
      if (
        previous !== undefined &&
        (/\s$/u.test(previous) ||
          (/^\s/u.test(token) && keepsWhitespace(previous, token)))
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

    if (line !== '' && lineWidth + phraseWidth > maxWidth) {
      lines.push(line.trimEnd())
      line = phraseAtLineStart
      lineWidth = lineStartWidth
      continue
    }

    if (line === '') {
      line = phraseAtLineStart
      lineWidth = lineStartWidth
    } else {
      line += phrase
      lineWidth += phraseWidth
    }
  }

  if (line !== '' || lines.length === 0) lines.push(line.trimEnd())

  return { lines, widestUnbreakableWidth }
}
