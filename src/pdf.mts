import {pdfPageLimit, resumeCharacterLimit} from './resume-text.mts'

// The standalone edition embeds the PDF.js library and worker as gzipped
// modules. Model only the subset of their API used by the text reader.
export type PdfModules = readonly [library: string, worker: string]
type TextItem = {
  str: string
  transform: readonly [number, number, number, number, number, number]
  width: number
  height: number
  hasEOL: boolean
}
type PdfPage = {
  getTextContent(): Promise<{items: (TextItem | {type: string})[]}>
  cleanup(): void
}
type PdfTask = {
  promise: Promise<{numPages: number; getPage(index: number): Promise<PdfPage>}>
  destroy(): Promise<void>
}
type PdfLibrary = {
  GlobalWorkerOptions: {workerSrc: string}
  getDocument(options: {
    data: Uint8Array<ArrayBuffer>
    isEvalSupported: false
    useWasm: false
    useSystemFonts: true
    disableFontFace: true
    stopAtErrors: false
  }): PdfTask
}

async function moduleURL(base64: string) {
  const data = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  const js = await new Response(stream).arrayBuffer()
  return URL.createObjectURL(new Blob([js], {type: 'text/javascript'}))
}

export async function extractPdf(task: PdfTask) {
  try {
    const doc = await task.promise
    if (doc.numPages > pdfPageLimit) throw Error('Too many pages')
    let text = ''
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      try {
        if (text && !text.endsWith('\n')) text += '\n'
        let y: number | undefined
        let right: number | undefined
        for (const item of (await page.getTextContent()).items) {
          if (!('str' in item)) continue
          const [, , , , x, baseline] = item.transform
          // A single PDF line may consist of several independently positioned runs.
          const newline = y !== undefined && Math.abs(y - baseline) > Math.max(3, item.height * .55)
          if (newline && !text.endsWith('\n')) text += '\n'
          else if (right !== undefined && !/\s$/.test(text) && x - right > Math.min(2, item.height * .2)) text += ' '
          text += item.str + (item.hasEOL ? '\n' : '')
          if (text.length > resumeCharacterLimit) return text
          right = x + item.width
          y = baseline
        }
      } finally {
        page.cleanup()
      }
    }
    return text
  } finally {
    await task.destroy()
  }
}

export async function pdfText(bytes: Uint8Array<ArrayBuffer>, modules: PdfModules) {
  const urls: string[] = []
  try {
    const source = await moduleURL(modules[0])
    urls.push(source)
    const worker = await moduleURL(modules[1])
    urls.push(worker)
    const lib: PdfLibrary = await import(source)
    lib.GlobalWorkerOptions.workerSrc = worker
    return await extractPdf(lib.getDocument({
      data: bytes, isEvalSupported: false, useWasm: false, useSystemFonts: true,
      disableFontFace: true, stopAtErrors: false
    }))
  } catch {
    throw Error(`Use an unlocked, text-based PDF of ${pdfPageLimit} pages or fewer, or paste the text.`)
  } finally {
    for (const url of urls) URL.revokeObjectURL(url)
  }
}
