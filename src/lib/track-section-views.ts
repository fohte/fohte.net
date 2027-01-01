import { phoneTocReadingBarHeight } from '#lib/phone-toc'
import type { SectionViewEntry } from '#lib/section-view-ids'

type SectionViewIdentifier = Pick<SectionViewEntry, 'headingId' | 'sectionId'>

const scrollIdleDelay = 180

declare global {
  interface Window {
    gtag?: (
      command: 'event',
      eventName: 'section_view',
      params: { section_id: string },
    ) => void
  }
}

export function startSectionViewTracking(
  entries: SectionViewIdentifier[],
  root: HTMLElement,
): () => void {
  const headings = entries
    .map((entry) => {
      const element = document.getElementById(entry.headingId)
      if (!(element instanceof HTMLElement) || !root.contains(element))
        return null
      return { ...entry, element }
    })
    .filter((entry) => entry !== null)
  const remaining = new Set(headings)
  let paused = window.location.hash !== ''
  let idleTimer: number | undefined
  let disposed = false

  const send = (heading: (typeof headings)[number]) => {
    if (disposed || document.visibilityState !== 'visible') return
    if (window.gtag === undefined) return

    window.gtag('event', 'section_view', { section_id: heading.sectionId })
    remaining.delete(heading)
    observer.unobserve(heading.element)
  }

  const observer = new IntersectionObserver(
    (observations) => {
      if (disposed || paused || document.visibilityState !== 'visible') return
      for (const observation of observations) {
        const heading = headings.find(
          ({ element }) => element === observation.target,
        )
        if (
          heading &&
          remaining.has(heading) &&
          observation.intersectionRatio >= 0.5
        ) {
          send(heading)
        }
      }
    },
    {
      rootMargin: window.matchMedia('(max-width: 1023px)').matches
        ? `-${String(phoneTocReadingBarHeight)}px 0px 0px 0px`
        : '0px 0px 0px 0px',
      threshold: [0.5],
    },
  )

  const observeRemaining = () => {
    for (const heading of remaining) observer.observe(heading.element)
  }

  const finishPause = () => {
    if (!paused || disposed) return
    paused = false
    if (idleTimer !== undefined) window.clearTimeout(idleTimer)
    idleTimer = undefined
    if (document.visibilityState === 'visible') observeRemaining()
  }

  const scheduleFinish = () => {
    if (idleTimer !== undefined) window.clearTimeout(idleTimer)
    idleTimer = window.setTimeout(finishPause, scrollIdleDelay)
  }

  const pauseUntilSettled = () => {
    if (disposed) return
    paused = true
    observer.disconnect()
    scheduleFinish()
  }

  const onScroll = () => {
    if (paused) scheduleFinish()
  }
  const onScrollEnd = () => {
    finishPause()
  }
  const onVisibilityChange = () => {
    if (document.visibilityState !== 'visible') {
      observer.disconnect()
      return
    }
    if (!paused && !disposed) {
      observer.disconnect()
      observeRemaining()
    }
  }
  const onClick = (event: MouseEvent) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const link = target.closest<HTMLAnchorElement>('a[href]')
    if (!link) return
    const destination = new URL(link.href, window.location.href)
    if (
      destination.origin === window.location.origin &&
      destination.pathname === window.location.pathname &&
      destination.search === window.location.search &&
      destination.hash !== ''
    ) {
      pauseUntilSettled()
    }
  }

  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('scrollend', onScrollEnd)
  document.addEventListener('click', onClick, true)
  document.addEventListener('visibilitychange', onVisibilityChange)

  if (paused) {
    if (document.readyState === 'complete') scheduleFinish()
    else
      window.addEventListener(
        'load',
        () => {
          scheduleFinish()
        },
        { once: true },
      )
  } else if (document.visibilityState === 'visible') {
    observeRemaining()
  }

  return () => {
    disposed = true
    if (idleTimer !== undefined) window.clearTimeout(idleTimer)
    observer.disconnect()
    window.removeEventListener('scroll', onScroll)
    document.removeEventListener('scrollend', onScrollEnd)
    document.removeEventListener('click', onClick, true)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
}
