import { runInNewContext } from 'node:vm'

import { describe, expect, it } from 'vitest'

import { createGaDisableScript } from '#lib/ga-disable-script'

const measurementId = 'G-EXAMPLE1234'

const runScript = (hostname: string) => {
  const script = createGaDisableScript(measurementId).replace(
    /^\s*<script>|<\/script>\s*$/g,
    '',
  )
  const window = {}

  runInNewContext(script, { location: { hostname }, window })

  return window
}

describe('createGaDisableScript', () => {
  it.each([
    ['localhost', { 'ga-disable-G-EXAMPLE1234': true }],
    ['127.0.0.1', { 'ga-disable-G-EXAMPLE1234': true }],
    ['preview.pages.dev', { 'ga-disable-G-EXAMPLE1234': true }],
    ['nested.preview.pages.dev', { 'ga-disable-G-EXAMPLE1234': true }],
    ['fohte.net', {}],
    ['reader.translate.example', {}],
    ['pages.dev.example.com', {}],
    ['notlocalhost', {}],
  ])('sets GA4 disabled state for %s', (hostname, expected) => {
    expect(runScript(hostname)).toEqual(expected)
  })
})
