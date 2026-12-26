import {directions, excerptDirection, instruction} from './prompts.mts'

// This private Worker trusts the host to set the identity headers. Other hosts
// must replace that boundary with their own verified authentication adapter.
declare const HTML: string

export type D1Statement = {
  bind(...values: (string | number)[]): {first<T = Record<string, unknown>>(): Promise<T | null>}
}
export type D1Database = {prepare(sql: string): D1Statement}
export type WorkersAIResult = {
  response?: unknown
  choices?: {message?: {content?: unknown}}[]
}
export type WorkersAI = {run(model: string, input: unknown): Promise<WorkersAIResult>}
export type WorkerEnv = {
  DB?: D1Database
  AI?: WorkersAI
  CF_ACCOUNT_ID?: string
  CF_AI_TOKEN?: string
}

const common = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer'
} as const
const json = (data: unknown, status = 200) => Response.json(data, {status, headers: common})
const unavailable = () => json({error: 'Cloud writing is unavailable. Your local draft is unchanged.'}, 503)
const encoder = new TextEncoder()
const maxRequestBytes = 64000
const maxTextBytes = 18000
const perUserLimit = 5
const sharedLimit = 40

async function userHash(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(value))
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
}

// Only optional cloud generation uses these counters. Local tools never call them.
async function metered(db: D1Database, key: string, day: string, limit: number) {
  const row = await db.prepare(`INSERT INTO quotas (key,day,count) VALUES (?,?,1)
 ON CONFLICT(key) DO UPDATE SET day=excluded.day,
 count=CASE WHEN quotas.day=excluded.day THEN quotas.count+1 ELSE 1 END
 WHERE quotas.day!=excluded.day OR quotas.count<? RETURNING count`).bind(key, day, limit).first()
  return !!row
}

function isTool(value: unknown): value is keyof typeof directions {
  return typeof value === 'string' && Object.hasOwn(directions, value)
}

async function write(env: WorkerEnv, owner: string, body: Record<string, unknown>) {
  if (!isTool(body.tool) || typeof body.text !== 'string' || !body.text.trim() ||
      encoder.encode(body.text).length > maxTextBytes) {
    return json({error: 'Choose a writing tool and shorten the text to 18 KB or less.'}, 400)
  }
  const db = env.DB
  if (!db) return unavailable()
  const day = new Date().toISOString().slice(0, 10)
  if (!await metered(db, 'user:' + owner, day, perUserLimit) ||
      !await metered(db, 'shared', day, sharedLimit)) {
    return json({error: 'Daily writing limit reached. Use your local draft or retry after midnight UTC.'}, 429)
  }
  const model = '@cf/google/gemma-4-26b-a4b-it'
  const input = {
    messages: [
      {role: 'system', content: instruction + (body.section === true ? excerptDirection : directions[body.tool])},
      {role: 'user', content: body.text}
    ],
    max_completion_tokens: 1050,
    temperature: .35,
    chat_template_kwargs: {enable_thinking: false}
  }
  let generated: WorkersAIResult | undefined
  if (typeof env.AI?.run === 'function') {
    generated = await env.AI.run(model, input)
  } else {
    const result = await fetch(
      'https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(env.CF_ACCOUNT_ID ?? '') + '/ai/run/' + model,
      {
        method: 'POST',
        redirect: 'error',
        headers: {authorization: 'Bearer ' + (env.CF_AI_TOKEN ?? ''), 'content-type': 'application/json'},
        body: JSON.stringify(input)
      }
    )
    if (!result.ok) return unavailable()
    generated = (await result.json() as {result?: WorkersAIResult}).result
  }
  const text = generated?.response || generated?.choices?.[0]?.message?.content
  if (typeof text !== 'string' || !text.trim()) {
    return json({error: 'No draft was returned. Your local draft is unchanged.'}, 502)
  }
  return json({text})
}

async function handle(req: Request, env: WorkerEnv) {
  const url = new URL(req.url)
  if (url.pathname === '/') {
    if (!['GET', 'HEAD'].includes(req.method)) return new Response(null, {status: 405})
    return new Response(req.method === 'HEAD' ? null : HTML, {
      headers: {
        ...common,
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'"
      }
    })
  }
  if (url.pathname === '/favicon.ico') return new Response(null, {status: 204})
  if (url.pathname !== '/api/account' && url.pathname !== '/api/write') return json({error: 'Not found.'}, 404)
  if (req.method !== 'POST' || req.headers.get('origin') !== url.origin ||
      req.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return json({error: 'Invalid request.'}, 403)
  }
  if (Number(req.headers.get('content-length')) > maxRequestBytes) return json({error: 'Input too long.'}, 413)
  const raw = await req.text()
  if (encoder.encode(raw).length > maxRequestBytes) return json({error: 'Input too long.'}, 413)
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return json({error: 'Invalid input.'}, 400)
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({error: 'Invalid input.'}, 400)

  const id = req.headers.get('oai-authenticated-user-id')
  const signed = !!id
  const owner = signed ? await userHash(id) : null
  const cloud = signed && typeof env.DB?.prepare === 'function' &&
    (typeof env.AI?.run === 'function' || !!(env.CF_ACCOUNT_ID && env.CF_AI_TOKEN))
  if (url.pathname === '/api/account') {
    const email = signed ? req.headers.get('oai-authenticated-user-email') || '' : ''
    return json({signed, owner, email, cloud})
  }
  if (!signed || !owner) return json({error: 'Please sign in first.'}, 401)
  if (!cloud) return unavailable()
  return write(env, owner, body as Record<string, unknown>)
}

export default {
  async fetch(request: Request, env: WorkerEnv = {}) {
    try {
      return await handle(request, env)
    } catch {
      return unavailable()
    }
  }
}
