import {useEffect, useRef, useState} from 'react'

type Input = {
  requirements: string[]
  examples: string[]
  excluded: (number | null)[]
}
type Pair = {requirement: number; example: number; concepts: string[]}
type State = {status: 'idle' | 'running' | 'error'} | {status: 'ready'; matches: Pair[]}

export function localInput(evidence: {need: string; example: string}[], examples: string[] | null): Input | null {
  if (!examples?.length || !evidence.length) return null
  return {
    requirements: evidence.map(item => item.need),
    examples,
    excluded: evidence.map(({example}) => {
      const index = examples.indexOf(example)
      return index === -1 ? null : index
    })
  }
}

function readMatches(raw: unknown, input: Input): Pair[] {
  if (!raw || typeof raw !== 'object' || !('matches' in raw) || !Array.isArray(raw.matches)
      || raw.matches.length > input.requirements.length) throw Error('Invalid report')
  const used = new Set<number>()
  for (const item of raw.matches) {
    if (!item || !Number.isInteger(item.requirement) || !input.requirements[item.requirement]
        || used.has(item.requirement) || !Number.isInteger(item.example) || !input.examples[item.example]
        || input.excluded[item.requirement] === item.example || !Array.isArray(item.concepts)
        || !item.concepts.length || !item.concepts.every((c: unknown) => typeof c === 'string' && c.length <= 100)) {
      throw Error('Invalid evidence')
    }
    used.add(item.requirement)
  }
  return raw.matches
}

// The hook lives as long as this report. Changing sections retains results, changing
// the draft or leaving Match Studio releases them and cancels any pending request.
export function useRelatedExamples(input: Input | null) {
  const [state, setState] = useState<State>({status: 'idle'})
  const current = useRef<AbortController | null>(null)
  useEffect(() => () => {
    current.current?.abort()
    current.current = null
  }, [])

  async function run() {
    if (!input || current.current) return
    const controller = new AbortController()
    current.current = controller
    setState({status: 'running'})
    const timer = setTimeout(() => controller.abort(), 8000)
    try {
      const response = await fetch('/api/related-experience', {
        method: 'POST', mode: 'same-origin', credentials: 'omit', redirect: 'error',
        signal: controller.signal, headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(input)
      })
      if (!response.ok) throw Error('Comparison unavailable')
      const matches = readMatches(await response.json(), input)
      if (current.current === controller) setState({status: 'ready', matches})
    } catch {
      if (current.current === controller) setState({status: 'error'})
    } finally {
      clearTimeout(timer)
      if (current.current === controller) current.current = null
    }
  }
  return input ? {input, state, run} : null
}

export type LocalCheck = ReturnType<typeof useRelatedExamples>

export function RelatedExperience({check, visible}: {check: NonNullable<LocalCheck>; visible: number}) {
  const {input, state, run} = check
  const count = state.status === 'ready' ? state.matches.length : 0
  return <>
    <details className="related">
      <summary><span>Related experience</span><span className="relatedMode">Local Python</span></summary>
      <div className="relatedBody">
        <p>Find other resume lines that use different wording. This check covers the full report on this computer and leaves your score unchanged.</p>
        <details className="excerptPreview">
          <summary>Review excerpts ({input.requirements.length} {input.requirements.length === 1 ? 'requirement' : 'requirements'}, {input.examples.length} {input.examples.length === 1 ? 'resume line' : 'resume lines'})</summary>
          <div tabIndex={0} role="region" aria-label="Excerpts for the local check">
            <h3>Job requirements</h3>
            <ol>{input.requirements.map((line, i) => <li key={i}>{line}</li>)}</ol>
            <h3>Resume lines</h3>
            <ol>{input.examples.map((line, i) => <li key={i}>{line}</li>)}</ol>
          </div>
        </details>
        {state.status !== 'ready' && <div className="runRelated">
          <button type="button" className="soft" onClick={run} disabled={state.status === 'running'}>
            {state.status === 'running' ? 'Checking…' : state.status === 'error' ? 'Try again' : 'Find related examples'}
          </button>
          <small>Only these excerpts and their positions go to the local service.</small>
        </div>}
        {state.status === 'error' && <p role="alert">The local check was unavailable. You can still use the full match report.</p>}
      </div>
    </details>
    <div role="status" aria-live="polite">
      {state.status === 'ready' && <p className="relatedStatus">
        {count === 0 ? 'No additional examples found.' : visible === 0
          ? 'Additional examples are hidden by the filter. Turn off Needs review to see them.'
          : 'Open the marked requirements to see ' + visible + (visible === 1 ? ' related example.' : ' related examples.')}
      </p>}
    </div>
  </>
}
