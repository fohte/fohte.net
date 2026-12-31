import { loadDefaultJapaneseParser } from 'budoux'

type TitleUnit = {
  text: string
  separatorBefore: string
  breakBefore: boolean
}

const parser = loadDefaultJapaneseParser()
const numberPattern = /\p{Number}/u
const hiraganaPattern = /^\p{Script=Hiragana}/u

const lastCharacter = (text: string) => Array.from(text).pop() ?? ''
const firstCharacter = (text: string) => Array.from(text)[0] ?? ''

const canBreakAtWhitespace = (previousText: string, nextText: string) => {
  const previous = lastCharacter(previousText)
  const next = firstCharacter(nextText)

  return (
    !numberPattern.test(previous) &&
    !numberPattern.test(next) &&
    !hiraganaPattern.test(next)
  )
}

const titleUnits = (title: string): TitleUnit[] => {
  const units: TitleUnit[] = []
  let pendingSeparator = ''

  for (const chunk of parser.parse(title)) {
    for (const token of chunk.matchAll(/\s+|[^\s]+/gu)) {
      const text = token[0]

      if (/^\s+$/u.test(text)) {
        pendingSeparator += text
        continue
      }

      const lastUnit = units.at(-1)
      const canSplit =
        pendingSeparator !== '' &&
        lastUnit !== undefined &&
        canBreakAtWhitespace(lastUnit.text, text)

      if (lastUnit === undefined) {
        units.push({
          text: `${pendingSeparator}${text}`,
          separatorBefore: '',
          breakBefore: false,
        })
      } else if (pendingSeparator !== '' && !canSplit) {
        lastUnit.text += `${pendingSeparator.replace(/\s/gu, '\u00a0')}${text}`
      } else {
        units.push({
          text,
          separatorBefore: pendingSeparator,
          breakBefore: true,
        })
      }

      pendingSeparator = ''
    }
  }

  return units
}

export const getTitleMeasurementTexts = (title: string) =>
  Array.from(
    new Set(
      titleUnits(title).flatMap((unit) => [
        unit.text,
        `${unit.separatorBefore}${unit.text}`,
      ]),
    ),
  )

export const layoutOgTitle = (
  title: string,
  maxWidth: number,
  measureWidth: (text: string) => number,
) => {
  const units = titleUnits(title)
  const lines: string[] = []
  let line = ''
  let lineWidth = 0
  let widestUnbreakableWidth = 0

  for (const unit of units) {
    const textWidth = measureWidth(unit.text)
    widestUnbreakableWidth = Math.max(widestUnbreakableWidth, textWidth)

    const candidateText = `${unit.separatorBefore}${unit.text}`
    const candidateWidth = measureWidth(candidateText)
    if (
      line !== '' &&
      unit.breakBefore &&
      lineWidth + candidateWidth > maxWidth
    ) {
      lines.push(line.trimEnd())
      line = unit.text
      lineWidth = textWidth
      continue
    }

    const startsLine = line === ''
    line += startsLine ? unit.text : candidateText
    lineWidth += startsLine ? textWidth : candidateWidth
  }

  if (line !== '' || lines.length === 0) lines.push(line.trimEnd())

  return { lines, widestUnbreakableWidth }
}
