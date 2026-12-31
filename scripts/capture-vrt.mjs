import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

import { chromium } from 'playwright'

const baseUrl = 'http://127.0.0.1:4321'
const screenshotsDirectory = path.resolve('__screenshots__/fohte-net')
const pages = [
  { name: 'home', path: '/' },
  { name: 'blog', path: '/blog' },
  { name: 'tag-visual-regression', path: '/blog/tags/visual-regression' },
  { name: 'article-components', path: '/blog/posts/vrt-components' },
  { name: 'article-japanese', path: '/blog/posts/vrt-japanese' },
  { name: 'article-long-title', path: '/blog/posts/vrt-long-title' },
  { name: 'article-graphic', path: '/blog/posts/vrt-graphic' },
  {
    name: 'article-graphic-image',
    path: '/blog/posts/vrt-graphic-image',
  },
  { name: 'article-minimal', path: '/blog/posts/vrt-minimal' },
  { name: 'article-phone-toc', path: '/blog/posts/vrt-phone-toc' },
]
const speakerDeckFixture = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <style>
      html, body {
        width: 100%;
        height: 100%;
        margin: 0;
        background: transparent;
      }
      body {
        box-sizing: border-box;
        display: grid;
        grid-template-columns: 1fr 1fr;
        align-items: center;
        gap: 8%;
        padding: 8%;
        color: #312e81;
        font: 700 clamp(18px, 4vw, 48px)/1.1 Arial, sans-serif;
      }
      h1 { margin: 0; }
      .shape {
        aspect-ratio: 1;
        border-radius: 24%;
        background: #f97316;
        transform: rotate(12deg);
      }
    </style>
  </head>
  <body>
    <h1>Fixture deck</h1>
    <div class="shape" aria-hidden="true"></div>
  </body>
</html>`
// Image removes w/h before requests, so fixture sizes are keyed by pathname.
const generatedImageFixtures = new Map([
  ['/small.svg', { width: 96, height: 96 }],
  ['/wide.svg', { width: 360, height: 90 }],
  ['/tall.svg', { width: 120, height: 240 }],
])
const themes = ['light', 'dark']
const viewports = [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
]

let previewProcess
let browser

function createImageFixture(
  width,
  height,
  circle = {
    x: width / 3,
    y: height / 2,
    radius: Math.min(width, height) / 4,
  },
  triangle = `M${width * 0.55} ${height * 0.75} ${width * 0.75} ${height * 0.25} ${width * 0.95} ${height * 0.75}z`,
) {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#e7e5e4"/>`,
    `<circle cx="${circle.x}" cy="${circle.y}" r="${circle.radius}" fill="#ef4444"/>`,
    `<path d="${triangle}" fill="#292524"/>`,
    '</svg>',
  ].join('')
}

const defaultImageFixture = createImageFixture(
  320,
  180,
  { x: 92, y: 90, radius: 46 },
  'M145 128 205 48l55 80z',
)

async function waitForPreview() {
  const deadline = Date.now() + 60_000

  while (Date.now() < deadline) {
    if (
      previewProcess.exitCode !== null ||
      previewProcess.signalCode !== null
    ) {
      return Promise.reject(
        new Error('Astro preview exited before it was ready.'),
      )
    }

    const response = await fetch(baseUrl).catch(() => null)
    if (response?.ok) return

    await new Promise((resolve) => setTimeout(resolve, 500))
  }

  return Promise.reject(new Error('Timed out waiting for Astro preview.'))
}

async function captureScreenshots() {
  await mkdir(screenshotsDirectory, { recursive: true })

  previewProcess = spawn(
    'pnpm',
    ['exec', 'astro', 'preview', '--host', '127.0.0.1', '--port', '4321'],
    { stdio: 'inherit', env: process.env },
  )
  await waitForPreview()

  browser = await chromium.launch({ headless: true })

  for (const theme of themes) {
    for (const viewport of viewports) {
      const context = await browser.newContext({
        colorScheme: theme,
        deviceScaleFactor: 1,
        reducedMotion: 'reduce',
        timezoneId: 'UTC',
        viewport: { width: viewport.width, height: viewport.height },
      })
      await context.route('https://fixture.invalid/**', (route) => {
        const url = new URL(route.request().url())
        const dimensions = generatedImageFixtures.get(url.pathname)
        const body =
          dimensions != null
            ? createImageFixture(dimensions.width, dimensions.height)
            : defaultImageFixture

        return route.fulfill({ contentType: 'image/svg+xml', body })
      })
      await context.route(
        'https://speakerdeck.com/player/**',
        async (route) => {
          await route.fulfill({
            contentType: 'text/html; charset=utf-8',
            body: speakerDeckFixture,
          })
        },
      )
      await context.route('https://www.googletagmanager.com/**', (route) =>
        route.abort(),
      )
      // Keep screenshot glyph metrics independent of Google Fonts availability.
      await context.route('https://fonts.googleapis.com/**', (route) =>
        route.abort(),
      )
      await context.route('https://fonts.gstatic.com/**', (route) =>
        route.abort(),
      )

      const page = await context.newPage()
      for (const entry of pages) {
        const response = await page.goto(`${baseUrl}${entry.path}`, {
          waitUntil: 'networkidle',
        })
        if (response == null || !response.ok()) {
          return Promise.reject(
            new Error(
              `Failed to load ${entry.path}: ${String(response?.status())}`,
            ),
          )
        }

        await page.evaluate(async () => {
          await document.fonts.ready
        })
        await page.screenshot({
          path: path.join(
            screenshotsDirectory,
            `${entry.name}-${theme}-${viewport.name}.png`,
          ),
          fullPage: true,
          animations: 'disabled',
        })

        if (entry.name === 'article-phone-toc' && viewport.name === 'mobile') {
          await page.locator('.phone-toc__summary').click()
          await page.waitForFunction(() => {
            const details = document.querySelector('.phone-toc details')
            return details instanceof HTMLDetailsElement && !details.open
          })
          await page.locator('.phone-toc__summary').click()
          await page.waitForFunction(() => {
            const details = document.querySelector('.phone-toc details')
            return details instanceof HTMLDetailsElement && details.open
          })

          await page
            .locator('[data-phone-toc-list="top"] a[href="#topic-07a"]')
            .click()
          await page.waitForFunction(() => {
            const toc = document.querySelector('[data-phone-toc-reading]')
            const target = document.getElementById('topic-07a')
            return (
              toc instanceof HTMLElement &&
              !toc.hidden &&
              toc.querySelector('[data-phone-toc-title]')?.textContent ===
                'Topic 07A' &&
              window.location.hash === '#topic-07a' &&
              target != null &&
              Math.abs(target.getBoundingClientRect().top - 56) < 1
            )
          })
          await page.screenshot({
            path: path.join(
              screenshotsDirectory,
              `article-phone-toc-reading-${theme}-mobile.png`,
            ),
            animations: 'disabled',
          })

          const waitForReadingMenu = async (expectedOpen) => {
            await page.waitForFunction((isOpen) => {
              const nav = document.querySelector('[data-phone-toc-nav]')
              const toggle = document.querySelector('[data-phone-toc-toggle]')
              const activeLink = nav?.querySelector('[aria-current="location"]')
              return (
                nav instanceof HTMLElement &&
                nav.hidden === !isOpen &&
                toggle?.getAttribute('aria-expanded') === String(isOpen) &&
                (!isOpen || activeLink != null)
              )
            }, expectedOpen)
          }

          await page.locator('[data-phone-toc-toggle]').click()
          await waitForReadingMenu(true)
          await page.screenshot({
            path: path.join(
              screenshotsDirectory,
              `article-phone-toc-reading-open-${theme}-mobile.png`,
            ),
            animations: 'disabled',
          })

          await page.locator('[data-phone-toc-nav]').evaluate((nav) => {
            nav.scrollTop = nav.scrollHeight
          })
          await page.screenshot({
            path: path.join(
              screenshotsDirectory,
              `article-phone-toc-reading-open-end-${theme}-mobile.png`,
            ),
            animations: 'disabled',
          })

          await page
            .locator('[data-phone-toc-shade]')
            .click({ position: { x: 195, y: 760 } })
          await waitForReadingMenu(false)

          await page.locator('[data-phone-toc-toggle]').click()
          await waitForReadingMenu(true)
          await page.locator('[data-phone-toc-toggle]').click()
          await waitForReadingMenu(false)

          await page.locator('[data-phone-toc-toggle]').click()
          await waitForReadingMenu(true)
          await page.locator('[data-phone-toc-link][href="#topic-02a"]').click()
          await waitForReadingMenu(false)
          await page.waitForFunction(() => {
            if (window.location.hash !== '#topic-02a') return false
            const target = document.getElementById('topic-02a')
            return (
              target != null &&
              Math.abs(target.getBoundingClientRect().top - 56) < 1
            )
          })

          for (const selector of [
            '[data-footnote-ref]',
            '[data-footnote-backref]',
          ]) {
            await page.locator(selector).click()
            await page.waitForFunction((linkSelector) => {
              const link = document.querySelector(linkSelector)
              const href = link?.getAttribute('href')
              const target = href ? document.querySelector(href) : null
              return (
                href != null &&
                window.location.hash === href &&
                target instanceof HTMLElement &&
                getComputedStyle(target).scrollMarginTop === '56px' &&
                target.getBoundingClientRect().top >= 40
              )
            }, selector)
          }
        }
      }

      await context.close()
    }
  }
}

await captureScreenshots()
  .finally(() => {
    previewProcess?.kill()
    return browser?.close()
  })
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
