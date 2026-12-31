const jstOffsetInMilliseconds = 9 * 60 * 60 * 1000

export function formatPostDate(date: Date): string {
  return new Date(date.getTime() + jstOffsetInMilliseconds)
    .toISOString()
    .slice(0, 10)
}
