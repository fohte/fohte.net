import type * as React from 'react'

import { isAffiliateLink } from '#lib/is-affiliate-link'

export type LinkProps = React.AnchorHTMLAttributes<HTMLAnchorElement>

const isInternalLink = (href: string): boolean => {
  // External links start with a protocol (http:, https:) or protocol-relative scheme (//)
  return !/^(https?:)?\/\//.test(href)
}

export const Link: React.FC<LinkProps> = ({ href, children, ...props }) => {
  if (href == null || href === '') {
    return <a {...props}>{children}</a>
  }

  const isExternal = !isInternalLink(href)
  const isAffiliate = isAffiliateLink(href)

  return (
    <a
      href={href}
      className="break-all text-[var(--primary)] no-underline hover:underline"
      {...(isExternal && { target: '_blank', rel: 'noopener noreferrer' })}
      {...props}
      {...(isAffiliate && { rel: 'noopener noreferrer sponsored' })}
    >
      {children}
    </a>
  )
}
