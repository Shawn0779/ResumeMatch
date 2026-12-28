export type ResumeFields = {
  name: string; contact: string; summary: string; skills: string
  experience: string; projects: string; education: string; certifications: string
}

export const layouts = {
  Professional: ['summary','experience','skills','projects','education','certifications'],
  'Skills first': ['summary','skills','certifications','experience','projects','education'],
  Projects: ['summary','projects','skills','experience','education','certifications'],
  Executive: ['summary','experience','education','certifications','projects','skills'],
  Student: ['summary','education','projects','experience','skills','certifications']
} as const

export type Layout = keyof typeof layouts

// Produce the same single-column text for the preview, scanner and export path.
// The user supplies all claims. No hints, HTML, or empty headings enter the scan.
export function composeResume(fields: ResumeFields, layout: Layout) {
  const header = [fields.name.trim(), fields.contact.trim()].filter(Boolean).join('\n')
  const sections = layouts[layout].flatMap(key => {
    const body = fields[key].replace(/\r\n?/g,'\n').trim()
    return body ? [key.toUpperCase() + '\n' + body] : []
  })
  return [header,...sections].filter(Boolean).join('\n\n')
}
