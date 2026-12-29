// Editorial content only. The public pages never receive an application or a scan.
export const guides = [
  {
    slug:'resume-checker', name:'Resume checker', icon:'scan-line', action:'scan', cta:'Check my resume',
    intro:'Read your resume through the eyes of someone hiring for one specific role. Find the line that supports each requirement and see what still needs work.',
    example:'Customer support', before:'Responsible for customer issues.',
    after:'Resolved 25 billing questions per shift and documented recurring refund issues for the product team.',
    why:'The second line names the problem, the volume and who used the findings.',
    steps:[
      ['Start with the job posting','Paste the responsibilities and qualifications alongside your resume. Remove unrelated site menus and suggested jobs before you scan.'],
      ['Read the evidence','Open Match report and choose Required. Compare each highlighted line with the actual requirement. A tool in your skills list may need a work example.'],
      ['Edit one line at a time','Use Show in draft to jump to the example. Add what you did and what changed. Check Live changes before saving a new version.']
    ],
    question:'Can I check a resume without a job description?',
    answer:'Yes. Leave the description empty to review structure, work examples and clarity. Add a role later to see a job-specific match score.'
  },
  {
    slug:'ats-resume-scanner', name:'ATS resume scanner', icon:'chart-column', action:'rewrite', cta:'See a sample review',
    intro:'Check what survives when your resume becomes plain text. Use the ATS estimate to spot formatting and clarity issues before submitting a file.',
    example:'Plain-text preview', before:'2023–25   •   Northstar   •   2021–23   •   Arbor   •   Analyst   •   Intern',
    after:'Analyst, Northstar · 2023–2025\nIntern, Arbor · 2021–2023',
    why:'Pairing each title with its dates keeps the work history readable even if columns disappear.',
    steps:[
      ['Check the extracted text','Upload a text-based PDF, Word document (.docx) or TXT file. Look for scrambled dates, missing headings and contact details split across lines.'],
      ['Understand the estimate','Without a posting, ResumeMatch weighs structure at 35%, work examples at 40% and clarity at 25%. Adding a posting makes the job match 70% of the combined estimate.'],
      ['Check your final file','Simplify a confusing section, export it and scan the exported copy. Read the text in order, including the last line of each page.']
    ],
    question:'Does the estimate predict whether I’ll get an interview?',
    answer:'No. It describes checks ResumeMatch can perform on your text. Employer software, screening questions and hiring decisions vary.'
  },
  {
    slug:'resume-builder', name:'Resume builder', icon:'file-pen-line', action:'build', cta:'Build my resume',
    intro:'Start with a layout that puts your strongest work first. Write in plain text, preview the page and download an editable Word document.',
    example:'Student project', before:'Group assignment for a databases course.',
    after:'Campus room finder · SQL, Python\nBuilt a search for vacant study rooms and tested it against 300 sample bookings.',
    why:'A project can show technical judgment before you have a formal job title.',
    steps:[
      ['Choose your starting point','Try Student for coursework or Projects for a portfolio. Skills first highlights tools. Professional and Executive put more emphasis on work history.'],
      ['Write your own examples','For each role or project, name the task, the approach and the result. Use a real number only when you can explain where it came from.'],
      ['Review the page','Adjust type size and spacing in Format. Check the preview for awkward breaks, then download Word or send the draft to the scanner.']
    ],
    question:'What if I already have a resume?',
    answer:'Open Match Studio and upload it for review. You can adjust formatting on export without rebuilding your sections from scratch.'
  },
  {
    slug:'cover-letter-generator', name:'Cover letter generator', icon:'mail', action:'letter', cta:'Open a sample letter',
    intro:'Turn one job requirement and a specific piece of experience into a short letter. Review a sample draft, then write one for your own application.',
    example:'Opening paragraph', before:'I am excited to apply because I am a hard worker and a team player.',
    after:'Your team is simplifying onboarding. At Arbor, I rewrote our setup guide after watching five new customers get stuck at the same step.',
    why:'An observed problem connects the applicant’s work to the employer’s goal.',
    steps:[
      ['Pick one priority','Scan your resume with the posting and select Cover letter. Check the job title, the company and the name used in the draft.'],
      ['Make the connection','Choose a real example that addresses the employer’s priority. Add the decision you made and the result, even if the outcome was qualitative.'],
      ['Read it aloud','Cut sentences you would never say. Use Before you apply to catch placeholders and mismatched company names. Verify every claim before exporting.']
    ],
    question:'Can I change the draft?',
    answer:'Yes. Edit the letter directly in Match Studio. Save a version for this role before starting another application.'
  },
  {
    slug:'resume-examples', name:'Resume examples', icon:'file-clock', action:'sample', cta:'Explore a sample scan',
    intro:'See how a responsibility becomes a useful resume bullet. Borrow the structure and replace every detail with your own experience.',
    example:'Retail sales', before:'Helped customers find products.',
    after:'Compared laptops with first-time buyers and walked them through setup, data transfer and accessibility options.',
    why:'The specific decisions show how the applicant listened and explained tradeoffs.',
    steps:[
      ['Data analyst','“Reconciled weekly sales totals in SQL and traced duplicate orders to a retry in the checkout flow.” Lead with the analysis and name what it uncovered.'],
      ['Product designer','“Tested a shorter signup form with six participants and revised two labels people misread.” State what you learned and what you changed.'],
      ['Student volunteer','“Organized a campus food drive, assigned pickup routes to eight volunteers and coordinated delivery with the student pantry.” Show ownership through actions.']
    ],
    heading:'Examples for three more roles',
    question:'How do I write a strong bullet without a metric?',
    answer:'Describe the situation, the choice you made and who benefited. A specific fix, handoff or decision can be convincing without an invented percentage.'
  },
  {
    slug:'interview-preparation', name:'Interview preparation', icon:'messages-square', action:'interview', cta:'Try a practice interview',
    intro:'Rehearse questions tied to the role. Use an example from your resume, practice a follow-up and save the details you want to remember.',
    example:'Tell me about a mistake.', before:'I usually double-check everything.',
    after:'I sent a report with duplicate orders. I corrected it that morning, told the team what changed and added a duplicate check to the next run.',
    why:'The answer takes responsibility, explains the fix and shows how the process changed.',
    steps:[
      ['Find a story','Open Interview prep after a scan. Choose a question and find a real situation where you used the skill it asks about.'],
      ['Say your part out loud','In Practice, briefly describe the situation and goal. Spend more time on what you personally did and how the outcome was measured.'],
      ['Try the follow-up','Review the feedback and answer a follow-up without reading a script. Add useful details to your notes for the next session.']
    ],
    question:'What if I have no professional experience?',
    answer:'A team project, volunteer shift or campus event can work. Explain the context clearly and distinguish your contribution from the group’s work.'
  }
]
export const profile = {slug:'linkedin-profile',name:'LinkedIn profile editor',icon:'user-round',
  intro:'Write a focused headline, About section and experience entry from your own examples. Review the wording privately before you copy it to LinkedIn.'}
export const about = {slug:'about',name:'About ResumeMatch',icon:'info',
  intro:'A free workspace by Shawn Takhirov for comparing resumes, preparing applications and keeping track of the next conversation.'}
export const resources = [...guides,profile,about]
