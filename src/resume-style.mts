import type {Layout} from './builder.mts'

export const fonts = {Arial:'Arial, sans-serif', Georgia:'Georgia, serif', Calibri:'Calibri, Carlito, Arial, sans-serif'}
export const spacing = {Compact:1.15, Standard:1.3, Relaxed:1.5}
export const accents = {Navy:'#164d8c', Teal:'#00665e', Ink:'#202938', Indigo:'#504298', Slate:'#384b63'}
export const sizes = [10,11,12] as const
export type Appearance = {
  design: Layout
  font: keyof typeof fonts
  size: typeof sizes[number]
  density: keyof typeof spacing
  accent: keyof typeof accents
}
export const presets: Record<Layout, Appearance> = {
  Professional:{design:'Professional',font:'Arial',size:11,density:'Standard',accent:'Navy'},
  'Skills first':{design:'Skills first',font:'Calibri',size:11,density:'Compact',accent:'Teal'},
  Student:{design:'Student',font:'Georgia',size:11,density:'Standard',accent:'Slate'},
  Projects:{design:'Projects',font:'Arial',size:10,density:'Compact',accent:'Indigo'},
  Executive:{design:'Executive',font:'Georgia',size:11,density:'Relaxed',accent:'Ink'}
}

// Reconstruct only approved values. No user strings enter print styles or Word properties.
export function appearance(value: Partial<Appearance> | null): Appearance {
  const base = typeof value?.design==='string' && Object.hasOwn(presets,value.design) ? presets[value.design] : presets.Professional
  return {
    design:base.design,
    font:typeof value?.font==='string' && Object.hasOwn(fonts,value.font) ? value.font : base.font,
    size:value?.size && sizes.includes(value.size) ? value.size : base.size,
    density:typeof value?.density==='string' && Object.hasOwn(spacing,value.density) ? value.density : base.density,
    accent:typeof value?.accent==='string' && Object.hasOwn(accents,value.accent) ? value.accent : base.accent
  }
}

const preference = 'rm3:resume-appearance'
export function loadAppearance() {
  try { return appearance(JSON.parse(localStorage.getItem(preference) || 'null')) }
  catch { return appearance(null) }
}
export function saveAppearance(style: Appearance) {
  try { localStorage.setItem(preference,JSON.stringify(appearance(style))); return true }
  catch { return false }
}

const heading = /^(?:(?:professional|career|technical|relevant|key|work|employment|selected|core) )?(?:summary|profile|objective|experience|history|education|projects|skills|certifications|qualifications|achievements|awards|languages|competencies|volunteering|leadership|publications|interests|training|references):?$/i
export function resumeLines(text: string, style: Appearance) {
  const {design,font,size,density,accent} = appearance(style)
  const lines = text.replace(/\r\n?/g,'\n').split('\n')
  const first = lines.findIndex(line=>line.trim())
  const centered = design==='Student' || design==='Executive'
  return lines.map((line,index)=>{
    const trimmed = line.trim()
    const section = heading.test(trimmed)
    const name = index===first && !section && trimmed.length<=110 && !/[@|•]/.test(trimmed)
    const contact = index===first+1 && /[@|·]|\d{3}/.test(trimmed) && !section
    const bold = name || section
    const rule = section && (design==='Professional' || design==='Executive') || name && design==='Projects'
    const center = centered && (name || contact) || section && design==='Executive'
    const points = name ? size+(design==='Executive'?12:9) : section ? size+1 : trimmed ? size : size/2
    return {line, font, points, bold, rule, center, height:spacing[density], color:bold ? accents[accent] : '#202938'}
  })
}
