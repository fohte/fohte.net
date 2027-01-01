export interface PhoneTocHeading {
  depth: number
  slug: string
  text: string
}

export interface PhoneTocEntry extends PhoneTocHeading {
  level: number
  mark: string | undefined
}

export const phoneTocReadingBarHeight = 40
// Matches the reading bar's CSS breakpoint so section tracking uses its inset
// only while the bar is visible.
export const phoneTocReadingBarMediaQuery = '(max-width: 1023px)'

export function normalizePhoneTocHeadings(
  headings: PhoneTocHeading[],
): PhoneTocEntry[] {
  if (headings.length === 0) return []

  const shallowestDepth = Math.min(...headings.map(({ depth }) => depth))

  return headings.map((heading) => {
    const level = heading.depth - shallowestDepth + 1

    return {
      ...heading,
      level,
      mark: level > 1 ? '#'.repeat(heading.depth) : undefined,
    }
  })
}

export function findCurrentPhoneTocIndex(
  headingTops: number[],
  threshold = 120,
): number {
  let currentIndex = -1

  for (const [index, top] of headingTops.entries()) {
    if (top <= threshold) currentIndex = index
  }

  return currentIndex
}
