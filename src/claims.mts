import claimPatterns from './claim-patterns.json' with {type:'json'}

// Keep denials scoped to a claim. A comma inside a list does not turn
// the next skill into evidence. Both matchers use the same clause boundaries.
const denial = new RegExp(claimPatterns.denial, 'i')
const waiver = new RegExp(claimPatterns.waiver, 'i')
const boundary = new RegExp(claimPatterns.boundary, 'i')
const trailingAuxiliary = new RegExp(claimPatterns.trailingAuxiliary, 'i')

function supportedText(text: string): string {
  if (!denial.test(text)) return text
  const supported: string[] = []
  for (const part of text.split(boundary)) {
    const clause = part.trim()
    if (!clause || waiver.test(clause)) continue
    const index = clause.search(denial)
    const positive = index < 0 ? clause : clause.slice(0, index).trim()
      .replace(trailingAuxiliary, '').trim()
    if (positive) supported.push(positive)
  }
  return supported.join('. ')
}

const metric = new RegExp(claimPatterns.metric, 'i')
const hasMetric=(s:string)=>metric.test(s.replace(/\b(?:19|20)\d\d\b/g,''))
const bullet=(s:string)=>s.replace(/^\s*(?:[-–—•●∙▪◦*]|\d+[.)])\s*/,'').trim()
const sections=/^(?:work |relevant |professional |employment |technical |core )?(?:skills|history|qualifications|experience|summary|education|projects|profile|certifications|achievements|interests|languages|competencies|employment|training|objective|expertise)[: ]*$/i

// A year range in a title can look like an eight-digit phone number.
const hasContact=(t:string)=>/@|(?:\d[\s\-().]*){8,}|https?:|www\./i.test(
  t.replace(/\b(?:19|20)\d\d\s*-\s*(?:19|20)\d\d\b/g,'')
)
const strong = new RegExp(claimPatterns.action, 'i')

export {bullet, hasContact, hasMetric, sections, strong, supportedText}
