import {calendarDay, pipeline} from '../pipeline.mts'
import {publicModule} from '../public-module.mts'
import * as React from 'react'
import type {CareerProps} from './career.tsx'
import {Fragment, type ComponentProps, type ComponentType, type ReactNode} from 'react'
import {tabSlider, type TabSpring} from './tab-slider.mts'
import {glassBar} from './glass.mts'
import {createRoot} from 'react-dom/client'
import {createPortal, flushSync} from 'react-dom'
import {SpringContext, IconPaths, type Icons} from './shared.tsx'
import {SaveVersion, VersionPreview, VersionComparison} from './versions.tsx'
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

// Supplied by the inline engine in scripts/assemble.mjs.
declare const scannerClaims: typeof import('../claims.mts')
async function loadCareer() {
  const source = await publicModule(document, 'careerTools')
  if (typeof source !== 'string' || !source) throw Error('Invalid tools module.')
  const url = URL.createObjectURL(new Blob([source], {type:'text/javascript'}))
  try {
    return (await import(url) as typeof import('./career.tsx')).createTools(React,scannerClaims,{calendarDay,pipeline})
  } finally { URL.revokeObjectURL(url) }
}
let tools: ReturnType<typeof loadCareer> | undefined
function Career(props: CareerProps) {
  const [View, setView] = React.useState<ComponentType<CareerProps> | null>()
  React.useEffect(() => {
    let active = true
    tools ??= loadCareer()
    tools.then(component => { if (active) setView(() => component) }, () => {
      tools = undefined
      if (active) setView(null)
    })
    return () => { active = false }
  }, [])
  return View ? <View {...props}/> : <p className="careerLoading" role="status">{View === null ? 'Could not load this tool. Close and try again.' : 'Loading…'}</p>
}

// A new key starts a fresh page. Updates within it preserve native editing history,
// focus, report filters and pending work. Portals share the same icon context.
export function mount(element: HTMLElement, nav: HTMLElement, icons: Icons, spring: TabSpring) {
  const root = createRoot(element)
  const sliders = new Map<HTMLElement,ReturnType<typeof tabSlider>>()
  let sheetMode: ReturnType<typeof tabSlider> | undefined
  if (nav.parentElement) glassBar(nav.parentElement)
  let navigation: ReactNode = null
  let renderedNavigation: ReactNode = null
  let key = 0
  // Keep secondary layout rules inert on the scan screen. Moving the template
  // once preserves the original cascade and works offline without a fetch.
  function prepareWorkspace() {
    const template = element.ownerDocument.querySelector<HTMLTemplateElement>('#workspaceStyle')
    if (template) {
      element.ownerDocument.getElementById('finish')?.before(template.content)
      template.remove()
    }
  }
  let studio = false
  let body: ReactNode = null
  let dialog: ReactNode = null
  function show(view: ReactNode) {
    body = view
    // The existing motion and selection code measures the DOM immediately.
    flushSync(() => root.render(<SpringContext.Provider value={spring}><IconPaths.Provider value={icons}>
      {navigation}
      <Fragment key={studio ? 'studio' : key}>{body}</Fragment>
      {dialog}
    </IconPaths.Provider></SpringContext.Provider>))
    for (const [track,slider] of sliders) {
      if (track!==nav && !element.contains(track)) {
        slider.dispose()
        sliders.delete(track)
      }
    }
    for (const track of [nav,...element.querySelectorAll<HTMLElement>('.studioTools,.tabs')]) {
      const slider = sliders.get(track)
      // Repeated input renders keep the same nav. Avoid forcing layout on
      // every keystroke. The slider observes size changes independently.
      if (slider && track === nav && navigation === renderedNavigation) continue
      if (slider) slider.sync()
      else sliders.set(track,tabSlider(track,spring))
    }
    renderedNavigation = navigation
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
      if (next !== 'scan') {
        prepareWorkspace()
        if (element.ownerDocument.readyState === 'loading')
          element.ownerDocument.addEventListener('DOMContentLoaded',prepareWorkspace,{once:true})
      }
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
    compareVersions: inDialog(VersionComparison),
    builder: inDialog(Builder),
    career: inDialog(Career),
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

export {tabSlider}
export {claimHints} from '../comparison.mts'
export {wordLabel, validResume, validText} from '../resume-text.mts'
export {choices, studioName, pageTitle} from './studio.tsx'

export {printResume} from './resume-paper.tsx'
export {loadAppearance,saveAppearance} from '../resume-style.mts'
