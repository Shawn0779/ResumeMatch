import {resumeLines, type Appearance} from './resume-style.mts'
import {resumeCharacterLimit} from './resume-text.mts'

const documentName = 'word/document.xml'
const xmlLimit = 12_000_000
const decoder = new TextDecoder()
const encoder = new TextEncoder()
const localHeader = 0x04034b50
const directoryHeader = 0x02014b50
const endHeader = 0x06054b50

function unreadable(): never {
  throw Error('This Word file cannot be read. Try saving it as a new DOCX, or paste the text.')
}

// Only inflate the document body. Stop on an incorrect length before allocating
// any more output, even when the compressed file is small.
async function inflate(data: Uint8Array<ArrayBuffer>, expected: number) {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const output = new Uint8Array(expected)
  let offset = 0
  for (;;) {
    const {done, value} = await reader.read()
    if (done) break
    if (offset + value.byteLength > expected) {
      await reader.cancel()
      unreadable()
    }
    output.set(value, offset)
    offset += value.byteLength
  }
  if (offset !== expected) unreadable()
  return decoder.decode(output)
}

export async function unzipWord(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (p: number) => view.getUint16(p, true)
  const u32 = (p: number) => view.getUint32(p, true)

  // A ZIP ends with a 22-byte record and an optional comment of up to 65535 bytes.
  const first = Math.max(0, bytes.length - 22 - 65535)
  let end = bytes.length - 22
  while (end >= first && (u32(end) !== endHeader || end + 22 + u16(end + 20) !== bytes.length)) end--
  if (end < first) unreadable()
  const directory = u32(end + 16)
  const entries = Math.min(3000, u16(end + 10))
  let p = directory
  for (let n = 0; n < entries; n++) {
    if (p + 46 > end || u32(p) !== directoryHeader) unreadable()
    const length = u16(p + 28)
    const next = p + 46 + length + u16(p + 30) + u16(p + 32)
    if (next > end) unreadable()
    if (decoder.decode(bytes.subarray(p + 46, p + 46 + length)) === documentName) {
      const method = u16(p + 10)
      const size = u32(p + 20)
      const raw = u32(p + 24)
      const offset = u32(p + 42)
      if ((u16(p + 8) & 1) || raw > xmlLimit || offset + 30 > directory || u32(offset) !== localHeader) unreadable()
      // Sizes can follow the data in a streaming ZIP. Use the directory values.
      const start = offset + 30 + u16(offset + 26) + u16(offset + 28)
      if (start + size > directory) unreadable()
      const data = bytes.subarray(start, start + size)
      if (method === 0 && size === raw) return decoder.decode(data)
      if (method === 8) return inflate(data, raw)
      unreadable()
    }
    p = next
  }
  return unreadable()
}

export function wordText(xml: string): string {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) unreadable()
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagNameNS('*', 'parsererror').length || doc.documentElement.localName !== 'document') unreadable()

  // Formatting splits words into runs. Only explicit tabs, breaks and new
  // paragraphs separate their text. Walk once so text boxes aren't read twice.
  const ns = doc.documentElement.namespaceURI
  let text = ''
  let hasParagraph = false
  for (const element of doc.getElementsByTagNameNS(ns, '*')) {
    switch (element.localName) {
      case 'p':
        if (hasParagraph) text += '\n'
        hasParagraph = true
        break
      case 't': text += element.textContent ?? ''; break
      case 'tab':
        if (element.parentElement?.localName === 'r') text += '\t'
        break
      case 'br':
      case 'cr': text += '\n'; break
    }
    if (text.length > resumeCharacterLimit) break
  }
  return text
}

function crc32(bytes: Uint8Array) {
  let crc = -1
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return ~crc
}

function storeZip(parts: [name: string, content: string | Uint8Array][]) {
  const u16 = (n: number) => [n & 255, (n >>> 8) & 255]
  const u32 = (n: number) => [...u16(n), ...u16(n >>> 16)]
  const chunks: Uint8Array[] = []
  const directory: number[] = []
  let offset = 0
  for (const [filename, content] of parts) {
    const bytes = typeof content === 'string' ? encoder.encode(content) : content
    const name = encoder.encode(filename)
    const fields = [
      ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(33), ...u32(crc32(bytes)),
      ...u32(bytes.length), ...u32(bytes.length), ...u16(name.length), ...u16(0)
    ]
    const header = new Uint8Array([...u32(localHeader), ...fields, ...name])
    chunks.push(header, bytes)
    directory.push(...u32(directoryHeader), ...u16(20), ...fields, ...u16(0), ...u16(0),
      ...u16(0), ...u32(0), ...u32(offset), ...name)
    offset += header.length + bytes.length
  }
  const end = [...u32(endHeader), ...u16(0), ...u16(0), ...u16(parts.length), ...u16(parts.length),
    ...u32(directory.length), ...u32(offset), ...u16(0)]
  const output = new Uint8Array(offset + directory.length + end.length)
  let position = 0
  for (const chunk of chunks) {
    output.set(chunk, position)
    position += chunk.length
  }
  output.set(directory, offset)
  output.set(end, offset + directory.length)
  return output
}

const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const contentTypes = declaration + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
const relationships = declaration + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'

function paragraph(line: string, style?: ReturnType<typeof resumeLines>[number]) {
  const escaped = line.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
  const runs = escaped.split('\t').map(part => '<w:t xml:space="preserve">' + part + '</w:t>').join('<w:tab/>')
  if (style) {
    const {font,points,bold,rule,center,height,color} = style
    const border = rule ? '<w:pBdr><w:bottom w:val="single" w:sz="5" w:space="2" w:color="'+color.slice(1)+'"/></w:pBdr>' : ''
    const props = (bold ? '<w:keepNext/>' : '') + border +
      '<w:spacing w:after="'+(rule?60:0)+'" w:line="'+Math.round(240*height)+'" w:lineRule="auto"/>' +
      (center ? '<w:jc w:val="center"/>' : '')
    const size = '<w:sz w:val="'+points*2+'"/>'
    const run = '<w:rFonts w:ascii="'+font+'" w:hAnsi="'+font+'"/>' + (bold ? '<w:b/>' : '') +
      '<w:color w:val="'+color.slice(1)+'"/>' + size
    return '<w:p><w:pPr>'+props+'<w:rPr>'+size+'</w:rPr></w:pPr><w:r><w:rPr>'+run+'</w:rPr>'+runs+'</w:r></w:p>'
  }
  return '<w:p><w:pPr><w:spacing w:after="80" w:line="288"/></w:pPr><w:r>' +
    '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="23"/></w:rPr>' + runs + '</w:r></w:p>'
}

export function docx(text: string, style?: Appearance) {
  const clean = text.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\ufffe\uffff]/g, '')
  const paragraphs = style ? resumeLines(clean,style).map(row=>paragraph(row.line,row))
    : clean.split('\n').map(line=>paragraph(line))
  const document = declaration + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    paragraphs.join('') + '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/>' +
    '<w:pgMar w:top="1100" w:right="1260" w:bottom="1100" w:left="1260"/></w:sectPr></w:body></w:document>'
  return storeZip([['[Content_Types].xml', contentTypes], ['_rels/.rels', relationships], [documentName, document]])
}

// Fixed file names and two text arguments keep private workspace data out.
export function applicationZip(resume: string, letter: string, style?: Appearance) {
  return storeZip([['Resume.docx', docx(resume,style)], ['Cover Letter.docx', docx(letter)]])
}
