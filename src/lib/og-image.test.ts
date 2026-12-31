// @vitest-environment node

import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { renderOgImage } from '#lib/og-image'
import { getOgImageGraphicUrl } from '#lib/og-image-graphic'
import { layoutOgTitle } from '#lib/og-title-wrap'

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
  !(await rawRegion(first, 80, 80, 520, 470)).equals(
    await rawRegion(second, 80, 80, 520, 470),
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

const estimateTitleWidth = (text: string) =>
  Array.from(text).reduce((width, character) => {
    if (/\s/u.test(character)) return width + 15
    if (
      /\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Han}/u.test(character)
    ) {
      return width + 56
    }
    if (/\p{Number}/u.test(character)) return width + 34
    if (/\p{Script=Latin}/u.test(character)) return width + 31
    return width + 28
  }, 0)

const graphicGeometry = async (
  png: Buffer,
  sourceWidth: number,
  sourceHeight: number,
) => {
  const metadata = await sharp(png).metadata()
  const bounds = await greenBounds(png)
  const imageWidth = bounds.right - bounds.left + 1
  const imageHeight = bounds.bottom - bounds.top + 1
  return [
    metadata.width,
    metadata.height,
    Math.abs(imageWidth / imageHeight / (sourceWidth / sourceHeight) - 1) <
      0.03,
    Math.abs((bounds.left + bounds.right) / 2 - 880) <= 1 &&
      Math.abs((bounds.top + bounds.bottom) / 2 - 315) <= 1,
    bounds.left >= 640 &&
      bounds.right < 1120 &&
      bounds.top >= 80 &&
      bounds.bottom < 550,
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
  const transparentPixel = await readPixel(composited, 704, 315)
  const plainTransparentArea = await readPixel(plain, 704, 315)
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
  const emptyOutsideColumn = await rawRegion(empty, 600, 80, 520, 470)
  const filledOutsideColumn = await rawRegion(filled, 600, 80, 520, 470)
  const { data, info } = await sharp(filled)
    .extract({ left: 80, top: 20, width: 520, height: 610 })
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
  it.each([
    {
      name: 'Japanese',
      title: 'はじめての小型潜水艦づくり',
      expected: ['はじめての', '小型潜水艦づくり'],
    },
    {
      name: 'Japanese',
      title: '小さく組み立てて長く使う木工の工夫',
      expected: ['小さく組み立てて', '長く使う木工の工夫'],
    },
    {
      name: 'English',
      title: 'A Pocket Guide to Quiet Paper Airplanes',
      expected: ['A Pocket Guide to', 'Quiet Paper', 'Airplanes'],
    },
    {
      name: 'mixed-language',
      title: 'AI の記録から始める小さな工作机',
      expected: ['AI\u00a0の記録から', '始める小さな工作机'],
    },
    {
      name: 'numbered Japanese',
      title: '2030 年の小さな木製船を作る',
      expected: ['2030\u00a0年の小さな', '木製船を作る'],
    },
  ])('wraps a $name title at phrase boundaries', ({ title, expected }) => {
    expect(layoutOgTitle(title, 520, estimateTitleWidth).lines).toEqual(
      expected,
    )
  })

  it('reports the width of an unbroken title that exceeds the column', () => {
    const title = 'z'.repeat(48)

    expect(layoutOgTitle(title, 520, estimateTitleWidth)).toEqual({
      lines: [title],
      widestUnbreakableWidth: 1488,
    })
  })

  it('omits trailing whitespace from title lines', () => {
    expect(
      layoutOgTitle('A short title   ', 520, estimateTitleWidth).lines,
    ).toEqual(['A short title'])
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

      const expected = [1200, 630, true, true, true]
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

    expect(await svgGeometry(result)).toEqual([2, 880, 315])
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
      title: '架空の工作室で小さな木製ロボットを組み立てる記録',
      tags: ['読書会', 'Design Notes', 'DIY', '創作'],
    },
  ])('keeps a $name inside the left column', async (fixture) => {
    const filename = 'clear.png'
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
