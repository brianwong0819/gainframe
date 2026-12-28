import { Component, createRef, type ReactNode } from 'react'

import { reachedByBrowser } from '@/ui/history-depth'
import { keptPlace } from '@/ui/place'

import { ReturningPage } from './returning-page'

interface PageBelowProps {
  path: string
  /** The tab that is open, or null while a page below one is. */
  tab: string | null
  /** False while the open tab still reads its data. */
  tabShown: boolean
  /** Called when a tab opens over a page that is not held. */
  onNotHeld: () => void
  children: ReactNode
}

// What a page looked like just before React removed it.
interface PageLeft {
  nodes: ChildNode[]
  /** Where the page starts on the screen, with the window's scroll added back. */
  top: number
  left: number
  width: number
  scrolled: number
  /** The scrollers inside it, which lose their place when they are removed. */
  scrollers: { element: Element; top: number; left: number }[]
}

// Two years of History take 300 ms to lay out again on a slowed device, so a
// row outside the screen keeps only its height.
function emptyRowsOutsideScreen(page: Element): void {
  const rows = [...page.querySelectorAll('li')].map((row) => ({
    row,
    box: row.getBoundingClientRect(),
  }))
  for (const { row, box } of rows) {
    if (box.bottom >= 0 && box.top <= window.innerHeight) continue
    row.style.height = `${String(box.height)}px`
    row.style.contentVisibility = 'hidden'
  }
}

/**
 * The page below a tab. When a link of the app leads from it to a tab, its
 * elements are put back in front, inert, until the tab has read its data
 * (`TabScreens`, L-141). The same on the way back to a page that returns to its
 * place, until it stands there (`ReturningPage`). They are the page's own
 * elements, no longer rendered by React: a page kept alive would follow the new
 * URL and lose its content. After the iPhone's swipe back the screen already
 * shows the page, so nothing is held then. A class, because only
 * `getSnapshotBeforeUpdate` sees the page before it is removed.
 */
export class PageBelow extends Component<PageBelowProps> {
  private readonly page = createRef<HTMLDivElement>()
  private readonly held = createRef<HTMLDivElement>()

  override getSnapshotBeforeUpdate(before: PageBelowProps): PageLeft | null {
    const page = this.page.current
    const { path, tab } = this.props
    if (before.tab !== null || before.path === path || page === null) return null
    if ((tab === null && keptPlace(path) === null) || reachedByBrowser(path)) return null
    const { top, left, width } = page.getBoundingClientRect()
    const scrollers = [...page.querySelectorAll('*')]
      .filter(({ scrollTop, scrollLeft }) => scrollTop !== 0 || scrollLeft !== 0)
      .map((element) => ({ element, top: element.scrollTop, left: element.scrollLeft }))
    emptyRowsOutsideScreen(page)
    return {
      nodes: [...page.childNodes],
      top: top + window.scrollY,
      left,
      width,
      scrolled: window.scrollY,
      scrollers,
    }
  }

  override componentDidUpdate(before: PageBelowProps, _state: unknown, left: PageLeft | null) {
    const held = this.held.current
    if (held === null) return
    if (left !== null) {
      Object.assign(held.style, {
        paddingTop: `${String(left.top)}px`,
        paddingLeft: `${String(left.left)}px`,
        paddingRight: `calc(100% - ${String(left.left + left.width)}px)`,
      })
      held.replaceChildren(...left.nodes)
      held.scrollTop = left.scrolled
      for (const { element, top, left: across } of left.scrollers) element.scrollTo(across, top)
    } else if (before.tab === null && this.props.tab !== null) {
      this.props.onNotHeld()
    } else if (this.props.tabShown) {
      held.replaceChildren()
    }
  }

  private readonly letGo = () => {
    this.held.current?.replaceChildren()
  }

  override render() {
    const { path, tab, children } = this.props
    return (
      <>
        <div ref={this.page}>
          {tab === null ? (
            <ReturningPage key={path} path={path} onReturned={this.letGo}>
              {children}
            </ReturningPage>
          ) : (
            children
          )}
        </div>
        {/* `aria-hidden` says the same as `inert` to readers and tests that miss it. */}
        <div ref={this.held} inert aria-hidden className="held-page" />
      </>
    )
  }
}
