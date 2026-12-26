import type * as EngineModule from './engine.mts'
import type * as BrowserModule from './browser.mts'
import type {ApplicationDetails} from './writing.mts'
import type {WritingTool} from './prompts.mts'
import type {Job, Version, Draft, Workspace} from './workspace-data.mts'
import type {Page, Tool} from './ui/studio.tsx'

type DeviceSession = Awaited<ReturnType<ReturnType<typeof BrowserModule.deviceAccounts>['authenticate']>>
type CloudProvider = Awaited<ReturnType<typeof BrowserModule.firebaseAccounts>>
type CloudSession = Awaited<ReturnType<CloudProvider['authenticate']>>
type Session = DeviceSession | CloudSession

declare global {
  const HOSTED: boolean
  const V: {icons: Record<string, string>; license: string; pdf: Parameters<typeof BrowserModule.Documents.parseFile>[1]}
  const BrowserApp: typeof BrowserModule
  function buildEngine(): typeof EngineModule

  const answerFeedback: typeof EngineModule.answerFeedback
  const scan: typeof EngineModule.scan
  const jobMeta: typeof EngineModule.jobMeta
  const lines: typeof EngineModule.lines
  const tailored: typeof EngineModule.tailored
  const workLines: typeof EngineModule.workLines
  const rewriteLine: typeof EngineModule.rewriteLine
  const recommendations: typeof EngineModule.recommendations
  const formatChecks: typeof EngineModule.formatChecks
  const found: typeof EngineModule.found
  const sections: typeof EngineModule.sections
  const titlecase: typeof EngineModule.titlecase

  const directions: typeof BrowserModule.directions
  const excerptDirection: typeof BrowserModule.excerptDirection
  const instruction: typeof BrowserModule.instruction

  type DraftEntry = Draft
  type DraftMap = Version['drafts']
  type DraftTool = WritingTool
  type SavedJob = Job
  type SavedVersion = Version
  type SavedWorkspace = Workspace
  type SignedInSession = Session
  interface AccountUser extends Pick<Session, 'kind' | 'id' | 'email' | 'save' | 'load' | 'logout'> {
    initial: Workspace | null
    displayName?: string
    pendingName?: string
    providers?: CloudSession['providers']
    expires?: DeviceSession['expires']
    warn?: DeviceSession['warn']
    refreshName?: CloudSession['refreshName']
    setDisplayName?: CloudSession['setDisplayName']
    timer?: ReturnType<typeof setTimeout>
    scheduled?: boolean
    dirty?: boolean
    again?: boolean
    error?: string | null
    writing?: Promise<void> | null
    signingOut?: boolean
    refreshing?: boolean
    savingName?: boolean
  }
  interface OnDeviceLanguageModel {
    availability(options: unknown): Promise<string>
    create(options: unknown): Promise<{prompt(text: string, options?: unknown): Promise<string>; destroy(): void}>
  }
  var LanguageModel: OnDeviceLanguageModel | undefined
  type StudioTool = Tool
  type AppPage = Page
  interface EditingInputs {
    r: string
    j: string
    file: string
    mode: 'file' | 'text'
  }
  interface AppState extends EditingInputs, Pick<Workspace, 'ver' | 'jobs'> {
    page: AppPage
    editing: EditingInputs | null
    report: EngineModule.ScanReport | null
    tab: number
    tool: StudioTool
    details: Partial<ApplicationDetails>
    drafts: DraftMap
    filter: string
    search: string
    recent?: string
    pref: string | null
    rememberId: string
    sample: boolean
    access: {cloud: boolean; signed: boolean; email: string}
    owner: string
    token: number
  }
}

export {}
