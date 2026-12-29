import type {Job} from './workspace-data.mts'

// RFC 5545 lines fold on octets, never in the middle of a Unicode character.
function fold(line:string) {
  const encoder=new TextEncoder()
  let size=0, out=''
  for (const char of line) {
    const n=encoder.encode(char).length
    if(size+n>75) { out+='\r\n '; size=1 }
    out+=char
    size+=n
  }
  return out
}

export function calendar(jobs:Job[],now=new Date()) {
  const stamp=now.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ResumeMatch//Job follow-ups//EN']
  for(const {id,title,company,next,stage} of jobs) {
    if(stage==='Closed' || !next || !/^\d{4}-\d{2}-\d{2}$/.test(next) || !/^[\w-]+$/.test(id)) continue
    const date=new Date(next+'T00:00:00Z')
    if(!Number.isFinite(+date) || !date.toISOString().startsWith(next)) continue
    date.setUTCDate(date.getUTCDate()+1)
    const summary=[title,company].filter(Boolean).join(' · ').replace(/[\p{Cc}\s]+/gu,' ').replace(/[\\;,]/g,'\\$&')
    lines.push('BEGIN:VEVENT','UID:'+id+'@resumematch-app.pages.dev','DTSTAMP:'+stamp,
      'DTSTART;VALUE=DATE:'+next.replaceAll('-',''),
      'DTEND;VALUE=DATE:'+date.toISOString().slice(0,10).replaceAll('-',''),
      'SUMMARY:Follow up · '+summary,'TRANSP:TRANSPARENT','END:VEVENT')
  }
  if(lines.length===3) return ''
  return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n')
}
