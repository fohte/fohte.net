import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { startSectionViewTracking } from '#lib/track-section-views'

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = []

  readonly root = null
  readonly rootMargin = ''
  readonly scrollMargin = ''
  readonly thresholds: number[] = []
  readonly observe = vi.fn()
  readonly unobserve = vi.fn()
  readonly disconnect = vi.fn()

  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    MockIntersectionObserver.instances.push(this)
  }

  trigger(target: Element, intersectionRatio: number) {
    this.callback(
      [
        Object.assign(new IntersectionObserverEntry(), {
          target,
          intersectionRatio,
        }),
      ],
      this,
    )
  }

  takeRecords(): IntersectionObserverEntry[] {
    return []
  }
}

function required<T>(value: T | null, name: string): T {
  if (value === null) throw new Error(`Missing ${name}`)
  return value
}

describe('startSectionViewTracking', () => {
  const originalGtag = window.gtag
  let gtag: ReturnType<typeof vi.fn<NonNullable<Window['gtag']>>>

  beforeEach(() => {
    document.body.innerHTML = ''
    MockIntersectionObserver.instances = []
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
    window.location.hash = ''
    gtag = vi.fn<NonNullable<Window['gtag']>>()
    window.gtag = gtag
  })

  afterEach(() => {
    window.gtag = originalGtag
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('sends once after an anchor jump settles and reports only headings visible at rest', () => {
    vi.useFakeTimers()
    document.body.innerHTML = `
      <div class="article-body">
        <h2 id="before">Before</h2>
        <h2 id="destination">Destination</h2>
      </div>
      <a href="#destination">Jump</a>
    `
    const root = required(
      document.querySelector<HTMLElement>('.article-body'),
      'article body',
    )
    const before = required(
      root.querySelector<HTMLElement>('#before'),
      'before heading',
    )
    const destination = required(
      root.querySelector<HTMLElement>('#destination'),
      'destination heading',
    )
    vi.spyOn(before, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 5, 200, 30),
    )
    vi.spyOn(destination, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 50, 200, 30),
    )
    const stop = startSectionViewTracking(
      [
        { headingId: 'before', sectionId: 'before' },
        { headingId: 'destination', sectionId: 'destination' },
      ],
      root,
    )
    const observer = required(
      MockIntersectionObserver.instances[0] ?? null,
      'observer',
    )

    required(document.querySelector('a'), 'jump link').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    )
    observer.trigger(before, 1)
    observer.trigger(destination, 1)
    document.dispatchEvent(new Event('scrollend'))
    observer.trigger(destination, 1)

    expect(gtag.mock.calls).toEqual([
      ['event', 'section_view', { section_id: 'destination' }],
    ])

    stop()
  })

  it('uses the 40px safe area, threshold, and unobserves a heading after its event', () => {
    document.body.innerHTML =
      '<div class="article-body"><h2 id="topic">Topic</h2></div>'
    const root = required(
      document.querySelector<HTMLElement>('.article-body'),
      'article body',
    )
    const target = required(
      root.querySelector<HTMLElement>('#topic'),
      'topic heading',
    )
    const stop = startSectionViewTracking(
      [{ headingId: 'topic', sectionId: 'topic' }],
      root,
    )
    const observer = required(
      MockIntersectionObserver.instances[0] ?? null,
      'observer',
    )

    observer.trigger(target, 0.49)
    observer.trigger(target, 0.5)
    observer.trigger(target, 0.8)

    expect(gtag.mock.calls).toEqual([
      ['event', 'section_view', { section_id: 'topic' }],
    ])

    stop()
  })

  it('uses an idle timer when scrollend is unavailable', () => {
    vi.useFakeTimers()
    document.body.innerHTML = `
      <div class="article-body"><h2 id="destination">Destination</h2></div>
      <a href="#destination">Jump</a>
    `
    const root = required(
      document.querySelector<HTMLElement>('.article-body'),
      'article body',
    )
    const target = required(
      root.querySelector<HTMLElement>('#destination'),
      'destination heading',
    )
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 50, 200, 30),
    )
    const stop = startSectionViewTracking(
      [{ headingId: 'destination', sectionId: 'destination' }],
      root,
    )

    required(document.querySelector('a'), 'jump link').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    )
    vi.advanceTimersByTime(181)

    expect(gtag.mock.calls).toEqual([
      ['event', 'section_view', { section_id: 'destination' }],
    ])
    stop()
  })

  it('waits for initial anchor positioning before measuring visible headings', () => {
    vi.useFakeTimers()
    document.body.innerHTML =
      '<div class="article-body"><h2 id="destination">Destination</h2></div>'
    const root = required(
      document.querySelector<HTMLElement>('.article-body'),
      'article body',
    )
    const target = required(
      root.querySelector<HTMLElement>('#destination'),
      'destination heading',
    )
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 50, 200, 30),
    )
    window.location.hash = '#destination'
    const stop = startSectionViewTracking(
      [{ headingId: 'destination', sectionId: 'destination' }],
      root,
    )
    window.dispatchEvent(new Event('load'))
    vi.advanceTimersByTime(181)

    expect(gtag.mock.calls).toEqual([
      ['event', 'section_view', { section_id: 'destination' }],
    ])
    stop()
  })

  it('does not send or throw when gtag is missing', () => {
    document.body.innerHTML =
      '<div class="article-body"><h2 id="topic">Topic</h2></div>'
    const root = required(
      document.querySelector<HTMLElement>('.article-body'),
      'article body',
    )
    const target = required(
      root.querySelector<HTMLElement>('#topic'),
      'topic heading',
    )
    window.gtag = undefined
    const stop = startSectionViewTracking(
      [{ headingId: 'topic', sectionId: 'topic' }],
      root,
    )
    const observer = required(
      MockIntersectionObserver.instances[0] ?? null,
      'observer',
    )

    observer.trigger(target, 1)
    expect(gtag.mock.calls).toEqual([])

    stop()
  })
})
