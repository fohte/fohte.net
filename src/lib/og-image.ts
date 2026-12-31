import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

import { okAsync, ResultAsync } from 'neverthrow'
import { createElement } from 'react'
import satori from 'satori'
import sharp from 'sharp'

import {
  getOgImageGraphicUrl,
  loadOgImageGraphic,
  type OgImageGraphic,
} from '#lib/og-image-graphic'

const require = createRequire(import.meta.url)

const resolvePackageFile = (pkg: string, file: string) =>
  require.resolve(`${pkg}/files/${file}`)

const frame = { width: 1200, height: 630 }
const graphicArea = { left: 640, top: 80, width: 480, height: 470 }
const titleFontSizes = [56, 48, 40, 32, 24]

export type OgImagePost = {
  id: string
  data: {
    title: string
    tags?: string[]
    ogImageGraphic?: string
  }
}

export type OgImageRender = {
  png: Buffer
  graphicHash?: string
}

abstract class OgImageBoundaryError extends Error {
  constructor(message: string, cause: unknown) {
    super(message, { cause })
    this.name = new.target.name
  }
}

class OgImageBuildError extends OgImageBoundaryError {}

type Fonts = Awaited<ReturnType<typeof loadFonts>>

const loadFonts = async () => {
  const [mono400, mono700, jp400, jp700] = await Promise.all([
    readFile(
      resolvePackageFile(
        '@fontsource/ibm-plex-mono',
        'ibm-plex-mono-latin-400-normal.woff',
      ),
    ),
    readFile(
      resolvePackageFile(
        '@fontsource/ibm-plex-mono',
        'ibm-plex-mono-latin-700-normal.woff',
      ),
    ),
    readFile(
      resolvePackageFile(
        '@fontsource/noto-sans-jp',
        'noto-sans-jp-japanese-400-normal.woff',
      ),
    ),
    readFile(
      resolvePackageFile(
        '@fontsource/noto-sans-jp',
        'noto-sans-jp-japanese-700-normal.woff',
      ),
    ),
  ])

  return [
    {
      name: 'IBM Plex Mono',
      data: mono400,
      weight: 400 as const,
      style: 'normal' as const,
    },
    {
      name: 'IBM Plex Mono',
      data: mono700,
      weight: 700 as const,
      style: 'normal' as const,
    },
    {
      name: 'Noto Sans JP',
      data: jp400,
      weight: 400 as const,
      style: 'normal' as const,
    },
    {
      name: 'Noto Sans JP',
      data: jp700,
      weight: 700 as const,
      style: 'normal' as const,
    },
  ]
}

export { getOgImageGraphicUrl }

export const failOgImageBuild = (cause: Error): never => {
  // eslint-disable-next-line no-restricted-syntax -- Astro must fail static generation for invalid graphics.
  throw new OgImageBuildError(cause.message, cause)
}

const siteName = () => {
  const h = createElement

  return h(
    'div',
    {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
      },
    },
    h(
      'span',
      {
        style: {
          fontSize: '36px',
          fontWeight: 700,
          color: '#EF4444',
        },
      },
      '> ',
    ),
    h(
      'span',
      {
        style: {
          fontSize: '32px',
          fontWeight: 500,
          color: '#FAFAFA',
        },
      },
      'fohte.net',
    ),
  )
}

const tags = (post: OgImagePost) =>
  (post.data.tags ?? []).map((tag) =>
    createElement(
      'span',
      {
        style: {
          display: 'flex',
          alignItems: 'center',
          fontSize: '28px',
          fontWeight: 500,
          color: '#A1A1AA',
          backgroundColor: '#1F1F1F',
          border: '1px solid #2A2A2A',
          borderRadius: '4px',
          padding: '8px 20px',
        },
      },
      tag,
    ),
  )

const renderLegacySvg = async (post: OgImagePost, fonts: Fonts) => {
  const h = createElement

  const element = h(
    'div',
    {
      style: {
        width: '1200px',
        height: '630px',
        display: 'flex',
        flexDirection: 'column' as const,
        background: 'linear-gradient(135deg, #0A0A0A 0%, #1a1a1a 100%)',
        position: 'relative' as const,
        fontFamily: 'IBM Plex Mono, Noto Sans JP',
      },
    },
    h('div', {
      style: {
        width: '1200px',
        height: '4px',
        backgroundColor: '#DC2626',
        position: 'absolute' as const,
        top: 0,
        left: 0,
      },
    }),
    h('div', {
      style: {
        position: 'absolute' as const,
        top: 0,
        left: 0,
        width: '1200px',
        height: '630px',
        border: '1px solid #2A2A2A',
        boxSizing: 'border-box' as const,
      },
    }),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column' as const,
          justifyContent: 'center',
          gap: '24px',
          padding: '80px',
          height: '630px',
        },
      },
      siteName(),
      h(
        'div',
        {
          style: {
            fontSize: '56px',
            fontWeight: 700,
            color: '#FAFAFA',
            lineHeight: 1.2,
            overflow: 'hidden' as const,
            textOverflow: 'ellipsis',
          },
        },
        post.data.title,
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexWrap: 'wrap' as const,
            gap: '12px',
          },
        },
        ...tags(post),
      ),
    ),
  )

  return satori(element, {
    width: frame.width,
    height: frame.height,
    fonts,
  })
}

const graphicColumn = (post: OgImagePost, fontSize: number) => {
  const h = createElement

  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column' as const,
        gap: '24px',
        width: '520px',
        fontFamily: 'IBM Plex Mono, Noto Sans JP',
      },
    },
    siteName(),
    h(
      'div',
      {
        style: {
          width: '520px',
          maxWidth: '520px',
          fontSize: `${String(fontSize)}px`,
          fontWeight: 700,
          color: '#FAFAFA',
          lineHeight: 1.2,
          wordBreak: 'break-word',
        },
      },
      post.data.title,
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexWrap: 'wrap' as const,
          gap: '12px',
          width: '520px',
          maxWidth: '520px',
        },
      },
      ...(post.data.tags ?? []).map((tag) =>
        h(
          'span',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              maxWidth: '520px',
              boxSizing: 'border-box' as const,
              fontSize: '28px',
              fontWeight: 500,
              color: '#A1A1AA',
              backgroundColor: '#1F1F1F',
              border: '1px solid #2A2A2A',
              borderRadius: '4px',
              padding: '8px 20px',
              wordBreak: 'break-all',
            },
          },
          tag,
        ),
      ),
    ),
  )
}

const readSvgHeight = (svg: string) => {
  const height = svg.match(/<svg[^>]*\sheight="([\d.]+)"/u)?.[1]
  return height === undefined ? Number.POSITIVE_INFINITY : Number(height)
}

const renderGraphicSvg = async (
  post: OgImagePost,
  fonts: Fonts,
): Promise<{ svg: string; height: number; fontSize: number }> => {
  let result: { svg: string; height: number; fontSize: number } | undefined

  for (const fontSize of titleFontSizes) {
    const svg = await satori(graphicColumn(post, fontSize), {
      width: graphicArea.width + 40,
      fonts,
    })
    const height = readSvgHeight(svg)
    result = { svg, height, fontSize }
    if (height <= graphicArea.height) break
  }

  if (!result) {
    return { svg: '', height: Number.POSITIVE_INFINITY, fontSize: 24 }
  }

  const h = createElement
  const outer = h(
    'div',
    {
      style: {
        width: `${String(frame.width)}px`,
        height: `${String(frame.height)}px`,
        display: 'flex',
        flexDirection: 'column' as const,
        background: 'linear-gradient(135deg, #0A0A0A 0%, #1a1a1a 100%)',
        position: 'relative' as const,
        fontFamily: 'IBM Plex Mono, Noto Sans JP',
      },
    },
    h('div', {
      style: {
        width: `${String(frame.width)}px`,
        height: '4px',
        backgroundColor: '#DC2626',
        position: 'absolute' as const,
        top: 0,
        left: 0,
      },
    }),
    h('div', {
      style: {
        position: 'absolute' as const,
        top: 0,
        left: 0,
        width: `${String(frame.width)}px`,
        height: `${String(frame.height)}px`,
        border: '1px solid #2A2A2A',
        boxSizing: 'border-box' as const,
      },
    }),
    h(
      'div',
      {
        style: {
          position: 'absolute' as const,
          top: `${String(graphicArea.top)}px`,
          left: '80px',
          width: '520px',
          height: `${String(graphicArea.height)}px`,
          display: 'flex',
          flexDirection: 'column' as const,
          justifyContent: 'center',
        },
      },
      graphicColumn(post, result.fontSize),
    ),
  )

  return {
    svg: await satori(outer, {
      width: frame.width,
      height: frame.height,
      fonts,
    }),
    height: result.height,
    fontSize: result.fontSize,
  }
}

const renderGraphicPng = async (
  post: OgImagePost,
  fonts: Fonts,
  graphic: OgImageGraphic,
) => {
  const { svg } = await renderGraphicSvg(post, fonts)
  const background = await sharp(Buffer.from(svg)).png().toBuffer()
  const resized = await sharp(graphic.buffer)
    .autoOrient()
    .resize({
      width: graphicArea.width,
      height: graphicArea.height,
      fit: 'inside',
    })
    .png()
    .toBuffer({ resolveWithObject: true })
  const left =
    graphicArea.left + Math.floor((graphicArea.width - resized.info.width) / 2)
  const top =
    graphicArea.top + Math.floor((graphicArea.height - resized.info.height) / 2)

  return sharp(background)
    .composite([{ input: resized.data, left, top }])
    .png()
    .toBuffer()
}

export const renderOgImage = (
  post: OgImagePost,
  directory?: string,
): ResultAsync<OgImageRender, Error> => {
  const graphicResult =
    post.data.ogImageGraphic !== undefined
      ? loadOgImageGraphic(post.id, post.data.ogImageGraphic, directory)
      : okAsync<OgImageGraphic | undefined, Error>(undefined)
  const graphicName = post.data.ogImageGraphic

  return graphicResult.andThen((graphic) =>
    ResultAsync.fromPromise(
      loadFonts().then(async (fonts) => {
        const png = graphic
          ? await renderGraphicPng(post, fonts, graphic)
          : await sharp(Buffer.from(await renderLegacySvg(post, fonts)))
              .png()
              .toBuffer()

        return {
          png,
          ...(graphic ? { graphicHash: graphic.hash } : {}),
        }
      }),
      (cause) =>
        new OgImageBuildError(
          `Unable to render OG image for post "${post.id}"${graphicName === undefined ? '' : ` with graphic "${graphicName}"`}.`,
          cause,
        ),
    ),
  )
}
