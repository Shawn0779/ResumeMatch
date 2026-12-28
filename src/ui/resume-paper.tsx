import {memo, useState, type CSSProperties} from 'react'
import {composeResume, layouts, type Layout, type ResumeFields} from '../builder.mts'
import {accents, fonts, presets, resumeLines, sizes, spacing, type Appearance} from '../resume-style.mts'
import {Icon} from './shared.tsx'

const sample: ResumeFields = {
  name:'Morgan Lee', contact:'morgan@example.com · Portland, OR',
  summary:'Product designer who makes everyday tools easier to use.',
  experience:'Product Designer · Arbor Studio\n• Redesigned checkout and reduced form errors by 18%.',
  skills:'User research, prototyping, accessibility',
  projects:'Wayfinder · A step-free route planner for campus visitors.',
  education:'BA in Design · 2024', certifications:''
}

function lineStyle({font,points,height,color,center,bold,rule}: ReturnType<typeof resumeLines>[number]): CSSProperties {
  return {
    fontFamily:fonts[font], fontSize:points+'pt', lineHeight:String(height), color,
    fontWeight:bold?700:400, textAlign:center?'center':'left',
    borderBottom:rule?'1px solid currentColor':undefined,
    paddingBottom:rule?'2pt':undefined, marginBottom:rule?'3pt':undefined,
    breakAfter:bold?'avoid':'auto', breakInside:'avoid'
  }
}

// The browser print surface lives outside the app. Keep pasted text out of HTML.
export function printResume(target: HTMLElement, text: string, style: Appearance) {
  const page = document.createElement('div')
  page.className = 'resumePaper'
  for (const row of resumeLines(text,style)) {
    const line = document.createElement('div')
    Object.assign(line.style,lineStyle(row))
    line.textContent = row.line || '\u00a0'
    page.append(line)
  }
  target.replaceChildren(page)
}

type StyleProps = {style: Appearance; setStyle: (style: Appearance)=>void}
type PreviewProps = {text: string; style: Appearance}
export const Paper = memo(function Paper({text,style}: PreviewProps) {
  return <div className="paperPreview resumePaper" role="region" tabIndex={0} aria-label={text?'Resume preview':'Example resume'}>
    {resumeLines(text || composeResume(sample,style.design), style).map((row,i)=>
      <div key={i} style={lineStyle(row)}>{row.line || '\u00a0'}</div>)}
  </div>
})

const introductions: Record<Layout,string> = {
  Professional:'Work history first', 'Skills first':'Skills and credentials', Student:'Education first',
  Projects:'Portfolio highlights', Executive:'Career and education'
}

export function Templates({style,setStyle,builder=false}: StyleProps & {builder?:boolean}) {
  return <div className="templateChoices" role="group" aria-label="Resume template">
    {(Object.keys(layouts) as Layout[]).map(key=>{
      const preset = presets[key]
      return <button key={key} type="button" aria-pressed={style.design===key}
        onClick={()=>setStyle(preset)}>
        <span aria-hidden="true" className="miniPage" data-design={key}
          style={{color:accents[preset.accent],fontFamily:fonts[preset.font]}}>
          <strong>Aa</strong><i/><i/><i/><i/><i/>
        </span>
        <span>{key}{builder && <small>{introductions[key]}</small>}</span>
        {style.design===key && <Icon name="circle-check" size={16}/>}
      </button>
    })}
  </div>
}

export function FormatControls({style,setStyle}: StyleProps) {
  function select(key: Exclude<keyof Appearance,'design'>, label:string, options: readonly (string|number)[]) {
    return <label>{label}<select className="input" value={style[key]} onChange={event=>{
      const value = event.currentTarget.value
      setStyle({...style,[key]:key==='size'?Number(value):value})
    }}>{options.map(value=><option key={value} value={value}>{value}{key==='size'?' pt':''}</option>)}</select></label>
  }
  return <div className="formatControls" role="group" aria-label="Resume appearance">
    {select('font','Font',Object.keys(fonts))}
    {select('size','Size',sizes)}
    {select('density','Spacing',Object.keys(spacing))}
    {select('accent','Accent',Object.keys(accents))}
  </div>
}

export function FormatDialog({text,style:initial,onApply}: PreviewProps & {onApply:(style:Appearance)=>void}) {
  const [style,setStyle] = useState(initial)
  return <div className="formatDialog">
    <p>Choose a look for Word and print on this device. Your text and section order stay the same.</p>
    <Templates style={style} setStyle={setStyle}/>
    <FormatControls style={style} setStyle={setStyle}/>
    <Paper style={style} text={text}/>
    <div className="row builderFooter"><small>{text?'Line breaks may vary by page size.':'Example only. Your draft is empty.'}</small>
      <button className="primary" type="button" onClick={()=>onApply(style)}>Apply format</button>
    </div>
  </div>
}
