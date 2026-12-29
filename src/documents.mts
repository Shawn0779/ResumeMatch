import type {Appearance} from './resume-style.mts'
import {resumeLimitMB, resumeCharacterLimit, minTextCharacters} from './resume-text.mts'
import {pdfText, type PdfModules} from './pdf.mts'
import {docx, unzipWord, wordText} from './word.mts'
import {calendar} from './calendar.mts'
import type {Workspace} from './workspace-data.mts'

const chunkSize = 64 * 1024
const wordMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

async function plainText(file: File) {
  if (file.size <= chunkSize || !file.slice) return (await file.text()).replaceAll('\0', '')
  // A code point can span two chunks. Keep a single decoder, and stop as soon
  // as we have enough text to reject a file that won't fit in the editor.
  const utf8 = new TextDecoder()
  let text = ''
  for (let offset = 0; offset < file.size; offset += chunkSize) {
    const bytes = await file.slice(offset, offset + chunkSize).arrayBuffer()
    text += utf8.decode(bytes, {stream: true}).replaceAll('\0', '')
    if (text.length > resumeCharacterLimit) return text
  }
  return text + utf8.decode()
}

// The portable edition embeds both modules. Public builds pin a static reader
// by digest. Neither the file name nor its contents go into the request.
export async function embeddedPdf(doc: Document, load = fetch): Promise<PdfModules> {
  if (doc.readyState === 'loading') {
    await new Promise<void>(resolve => doc.addEventListener('DOMContentLoaded', () => resolve(), {once: true}))
  }
  try {
    const payload = JSON.parse(doc.getElementById('pdfModules')?.textContent || 'null')
    let modules: unknown = payload
    if (typeof payload?.integrity === 'string' && /^sha256-[A-Za-z0-9+/]{43}=$/.test(payload.integrity)) {
      const response = await load('./pdf-reader.json', {
        integrity: payload.integrity, mode: 'same-origin', credentials: 'omit', redirect: 'error',
        referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(30000)
      })
      if (!response.ok) throw Error()
      modules = await response.json()
    }
    if (Array.isArray(modules) && modules.length === 2 && modules.every(part => typeof part === 'string' && part)) {
      return [modules[0], modules[1]]
    }
  } catch {
    // A failed download, integrity error or bad JSON should allow a retry.
  }
  throw Error('PDF reader unavailable. Reopen the app online or paste the resume text instead.')
}

export async function parseFile(file: File, modules?: PdfModules): Promise<string> {
  if (file.size > resumeLimitMB * 1024 * 1024) throw Error(`Choose a file up to ${resumeLimitMB} MB.`)
  const extension = file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase()
  if (extension === 'txt') return plainText(file)
  if (extension !== 'pdf' && extension !== 'docx') throw Error('Choose a PDF, DOCX or TXT file.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (extension === 'pdf') return pdfText(bytes, modules ?? await embeddedPdf(document))
  try {
    return wordText(await unzipWord(bytes))
  } catch {
    throw Error('Could not read this DOCX file. Try saving as PDF or paste the text.')
  }
}

export function importedResume(text: string) {
  if (text.trim().length < minTextCharacters) {
    throw Error('No readable text found. For a scanned document, paste the resume text instead.')
  }
  if (text.length > resumeCharacterLimit) {
    throw Error(`This file has over ${resumeCharacterLimit.toLocaleString('en-US')} characters. Paste the relevant sections instead.`)
  }
  return text.trim()
}

function saveFile(bytes: BlobPart, name: string, mime: string) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([bytes], {type: mime}))
  try {
    link.href = url
    link.download = name
    document.body.append(link)
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}

export function downloadDoc(text: string, name: string, notify: (message: string) => void, style?: Appearance) {
  if (!text.trim()) return notify('Enter some text to download.')
  saveFile(docx(text,style), 'ResumeMatch-' + name + '.docx', wordMime)
}

export function downloadCalendar(jobs: Workspace['jobs'], notify:(message:string)=>void) {
  const text=calendar(jobs)
  if (!text) return notify('Set a valid follow-up date on an open job first.')
  saveFile(text,'ResumeMatch-follow-ups.ics','text/calendar;charset=utf-8')
  notify('Import the .ics file into Apple Calendar or Google Calendar.')
}

export function downloadBackup({ver, jobs}: Workspace, date: string) {
  const json = JSON.stringify({versions: ver, jobs}, null, 2)
  saveFile(json, 'ResumeMatch-' + date + '.json', 'application/json')
}
