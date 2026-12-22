/**
 * Layout for foldables (iPhone Duo first) and the small-tablet widths between a
 * phone and a desktop.
 *
 * Duo sizes in points: closed 466x678, open 951x669 (669x951 turned). Closed, and
 * open in landscape, the clock and camera live in a strip down ONE SIDE of the
 * screen (~84pt) rather than across the top, so its safe areas are lopsided.
 *
 * Two independent ideas come out of that:
 *  - SPLIT: enough room for two pages side by side. The CSS in index.css
 *    ("Foldables") repeats this query; keep the two in step.
 *  - RAIL: the tab bar stands up inside the side strip (space no content can use)
 *    instead of taking 68px off the bottom of a short screen.
 */
export const SPLIT_QUERY = '(min-width: 1000px), (min-width: 840px) and (min-height: 500px)'
/** Split, but too narrow for the desktop sidebar: an open Duo in landscape. */
const BOOK_QUERY = '(min-width: 840px) and (max-width: 999.98px) and (min-height: 500px)'

export type Rail = 'start' | 'end' | null

/** Narrower than any side strip, wider than a rounded-corner inset. */
const STRIP_MIN = 60

/**
 * A strip is LOPSIDED. A notched iPhone in landscape reports the same inset on
 * both sides, and there the bottom bar is still right.
 */
export function railFor(left: number, right: number, isBook: boolean): Rail {
  if (right >= STRIP_MIN && left < right / 2) return 'end'
  if (left >= STRIP_MIN && right < left / 2) return 'start'
  return isBook ? 'end' : null
}

/**
 * Keep <html data-rail> true to the screen we're on. CSS can use env() but can't
 * branch on it, so a hidden probe sized BY the insets is watched instead: folding,
 * unfolding and rotating all resize it.
 */
export function watchFoldable(): void {
  if (typeof window.matchMedia !== 'function') return
  const probe = document.createElement('div')
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText =
    'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;'
    + 'width:env(safe-area-inset-right,0px);height:env(safe-area-inset-left,0px)'
  document.body.appendChild(probe)

  const book = window.matchMedia(BOOK_QUERY)
  const apply = () => {
    const rail = railFor(probe.offsetHeight, probe.offsetWidth, book.matches)
    if (rail) document.documentElement.dataset.rail = rail
    else delete document.documentElement.dataset.rail
  }
  apply()
  book.addEventListener('change', apply)
  window.addEventListener('resize', apply)
  if (typeof ResizeObserver === 'function') new ResizeObserver(apply).observe(probe)
}
