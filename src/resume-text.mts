// Keep form validation, score selection and saved version summaries consistent.
export const resumeCharacterLimit = 40_000
export const jobCharacterLimit = 22_000
export const minTextCharacters = 25
export const resumeLimitMB = 50
export const pdfPageLimit = 25

export function validText(text: string) {
  const trimmed = text.trim()
  return trimmed.length >= minTextCharacters && trimmed.split(/\s+/).length >= 4
}

export function validResume(text: string) {
  return text.length <= resumeCharacterLimit && validText(text)
}

export function wordLabel(text: string) {
  const count = text.match(/\S+/g)?.length ?? 0
  return count.toLocaleString('en-US') + (count === 1 ? ' word' : ' words')
}
