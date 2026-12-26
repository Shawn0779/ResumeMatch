import {resumeLimitMB, resumeCharacterLimit, minTextCharacters} from './resume-text.mts'
import {pdfText, type PdfModules} from './pdf.mts'
import {docx, unzipWord, wordText} from './word.mts'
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

// PDF.js follows the boot script as inert JSON. Wait for the remaining HTML
// only when someone chooses a PDF while the page is still streaming.
export async function embeddedPdf(doc: Document): Promise<PdfModules> {
  if (doc.readyState === 'loading') {
    await new Promise<void>(resolve => doc.addEventListener('DOMContentLoaded', () => resolve(), {once: true}))
  }
  const modules: unknown = JSON.parse(doc.getElementById('pdfModules')?.textContent || 'null')
  if (!Array.isArray(modules) || modules.length !== 2 || !modules.every(part => typeof part === 'string' && part)) {
    throw Error('PDF reader unavailable. Reload the page or paste text instead.')
  }
  return [modules[0], modules[1]]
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

export function downloadDoc(text: string, name: string, notify: (message: string) => void) {
  if (!text.trim()) return notify('Enter some text to download.')
  saveFile(docx(text), 'ResumeMatch-' + name + '.docx', wordMime)
}

export function downloadBackup({ver, jobs}: Workspace, date: string) {
  const json = JSON.stringify({versions: ver, jobs}, null, 2)
  saveFile(json, 'ResumeMatch-' + date + '.json', 'application/json')
}
