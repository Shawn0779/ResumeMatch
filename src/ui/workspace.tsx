import {Fragment, type ComponentProps, type ComponentType, type ReactNode} from 'react'
import {tabSlider, type TabSpring} from './tab-slider.mts'
import {glassBar} from './glass.mts'
import {createRoot} from 'react-dom/client'
import {createPortal, flushSync} from 'react-dom'
import {IconPaths, type Icons} from './shared.tsx'
import {SaveVersion, VersionPreview} from './versions.tsx'
import {Comparison} from './comparison.tsx'
import {Scan} from './scan.tsx'
import {Navigation, Studio, type Page, type StudioProps} from './studio.tsx'
import {MatchReport} from './match-report.tsx'
import {ResumeReview} from './resume-review.tsx'
import {History, Tracker, TrackDialog} from './record-pages.tsx'
import {Readiness} from './readiness.tsx'
import {FormatDialog} from './resume-paper.tsx'
import {Builder} from './builder.tsx'
import {Dashboard} from './dashboard.tsx'
import {Writing} from './writing.tsx'

// A new key starts a fresh page. Updates within it preserve native editing history,
// focus, report filters and pending work. Portals share the same icon context.
export function mount(element: HTMLElement, nav: HTMLElement, icons: Icons, spring: TabSpring) {
  const root = createRoot(element)
  const sliders = new Map<HTMLElement,ReturnType<typeof tabSlider>>()
  let sheetMode: ReturnType<typeof tabSlider> | undefined
  if (nav.parentElement) glassBar(nav.parentElement)
  let navigation: ReactNode = null
  let key = 0
  let studio = false
  let body: ReactNode = null
  let dialog: ReactNode = null
  function show(view: ReactNode) {
    body = view
    // The existing motion and selection code measures the DOM immediately.
    flushSync(() => root.render(<IconPaths.Provider value={icons}>
      {navigation}
      <Fragment key={studio ? 'studio' : key}>{body}</Fragment>
      {dialog}
    </IconPaths.Provider>))
    for (const [track,slider] of sliders) {
      if (track!==nav && !element.contains(track)) {
        slider.dispose()
        sliders.delete(track)
      }
    }
    for (const track of [nav,...element.querySelectorAll<HTMLElement>('.studioTools,.tabs')]) {
      const slider = sliders.get(track)
      if (slider) slider.sync()
      else sliders.set(track,tabSlider(track,spring))
    }
  }
  function inDialog<Props extends object>(Component: ComponentType<Props>) {
    return (slot: HTMLElement, props: Props) => {
      dialog = createPortal(<Component {...props}/>, slot)
      show(body)
    }
  }
  return {
    bindModes(container:HTMLElement, sheet=false) {
      const modes = container.querySelector<HTMLElement>('.modeGroup')
      if (!modes) return
      const slider = tabSlider(modes,spring)
      if (sheet) sheetMode = slider
    },
    begin(next: Page) {
      studio = next==='studio'
      navigation = createPortal(<Navigation page={next}/>, nav)
      dialog = null
      key++
    },
    scan: (props: ComponentProps<typeof Scan>) => show(<Scan {...props}/>),
    match: (header: StudioProps, data: ComponentProps<typeof MatchReport>['data'], tab: number) =>
      show(<Studio {...header}><MatchReport key={key} data={data} tab={tab}/></Studio>),
    review: (header: StudioProps, props: ComponentProps<typeof ResumeReview>) =>
      show(<Studio {...header}><ResumeReview key={key} {...props}/></Studio>),
    write: (header: StudioProps, props: ComponentProps<typeof Writing>) =>
      show(<Studio {...header}><Writing key={key} {...props}/></Studio>),
    dashboard: (props: ComponentProps<typeof Dashboard>) => show(<Dashboard {...props}/>),
    jobs: (props: ComponentProps<typeof Tracker>) => show(<Tracker {...props}/>),
    versions: (props: ComponentProps<typeof History>) => show(<History {...props}/>),
    track: inDialog(TrackDialog),
    compare: inDialog(Comparison),
    builder: inDialog(Builder),
    format: inDialog(FormatDialog),
    readiness: inDialog(Readiness),
    saveVersion: inDialog(SaveVersion),
    version: inDialog(VersionPreview),
    closeDialog() {
      sheetMode?.dispose()
      sheetMode = undefined
      if (!dialog) return
      dialog = null
      show(body)
    }
  }
}

export {claimHints} from '../comparison.mts'
export {wordLabel, validResume, validText} from '../resume-text.mts'
export {choices, studioName, pageTitle} from './studio.tsx'

export {printResume} from './resume-paper.tsx'
export {loadAppearance,saveAppearance} from '../resume-style.mts'
