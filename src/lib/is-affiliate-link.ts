// Short URLs hide the Associate tag, so include only URLs confirmed to redirect to a tagged Amazon page.
const affiliateShortLinks = new Set([
  'https://amzn.to/3M3eKM4',
  'https://amzn.to/3QrzTT5',
  'https://amzn.to/3S2lVY9',
  'https://amzn.to/3V4nwxq',
  'https://amzn.to/3Vf9Z62',
  'https://amzn.to/3WdoZ6l',
  'https://amzn.to/3Wg0t4s',
  'https://amzn.to/3XV0LyQ',
  'https://amzn.to/3ZTmxUM',
  'https://amzn.to/49ZmklU',
  'https://amzn.to/4cpoVW3',
  'https://amzn.to/4cy4Mho',
  'https://amzn.to/4dkFVOf',
  'https://amzn.to/4e6XW3r',
  'https://amzn.to/4efxvIN',
  'https://amzn.to/4eNv40u',
  'https://amzn.to/4eU91Fy',
])

const isAmazonHost = (hostname: string): boolean =>
  ['amazon.co.jp', 'amazon.com'].some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  )

export const isAffiliateLink = (href: string): boolean => {
  if (affiliateShortLinks.has(href)) {
    return true
  }

  if (!URL.canParse(href)) {
    return false
  }

  const url = new URL(href)
  return (
    isAmazonHost(url.hostname) &&
    url.searchParams.getAll('tag').some((tag) => tag !== '')
  )
}
