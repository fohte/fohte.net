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
  let setVisibilityState: (state: DocumentVisibilityState) => void

  beforeEach(() => {
    document.body.innerHTML = ''
    MockIntersectionObserver.instances = []
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query === '(max-width: 1023px)' && window.innerWidth <= 1023,
      })),
    )
    window.innerWidth = 1280
    const visibilityState = vi
      .spyOn(document, 'visibilityState', 'get')
      .mockReturnValue('visible')
    setVisibilityState = (state) => visibilityState.mockReturnValue(state)
    window.location.hash = ''
    gtag = vi.fn<NonNullable<Window['gtag']>>()
    window.gtag = gtag
  })

  afterEach(() => {
    window.gtag = originalGtag
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('sends once after an anchor jump settles and reports only headings visible at rest', () => {
    vi.useFakeTimers()
    document.body.innerHTML = `
      <div class="article-body">
        <h2 id="before">Before</h2>
        <h1 id="destination">Destination</h1>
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
      new DOMRect(0, 0, 200, 45),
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

  it('sends when at least half of a heading is visible', () => {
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

  it('excludes the reading bar from the mobile observer root', () => {
    window.innerWidth = 1023
    document.body.innerHTML =
      '<div class="article-body"><h2 id="topic">Topic</h2></div>'
    const root = required(
      document.querySelector<HTMLElement>('.article-body'),
      'article body',
    )
    const stop = startSectionViewTracking(
      [{ headingId: 'topic', sectionId: 'topic' }],
      root,
    )
    const observer = required(
      MockIntersectionObserver.instances[0] ?? null,
      'observer',
    )

    expect(observer.options).toEqual({
      rootMargin: '-40px 0px 0px 0px',
      threshold: [0.5],
    })

    stop()
  })

  it('keeps the full viewport in the desktop observer root', () => {
    window.innerWidth = 1280
    document.body.innerHTML =
      '<div class="article-body"><h1 id="intro">Intro</h1></div>'
    const root = required(
      document.querySelector<HTMLElement>('.article-body'),
      'article body',
    )
    const stop = startSectionViewTracking(
      [{ headingId: 'intro', sectionId: 'intro' }],
      root,
    )
    const observer = required(
      MockIntersectionObserver.instances[0] ?? null,
      'observer',
    )

    expect(observer.options).toEqual({
      rootMargin: '0px 0px 0px 0px',
      threshold: [0.5],
    })

    stop()
  })

  it('unobserves a heading after sending its event', () => {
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

    observer.trigger(target, 0.5)

    expect(observer.unobserve.mock.calls).toEqual([[target]])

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
    const observer = required(
      MockIntersectionObserver.instances[0] ?? null,
      'observer',
    )

    required(document.querySelector('a'), 'jump link').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    )
    vi.advanceTimersByTime(181)
    observer.trigger(target, 1)

    expect(gtag.mock.calls).toEqual([
      ['event', 'section_view', { section_id: 'destination' }],
    ])
    stop()
  })

  it('extends the idle timer while scrolling continues', () => {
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
    const observer = required(
      MockIntersectionObserver.instances[0] ?? null,
      'observer',
    )
    const callsDuringScroll: Array<typeof gtag.mock.calls> = []

    required(document.querySelector('a'), 'jump link').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    )
    vi.advanceTimersByTime(100)
    window.dispatchEvent(new Event('scroll'))
    vi.advanceTimersByTime(100)
    callsDuringScroll.push([...gtag.mock.calls])
    window.dispatchEvent(new Event('scroll'))
    vi.advanceTimersByTime(179)
    callsDuringScroll.push([...gtag.mock.calls])
    vi.advanceTimersByTime(1)
    observer.trigger(target, 1)

    const callsAfterIdle = () => [callsDuringScroll, gtag.mock.calls]
    expect(callsAfterIdle()).toEqual([
      [[], []],
      [['event', 'section_view', { section_id: 'destination' }]],
    ])

    stop()
  })

  it('waits for initial anchor positioning before observing headings', () => {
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
    const readyStateSpy = vi
      .spyOn(document, 'readyState', 'get')
      .mockReturnValue('loading')
    window.location.hash = '#destination'
    const stop = startSectionViewTracking(
      [{ headingId: 'destination', sectionId: 'destination' }],
      root,
    )
    const observer = required(
      MockIntersectionObserver.instances[0] ?? null,
      'observer',
    )
    vi.advanceTimersByTime(181)
    const callsBeforeLoad = [...gtag.mock.calls]
    window.dispatchEvent(new Event('load'))
    vi.advanceTimersByTime(181)
    observer.trigger(target, 1)

    const callsAroundLoad = () => [callsBeforeLoad, gtag.mock.calls]
    expect(callsAroundLoad()).toEqual([
      [],
      [['event', 'section_view', { section_id: 'destination' }]],
    ])
    readyStateSpy.mockRestore()
    stop()
  })

  it('sends a desktop h1 that lands at the top from an initial anchor', () => {
    vi.useFakeTimers()
    window.innerWidth = 1280
    document.body.innerHTML =
      '<div class="article-body"><h1 id="intro">Intro</h1></div>'
    const root = required(
      document.querySelector<HTMLElement>('.article-body'),
      'article body',
    )
    const target = required(
      root.querySelector<HTMLElement>('#intro'),
      'intro heading',
    )
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 200, 45),
    )
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('complete')
    window.location.hash = '#intro'
    const stop = startSectionViewTracking(
      [{ headingId: 'intro', sectionId: 'intro' }],
      root,
    )
    const observer = required(
      MockIntersectionObserver.instances[0] ?? null,
      'observer',
    )
    vi.advanceTimersByTime(181)
    const callsBeforeIntersection = [...gtag.mock.calls]
    observer.trigger(target, 1)

    const callsAroundIntersection = () => [
      callsBeforeIntersection,
      gtag.mock.calls,
    ]
    expect(callsAroundIntersection()).toEqual([
      [],
      [['event', 'section_view', { section_id: 'intro' }]],
    ])

    stop()
  })

  it('waits for a hidden tab to become visible before sending an anchor view', () => {
    vi.useFakeTimers()
    window.innerWidth = 1280
    document.body.innerHTML =
      '<div class="article-body"><h1 id="intro">Intro</h1></div>'
    const root = required(
      document.querySelector<HTMLElement>('.article-body'),
      'article body',
    )
    const target = required(
      root.querySelector<HTMLElement>('#intro'),
      'intro heading',
    )
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 200, 45),
    )
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('complete')
    setVisibilityState('hidden')
    window.location.hash = '#intro'
    const stop = startSectionViewTracking(
      [{ headingId: 'intro', sectionId: 'intro' }],
      root,
    )
    const observer = required(
      MockIntersectionObserver.instances[0] ?? null,
      'observer',
    )
    vi.advanceTimersByTime(181)
    observer.trigger(target, 1)
    const callsWhileHidden = [...gtag.mock.calls]
    setVisibilityState('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    observer.trigger(target, 1)
    observer.trigger(target, 1)

    const callsAcrossVisibility = () => [
      callsWhileHidden,
      gtag.mock.calls,
      observer.observe.mock.calls,
      observer.unobserve.mock.calls,
    ]
    expect(callsAcrossVisibility()).toEqual([
      [],
      [['event', 'section_view', { section_id: 'intro' }]],
      [[target]],
      [[target]],
    ])

    stop()
  })

  it('ignores queued intersection callbacks after stopping', () => {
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
    stop()
    observer.trigger(target, 1)

    expect(gtag.mock.calls).toEqual([])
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
