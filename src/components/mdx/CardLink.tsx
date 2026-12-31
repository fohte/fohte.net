'use client'

import type * as React from 'react'

import ogpData from '#data/ogp.json'
import { isAffiliateLink } from '#lib/is-affiliate-link'

export interface CardLinkProps {
  href: string
}

type OgpData = {
  [url: string]: {
    title?: string | null
    description?: string | null
    image?: string | null
  }
}

const collapseDescription = (description: string): string => {
  const maxLength = 80
  const newDescription = description.substring(0, maxLength)
  if (description !== newDescription) {
    return `${newDescription}…`
  }
  return newDescription
}

export const CardLink: React.FC<CardLinkProps> = ({ href }) => {
  const ogp = (ogpData as OgpData)[href]

  if (!(href in (ogpData as OgpData))) {
    // eslint-disable-next-line no-restricted-syntax -- component render must return JSX, not a Result
    throw new Error(`OGP not found: ${href}`)
  }

  const domain = new URL(href).hostname

  return (
    <a
      href={href}
      className="my-4 flex items-center justify-center gap-6 overflow-hidden border border-[var(--color-border)] px-4 py-4 no-underline transition-colors hover:border-[var(--muted-foreground)]"
      {...(isAffiliateLink(href) && { rel: 'sponsored' })}
    >
      {ogp.image != null && ogp.image !== '' && (
        <div className="flex max-w-[min(40%,250px)] min-w-[min(20%,150px)] items-center justify-center">
          <img
            src={ogp.image}
            alt=""
            className="h-full max-h-[200px] object-cover"
          />
        </div>
      )}
      <div className="flex-1">
        <p className="font-[family-name:var(--font-mono-ui)] text-[15px] font-bold">
          {ogp.title}
        </p>
        <p className="text-sm text-[var(--muted-foreground)]">{domain}</p>
        {ogp.description != null && ogp.description !== '' && (
          <p className="mt-1 text-xs text-[var(--muted-foreground-strong)]">
            {collapseDescription(ogp.description)}
          </p>
        )}
      </div>
    </a>
  )
}
