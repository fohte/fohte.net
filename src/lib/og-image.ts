import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

import { okAsync, ResultAsync } from 'neverthrow'
import { createElement, type ReactElement } from 'react'
import satori from 'satori'
import sharp from 'sharp'

import { BoundaryError } from '#errors'
import { loadOgImageGraphic, type OgImageGraphic } from '#lib/og-image-graphic'
import { getTitleMeasurementTexts, layoutOgTitle } from '#lib/og-title-wrap'

const require = createRequire(import.meta.url)

const resolvePackageFile = (pkg: string, file: string) =>
  require.resolve(`${pkg}/files/${file}`)

const frame = { width: 1200, height: 630 }
const graphicArea = { left: 640, top: 80, width: 480, height: 470 }
const leftColumnWidth = 520
const leftColumnWidthPx = `${String(leftColumnWidth)}px`
const minimumTitleFontSize = 24
const titleMeasurementFontSize = 56
// "Noto Sans JP Space" is the Cyrillic subset: its space is 0.227em and it has no Latin,
// digit, or Japanese glyphs, so listing it first narrows only the spaces.
const graphicTitleFontFamily = 'Noto Sans JP Space, IBM Plex Mono, Noto Sans JP'
const normalizeGraphicTitleSpaces = (title: string) =>
  title.replace(/[ \u00a0]+/gu, ' ')
const titleFontSizes = [
  titleMeasurementFontSize,
  48,
  40,
  32,
  minimumTitleFontSize,
]

type OgImagePost = {
  id: string
  data: {
    title: string
    tags?: string[]
    ogImageGraphic?: string
  }
}

class OgImageBuildError extends BoundaryError {}

type Fonts = Awaited<ReturnType<typeof loadFonts>>

const loadFonts = async () => {
  const [mono400, mono700, jp400, jp700, jpSpace700] = await Promise.all([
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
    readFile(
      resolvePackageFile(
        '@fontsource/noto-sans-jp',
        'noto-sans-jp-cyrillic-700-normal.woff',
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
    {
      name: 'Noto Sans JP Space',
      data: jpSpace700,
      weight: 700 as const,
      style: 'normal' as const,
    },
  ]
}

export const failOgImageBuild = (cause: Error): never => {
  // eslint-disable-next-line no-restricted-syntax -- Astro fails static generation only when an error is thrown.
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

const card = (content: ReactElement) => {
  const h = createElement

  return h(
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
    content,
  )
}

const tags = (post: OgImagePost, maxWidth?: string) =>
  (post.data.tags ?? []).map((tag) =>
    createElement(
      'span',
      {
        style: {
          display: 'flex',
          alignItems: 'center',
          ...(maxWidth === undefined
            ? {}
            : {
                maxWidth,
                boxSizing: 'border-box' as const,
                wordBreak: 'break-all' as const,
              }),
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

const contentColumn = (
  post: OgImagePost,
  layout: {
    titleFontSize: number
    titleText?: string
    titleFontFamily?: string
    width?: number
  },
) => {
  const h = createElement
  const width =
    layout.width === undefined ? undefined : `${String(layout.width)}px`

  return [
    siteName(),
    h(
      'div',
      {
        style: {
          ...(width === undefined ? {} : { width, maxWidth: width }),
          fontSize: `${String(layout.titleFontSize)}px`,
          fontWeight: 700,
          color: '#FAFAFA',
          ...(layout.titleFontFamily === undefined
            ? {}
            : { fontFamily: layout.titleFontFamily }),
          lineHeight: 1.2,
          ...(layout.titleText === undefined
            ? { overflow: 'hidden' as const, textOverflow: 'ellipsis' }
            : {
                wordBreak: 'break-word' as const,
                whiteSpace: 'pre-wrap' as const,
              }),
        },
      },
      layout.titleText ?? post.data.title,
    ),
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexWrap: 'wrap' as const,
          gap: '12px',
          ...(width === undefined ? {} : { width, maxWidth: width }),
        },
      },
      ...tags(post, width),
    ),
  ]
}

const renderGenericSvg = async (post: OgImagePost, fonts: Fonts) => {
  const h = createElement
  const element = card(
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
      ...contentColumn(post, { titleFontSize: 56 }),
    ),
  )

  return satori(element, {
    width: frame.width,
    height: frame.height,
    fonts,
  })
}

const graphicColumn = (
  post: OgImagePost,
  fontSize: number,
  titleLines: string[],
) => {
  const h = createElement

  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column' as const,
        gap: '24px',
        width: leftColumnWidthPx,
        fontFamily: 'IBM Plex Mono, Noto Sans JP',
      },
    },
    ...contentColumn(post, {
      titleFontSize: fontSize,
      titleText: titleLines.join('\n'),
      titleFontFamily: graphicTitleFontFamily,
      width: leftColumnWidth,
    }),
  )
}

const readSvgHeight = (svg: string) => {
  const height = svg.match(/<svg[^>]*\sheight="([\d.]+)"/u)?.[1]
  return height === undefined ? Number.POSITIVE_INFINITY : Number(height)
}

const measureTitleWidths = async (texts: string[], fonts: Fonts) => {
  const widths = new Map<string, number>()
  if (texts.length === 0) return widths

  const h = createElement
  await satori(
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'row' as const,
          width: '10000px',
          fontFamily: graphicTitleFontFamily,
          fontSize: `${String(titleMeasurementFontSize)}px`,
          fontWeight: 700,
          lineHeight: 1.2,
        },
      },
      ...texts.map((text) =>
        h(
          'span',
          {
            style: {
              display: 'flex',
              flexShrink: 0,
              whiteSpace: 'pre' as const,
            },
          },
          text,
        ),
      ),
    ),
    {
      width: 10000,
      fonts,
      onNodeDetected: (node) => {
        if (node.type === 'span' && node.textContent !== undefined) {
          widths.set(node.textContent, node.width)
        }
      },
    },
  )

  return widths
}

const fitTitleFontSize = async (post: OgImagePost, fonts: Fonts) => {
  const title = normalizeGraphicTitleSpaces(post.data.title)
  const titleWidths = await measureTitleWidths(
    getTitleMeasurementTexts(title),
    fonts,
  )
  const layoutAt = (fontSize: number) =>
    layoutOgTitle(title, leftColumnWidth, (text) => {
      const measuredWidth = titleWidths.get(text)
      return measuredWidth === undefined
        ? Number.POSITIVE_INFINITY
        : (measuredWidth * fontSize) / titleMeasurementFontSize
    })
  const measureColumnHeight = async (
    fontSize: number,
    titleLines: string[],
  ) => {
    const svg = await satori(graphicColumn(post, fontSize, titleLines), {
      width: leftColumnWidth,
      fonts,
    })
    return readSvgHeight(svg)
  }

  for (const fontSize of titleFontSizes) {
    const layout = layoutAt(fontSize)
    if (
      layout.widestUnbreakableWidth <= leftColumnWidth &&
      (await measureColumnHeight(fontSize, layout.lines)) <= graphicArea.height
    ) {
      return { fontSize, titleLines: layout.lines }
    }
  }

  return {
    fontSize: minimumTitleFontSize,
    titleLines: layoutAt(minimumTitleFontSize).lines,
  }
}

const renderGraphicSvg = async (post: OgImagePost, fonts: Fonts) => {
  const { fontSize, titleLines } = await fitTitleFontSize(post, fonts)
  const h = createElement
  const outer = card(
    h(
      'div',
      {
        style: {
          position: 'absolute' as const,
          top: `${String(graphicArea.top)}px`,
          left: '80px',
          width: leftColumnWidthPx,
          height: `${String(graphicArea.height)}px`,
          display: 'flex',
          flexDirection: 'column' as const,
          justifyContent: 'center',
        },
      },
      graphicColumn(post, fontSize, titleLines),
    ),
  )

  return satori(outer, {
    width: frame.width,
    height: frame.height,
    fonts,
  })
}

const renderGraphicPng = async (
  post: OgImagePost,
  fonts: Fonts,
  graphic: OgImageGraphic,
) => {
  const svg = await renderGraphicSvg(post, fonts)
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
): ResultAsync<Buffer, Error> => {
  const graphicResult =
    post.data.ogImageGraphic !== undefined
      ? loadOgImageGraphic(post.id, post.data.ogImageGraphic, directory)
      : okAsync<OgImageGraphic | undefined, Error>(undefined)
  const graphicName = post.data.ogImageGraphic

  return graphicResult.andThen((graphic) =>
    ResultAsync.fromPromise(
      loadFonts().then(async (fonts) => {
        return graphic
          ? await renderGraphicPng(post, fonts, graphic)
          : await sharp(Buffer.from(await renderGenericSvg(post, fonts)))
              .png()
              .toBuffer()
      }),
      (cause) =>
        new OgImageBuildError(
          `Unable to render OG image for post "${post.id}"${graphicName === undefined ? '' : ` with graphic "${graphicName}"`}.`,
          cause,
        ),
    ),
  )
}
