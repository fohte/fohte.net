import { createHash } from 'node:crypto'

export interface SectionViewHeading {
  slug: string
  depth: number
  text: string
}

export interface SectionViewEntry {
  headingId: string
  sectionId: string
  depth: number
  text: string
}

const maxEncodedLength = 100

function shortenSectionId(headingId: string): string {
  const hash = createHash('sha256').update(headingId).digest('hex')
  const suffix = `-${hash}`
  const prefixBudget = maxEncodedLength - encodeURIComponent(suffix).length
  let prefix = ''
  let encodedPrefixLength = 0

  for (const character of headingId) {
    const encodedCharacterLength = encodeURIComponent(character).length
    if (encodedPrefixLength + encodedCharacterLength > prefixBudget) break
    prefix += character
    encodedPrefixLength += encodedCharacterLength
  }

  return `${prefix}${suffix}`
}

export function createSectionViewEntries(
  headings: SectionViewHeading[],
): SectionViewEntry[] {
  return headings
    .filter(({ slug }) => slug !== 'footnote-label')
    .map(({ slug, depth, text }) => ({
      headingId: slug,
      sectionId:
        encodeURIComponent(slug).length <= maxEncodedLength
          ? slug
          : shortenSectionId(slug),
      depth,
      text,
    }))
}
