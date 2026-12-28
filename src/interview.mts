import type {Requirement} from './engine.mts'

type Prompt = {need: string; question: string; example?: string; focus: string}

export function interviewPrompts(evidence: Requirement[], examples: string[], title: string, company: string): Prompt[] {
  const role = [title, company].filter(Boolean).join(' at ') || 'this role'
  // Start with concrete job requirements and mix in behavioral questions for
  // shorter postings. Never present an absent skill as prior experience.
  const priority = {Required:0,General:1,Preferred:2}
  const sorted = [...new Map(evidence.map(row=>[row.need,row])).values()]
    .sort((a,b)=>priority[a.priority]-priority[b.priority])
  const result: Prompt[] = sorted.map(({need,example,status,gaps,priority,duration},i)=>{
    const skill = gaps[0]
    const question = skill ? 'How would you approach ' + skill + ' in this role? If it’s new to you, describe a related skill and your first step.'
      : duration ? 'Which project best shows the depth of experience you would bring to ' + role + '?'
      : status === 'Gap' ? 'How would you prepare for this responsibility? Use a real example of learning something similar.'
      : ['Tell me about a time you did this. What changed because of your work?',
        'Describe a tough decision you made on a similar project. What alternatives did you consider?',
        'Walk me through a time you worked with others on this. What did you contribute?'][i % 3]!
    return {need, example, question, focus: priority === 'General' ? role : priority + ' · ' + role}
  })
  const extra = [
    'What was the problem, and how did you know you had solved it?',
    'Tell me about a time you had to change your approach. What did you learn?',
    'When did a teammate challenge a decision you made? How did you respond?'
  ]
  while (result.length < 3) {
    const i = result.length
    result.push({need: examples[i] || title || 'Describe a work, volunteer or school project.', question: extra[i]!,
      focus: examples[i] ? 'From your resume' : 'Behavioral question'})
  }
  return result
}

export function followUp(rows: [boolean,string,string][]) {
  if (!rows[0]?.[0]) return 'How would that experience help you with this specific responsibility?'
  if (!rows[1]?.[0]) return 'What did you personally decide or do, and why?'
  if (!rows[2]?.[0]) return 'What changed for the people involved? How could you tell?'
  return 'If you faced that situation again, what would you do differently?'
}
