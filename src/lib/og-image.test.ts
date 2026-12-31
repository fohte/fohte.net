// @vitest-environment node

import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { renderOgImage } from '#lib/og-image'
import { getOgImageGraphicUrl } from '#lib/og-image-graphic'

type OgImagePost = Parameters<typeof renderOgImage>[0]

let graphicDirectory: string

beforeEach(async () => {
  graphicDirectory = await mkdtemp(join(tmpdir(), 'og-image-'))
})

afterEach(async () => {
  await rm(graphicDirectory, { recursive: true, force: true })
})

const render = (post: OgImagePost) =>
  renderOgImage(post, graphicDirectory).match(
    (result) => result,
    (error) => ({ error: error.message }),
  )

const writeRaster = async (
  filename: string,
  width: number,
  height: number,
  format: 'png' | 'jpeg' | 'webp',
) => {
  let pipeline = sharp({
    create: {
      width,
      height,
      channels: 4,
      background: '#00ff00',
    },
  })

  if (format === 'png') pipeline = pipeline.png()
  if (format === 'jpeg') pipeline = pipeline.jpeg({ quality: 100 })
  if (format === 'webp') pipeline = pipeline.webp({ quality: 100 })

  await pipeline.toFile(join(graphicDirectory, filename))
}

const writeEmptyGraphic = async (filename: string) => {
  await sharp({
    create: {
      width: 1,
      height: 1,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .png()
    .toFile(join(graphicDirectory, filename))
}

const isWhitePixel = (data: Buffer, offset: number) =>
  (data[offset] ?? 0) > 200 &&
  (data[offset + 1] ?? 0) > 200 &&
  (data[offset + 2] ?? 0) > 200

const titleGlyphStartDistance = async (png: Buffer) => {
  const { data, info } = await sharp(png)
    .extract({ left: 80, top: 280, width: 520, height: 200 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  for (let y = 0; y < info.height; y += 1) {
    const intervals: Array<[number, number]> = []
    let start: number | undefined

    for (let x = 0; x < info.width; x += 1) {
      const offset = (y * info.width + x) * info.channels
      const visible = isWhitePixel(data, offset)

      if (visible && start === undefined) start = x
      if (!visible && start !== undefined) {
        intervals.push([start, x - 1])
        start = undefined
      }
    }

    if (start !== undefined) intervals.push([start, info.width - 1])
    if (
      intervals.length === 2 &&
      intervals.every(([left, right]) => right - left >= 16)
    ) {
      return (intervals[1]?.[0] ?? 0) - (intervals[0]?.[0] ?? 0)
    }
  }

  return undefined
}

const titleUsesLargeFontSize = async (png: Buffer) => {
  const { data, info } = await sharp(png)
    .extract({ left: 300, top: 180, width: 380, height: 300 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  let rightmostPixel = -1

  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const offset = (y * info.width + x) * info.channels
      const visible = isWhitePixel(data, offset)

      if (visible) rightmostPixel = Math.max(rightmostPixel, x + 300)
    }
  }

  // x=600 separates the right edges at 48px (about x=570) and 56px (about x=650).
  return rightmostPixel > 600
}

const greenBounds = async (png: Buffer) => {
  const { data, info } = await sharp(png)
    .raw()
    .toBuffer({ resolveWithObject: true })
  let left = info.width
  let top = info.height
  let right = -1
  let bottom = -1

  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const offset = (y * info.width + x) * info.channels
      const red = data[offset] ?? 0
      const green = data[offset + 1] ?? 0
      const blue = data[offset + 2] ?? 0

      if (green > 100 && green > red * 1.4 && green > blue * 1.4) {
        left = Math.min(left, x)
        top = Math.min(top, y)
        right = Math.max(right, x)
        bottom = Math.max(bottom, y)
      }
    }
  }

  return { left, top, right, bottom }
}

const rawRegion = (
  png: Buffer,
  left: number,
  top: number,
  width: number,
  height: number,
) => sharp(png).extract({ left, top, width, height }).raw().toBuffer()

const leftColumnChanged = async (first: Buffer, second: Buffer) =>
  !(await rawRegion(first, 80, 80, 600, 470)).equals(
    await rawRegion(second, 80, 80, 600, 470),
  )

const outputDifferences = (base: Buffer, first: Buffer, second: Buffer) => [
  base.equals(first),
  base.equals(second),
]

const leftColumnDifferences = async (
  base: Buffer,
  first: Buffer,
  second: Buffer,
) => [
  await leftColumnChanged(base, first),
  await leftColumnChanged(base, second),
]

const readPixel = async (png: Buffer, x: number, y: number) => {
  const { data, info } = await sharp(png)
    .extract({ left: x, top: y, width: 1, height: 1 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return [data[0], data[1], data[2], info.channels]
}

const pngGeometry = async (png: Buffer) => {
  const metadata = await sharp(png).metadata()
  return [metadata.width, metadata.height]
}

const graphicGeometry = async (
  png: Buffer,
  sourceWidth: number,
  sourceHeight: number,
) => {
  const metadata = await sharp(png).metadata()
  const bounds = await greenBounds(png)
  const imageWidth = bounds.right - bounds.left + 1
  const imageHeight = bounds.bottom - bounds.top + 1
  const scale = Math.min(400 / sourceWidth, 400 / sourceHeight)
  const fittedWidth = Math.round(sourceWidth * scale)
  const fittedHeight = Math.round(sourceHeight * scale)
  const left = 720 + Math.floor((400 - fittedWidth) / 2)
  const top = 115 + Math.floor((400 - fittedHeight) / 2)
  return [
    metadata.width,
    metadata.height,
    Math.abs(imageWidth / imageHeight / (sourceWidth / sourceHeight) - 1) <
      0.03,
    bounds.left === left &&
      bounds.top === top &&
      bounds.right === left + fittedWidth - 1 &&
      bounds.bottom === top + fittedHeight - 1,
  ]
}

const svgGeometry = async (png: Buffer) => {
  const bounds = await greenBounds(png)
  const width = bounds.right - bounds.left + 1
  const height = bounds.bottom - bounds.top + 1
  return [
    Math.round((width / height) * 100) / 100,
    Math.round((bounds.left + bounds.right) / 2),
    Math.round((bounds.top + bounds.bottom) / 2),
  ]
}

const transparencySummary = async (composited: Buffer, plain: Buffer) => {
  const transparentPixel = await readPixel(composited, 720, 315)
  const plainTransparentArea = await readPixel(plain, 720, 315)
  const translucentPixel = await readPixel(composited, 1000, 315)
  const backgroundPixel = await readPixel(plain, 1000, 315)
  return [
    transparentPixel.slice(0, 3).join(',') ===
      plainTransparentArea.slice(0, 3).join(','),
    (translucentPixel[1] ?? 0) > (backgroundPixel[1] ?? 0) &&
      (translucentPixel[1] ?? 0) < 255,
  ]
}

const columnSummary = async (empty: Buffer, filled: Buffer) => {
  const emptyOutsideColumn = await rawRegion(empty, 680, 80, 520, 470)
  const filledOutsideColumn = await rawRegion(filled, 680, 80, 520, 470)
  const { data, info } = await sharp(filled)
    .extract({ left: 80, top: 20, width: 600, height: 610 })
    .raw()
    .toBuffer({ resolveWithObject: true })
  let minY = 630
  let maxY = -1
  let foregroundPixels = 0

  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const offset = (y * info.width + x) * info.channels
      const red = data[offset] ?? 0
      const green = data[offset + 1] ?? 0
      const blue = data[offset + 2] ?? 0
      if (red + green + blue > 180) {
        minY = Math.min(minY, y + 20)
        maxY = Math.max(maxY, y + 20)
        foregroundPixels += 1
      }
    }
  }

  return [
    emptyOutsideColumn.equals(filledOutsideColumn),
    foregroundPixels > 0,
    minY >= 80 && maxY < 550,
  ]
}

describe('renderOgImage', () => {
  it('renders the graphic title space at 0.227em', async () => {
    const filename = 'clear.png'
    await writeEmptyGraphic(filename)

    const result = await render({
      id: 'sample-post',
      data: { title: 'A A', ogImageGraphic: filename },
    })

    if ('error' in result) throw new Error(result.error)

    // At 56px, the A advance (0.6em) plus the space (0.227em) is 46.312px, rounded to 46px.
    expect(await titleGlyphStartDistance(result)).toEqual(46)
  })

  it('fits a title on one line at 600px with a 0.227em space', async () => {
    const filename = 'clear.png'
    await writeEmptyGraphic(filename)

    // At 56px, this title fits the 600px column with a 0.227em space (583.9px) but not with
    // a 0.6em space (604.8px); each word also fits a narrower column on its own line.
    const natural = await render({
      id: 'sample-post',
      data: {
        title: 'ABCDEFGH IJKLMNOPQ',
        ogImageGraphic: filename,
      },
    })
    const explicit = await render({
      id: 'sample-post',
      data: {
        title: 'ABCDEFGH\nIJKLMNOPQ',
        ogImageGraphic: filename,
      },
    })

    if ('error' in natural) throw new Error(natural.error)
    if ('error' in explicit) throw new Error(explicit.error)

    expect(natural.equals(explicit)).toEqual(false)
  })

  it('uses the 56px title size when 17 letters fit the 600px column', async () => {
    const filename = 'clear.png'
    await writeEmptyGraphic(filename)

    const result = await render({
      id: 'sample-post',
      data: { title: 'ABCDEFGHIJKLMNOPQ', ogImageGraphic: filename },
    })

    if ('error' in result) throw new Error(result.error)

    expect(await titleUsesLargeFontSize(result)).toEqual(true)
  })

  it('normalizes repeated spaces and NBSP in graphic titles', async () => {
    const filename = 'clear.png'
    await writeEmptyGraphic(filename)

    const normalized = await render({
      id: 'sample-post',
      data: { title: 'Small Tools for Robots', ogImageGraphic: filename },
    })
    const repeatedSpaces = await render({
      id: 'sample-post',
      data: { title: 'Small  Tools  for  Robots', ogImageGraphic: filename },
    })
    const nonBreakingSpaces = await render({
      id: 'sample-post',
      data: {
        title: 'Small\u00a0Tools\u00a0for\u00a0Robots',
        ogImageGraphic: filename,
      },
    })

    if ('error' in normalized) throw new Error(normalized.error)
    if ('error' in repeatedSpaces) throw new Error(repeatedSpaces.error)
    if ('error' in nonBreakingSpaces) throw new Error(nonBreakingSpaces.error)

    expect(
      outputDifferences(normalized, repeatedSpaces, nonBreakingSpaces),
    ).toEqual([true, true])
  })

  it('preserves explicit line breaks when normalizing graphic title spaces', async () => {
    const filename = 'clear.png'
    await writeEmptyGraphic(filename)

    const normalized = await render({
      id: 'sample-post',
      data: { title: 'A \nB', ogImageGraphic: filename },
    })
    const repeatedSpaces = await render({
      id: 'sample-post',
      data: { title: 'A  \nB', ogImageGraphic: filename },
    })
    const singleLine = await render({
      id: 'sample-post',
      data: { title: 'A B', ogImageGraphic: filename },
    })

    if ('error' in normalized) throw new Error(normalized.error)
    if ('error' in repeatedSpaces) throw new Error(repeatedSpaces.error)
    if ('error' in singleLine) throw new Error(singleLine.error)

    expect(outputDifferences(repeatedSpaces, normalized, singleLine)).toEqual([
      true,
      false,
    ])
  })

  it('keeps the 1200x630 PNG output when no graphic is specified', async () => {
    const result = await render({
      id: 'sample-post',
      data: { title: 'A sample article', tags: ['sample'] },
    })

    if ('error' in result) throw new Error(result.error)

    expect(await pngGeometry(result)).toEqual([1200, 630])
  })

  it('draws the title and tags when no graphic is specified', async () => {
    const blank = await render({
      id: 'sample-post',
      data: { title: '' },
    })
    const titled = await render({
      id: 'sample-post',
      data: { title: 'A sample article' },
    })
    const tagged = await render({
      id: 'sample-post',
      data: { title: '', tags: ['sample'] },
    })

    if ('error' in blank) throw new Error(blank.error)
    if ('error' in titled) throw new Error(titled.error)
    if ('error' in tagged) throw new Error(tagged.error)

    expect(outputDifferences(blank, titled, tagged)).toEqual([false, false])
  })

  it.each([
    {
      name: 'portrait PNG',
      filename: 'portrait.png',
      width: 40,
      height: 80,
      format: 'png' as const,
    },
    {
      name: 'landscape JPEG',
      filename: 'landscape.jpg',
      width: 160,
      height: 80,
      format: 'jpeg' as const,
    },
    {
      name: 'square WebP',
      filename: 'square.webp',
      width: 80,
      height: 80,
      format: 'webp' as const,
    },
  ])(
    'contains and centers a $name graphic without changing its aspect ratio',
    async (fixture) => {
      await writeRaster(
        fixture.filename,
        fixture.width,
        fixture.height,
        fixture.format,
      )
      const result = await render({
        id: 'sample-post',
        data: {
          title: 'A sample article',
          ogImageGraphic: fixture.filename,
        },
      })

      if ('error' in result) throw new Error(result.error)

      const expected = [1200, 630, true, true]
      expect(
        await graphicGeometry(result, fixture.width, fixture.height),
      ).toEqual(expected)
    },
  )

  it('auto-orients an EXIF-rotated raster before resizing it', async () => {
    const filename = 'oriented.jpeg'
    await sharp({
      create: {
        width: 160,
        height: 80,
        channels: 4,
        background: '#00ff00',
      },
    })
      .withMetadata({ orientation: 6 })
      .jpeg({ quality: 100 })
      .toFile(join(graphicDirectory, filename))

    const result = await render({
      id: 'sample-post',
      data: { title: 'A sample article', ogImageGraphic: filename },
    })
    if ('error' in result) throw new Error(result.error)

    expect(await graphicGeometry(result, 80, 160)).toEqual([
      1200,
      630,
      true,
      true,
    ])
  })

  it('renders an SVG with only a viewBox as a vector graphic', async () => {
    const filename = 'vector.svg'
    const source =
      '<svg viewBox="0 0 80 40"><rect width="80" height="40" fill="#00ff00" /></svg>'
    await writeFile(join(graphicDirectory, filename), source)
    const result = await render({
      id: 'sample-post',
      data: { title: 'A sample article', ogImageGraphic: filename },
    })

    if ('error' in result) throw new Error(result.error)

    expect(await svgGeometry(result)).toEqual([2, 920, 315])
  })

  it('preserves transparent pixels while compositing a translucent raster graphic', async () => {
    const filename = 'transparent.png'
    const width = 64
    const height = 64
    const pixels = Buffer.alloc(width * height * 4)
    for (let y = 0; y < height; y += 1) {
      for (let x = width / 2; x < width; x += 1) {
        const offset = (y * width + x) * 4
        pixels[offset] = 0
        pixels[offset + 1] = 255
        pixels[offset + 2] = 0
        pixels[offset + 3] = 128
      }
    }
    await sharp(pixels, {
      raw: { width, height, channels: 4 },
    })
      .png()
      .toFile(join(graphicDirectory, filename))

    const plain = await render({
      id: 'sample-post',
      data: { title: 'A sample article' },
    })
    const composited = await render({
      id: 'sample-post',
      data: { title: 'A sample article', ogImageGraphic: filename },
    })
    if ('error' in plain) throw new Error(plain.error)
    if ('error' in composited) throw new Error(composited.error)

    expect(await transparencySummary(composited, plain)).toEqual([true, true])
  })

  it.each([
    {
      name: 'long title',
      title:
        'A surprisingly long title with enough words to wrap through several lines and remain within the narrow content column',
      tags: ['layout', 'article'],
    },
    {
      name: 'unbroken title',
      title: 'x'.repeat(144),
      tags: ['alpha', 'beta', 'gamma'],
    },
    {
      name: 'multiple tags',
      title: 'A sample article',
      tags: Array.from(
        { length: 12 },
        (_, index) => `tag-${String(index + 1)}`,
      ),
    },
    {
      name: 'long tag',
      title: 'A sample article',
      tags: ['long-tag-'.repeat(9)],
    },
    {
      name: 'Japanese long title',
      title: '夏の読書会で『Small Tools for Curious Robots』を紹介します',
      tags: ['読書会', 'Design Notes', 'DIY', '創作'],
    },
  ])('keeps a $name inside the left column', async (fixture) => {
    const filename = 'clear.png'
    await writeEmptyGraphic(filename)

    const empty = await render({
      id: 'sample-post',
      data: { title: '', ogImageGraphic: filename },
    })
    const filled = await render({
      id: 'sample-post',
      data: {
        title: fixture.title,
        tags: fixture.tags,
        ogImageGraphic: filename,
      },
    })
    if ('error' in empty) throw new Error(empty.error)
    if ('error' in filled) throw new Error(filled.error)

    expect(await columnSummary(empty, filled)).toEqual([true, true, true])
  })

  it('draws the title and tags in the graphic layout', async () => {
    const filename = 'clear.png'
    await writeEmptyGraphic(filename)

    const empty = await render({
      id: 'sample-post',
      data: { title: '', ogImageGraphic: filename },
    })
    const titled = await render({
      id: 'sample-post',
      data: { title: 'A sample article', ogImageGraphic: filename },
    })
    const tagged = await render({
      id: 'sample-post',
      data: { title: '', tags: ['sample'], ogImageGraphic: filename },
    })

    if ('error' in empty) throw new Error(empty.error)
    if ('error' in titled) throw new Error(titled.error)
    if ('error' in tagged) throw new Error(tagged.error)

    expect(await leftColumnDifferences(empty, titled, tagged)).toEqual([
      true,
      true,
    ])
  })

  it('renders Japanese phrases as explicit line breaks', async () => {
    const filename = 'clear.png'
    await writeEmptyGraphic(filename)

    const wrapped = await render({
      id: 'sample-post',
      data: { title: 'はじめての小型潜水艦づくり', ogImageGraphic: filename },
    })
    const explicit = await render({
      id: 'sample-post',
      data: {
        title: 'はじめての\n小型潜水艦づくり',
        ogImageGraphic: filename,
      },
    })

    if ('error' in wrapped) throw new Error(wrapped.error)
    if ('error' in explicit) throw new Error(explicit.error)

    expect(wrapped).toEqual(explicit)
  })

  it('reports a graphic decode failure with the post id and filename', async () => {
    const filename = 'broken.png'
    await writeFile(join(graphicDirectory, filename), 'not an image')

    const result = await render({
      id: 'sample-post',
      data: { title: 'A sample article', ogImageGraphic: filename },
    })

    expect(result).toEqual({
      error:
        'Unable to render OG image for post "sample-post" with graphic "broken.png".',
    })
  })
})

describe('getOgImageGraphicUrl', () => {
  it.each([
    '',
    '../graphic.svg',
    'nested/graphic.svg',
    '/absolute/graphic.svg',
    'nested\\graphic.svg',
    'C:\\graphic.svg',
  ])('rejects a filename containing a directory: %s', async (filename) => {
    const result = await getOgImageGraphicUrl(
      'sample-post',
      filename,
      graphicDirectory,
    ).match(
      (url) => ({ url }),
      (error) => ({ error: error.message }),
    )

    const expected = {
      error: `OG graphic for post "sample-post" has invalid filename "${filename}".`,
    }
    expect(result).toEqual(expected)
  })

  it('reports a missing file with the post id and filename', async () => {
    const result = await getOgImageGraphicUrl(
      'sample-post',
      'missing.svg',
      graphicDirectory,
    ).match(
      (url) => ({ url }),
      (error) => ({ error: error.message }),
    )

    const expected = {
      error: 'Unable to read OG graphic "missing.svg" for post "sample-post".',
    }
    expect(result).toEqual(expected)
  })

  it('changes the URL when the graphic content changes', async () => {
    const filename = 'versioned.svg'
    const firstContent = '<svg viewBox="0 0 1 1"><rect fill="#111" /></svg>'
    const secondContent = '<svg viewBox="0 0 1 1"><rect fill="#222" /></svg>'
    await writeFile(join(graphicDirectory, filename), firstContent)
    const first = await getOgImageGraphicUrl(
      'sample-post',
      filename,
      graphicDirectory,
    ).match(
      (url) => url,
      (error) => error.message,
    )
    await writeFile(join(graphicDirectory, filename), secondContent)
    const second = await getOgImageGraphicUrl(
      'sample-post',
      filename,
      graphicDirectory,
    ).match(
      (url) => url,
      (error) => error.message,
    )

    const expected = [
      `/og/sample-post.png?v=${createHash('sha256').update(firstContent).digest('hex')}`,
      `/og/sample-post.png?v=${createHash('sha256').update(secondContent).digest('hex')}`,
    ]
    expect(`${first}\n${second}`).toEqual(`${expected[0]}\n${expected[1]}`)
  })
})
