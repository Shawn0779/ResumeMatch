"""Check skill evidence against fictional examples using the actual local engine."""

import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.related import related_examples


# Resume text, required skills, and the subset supported by the resume.
CASES = [
    ("I haven’t used Python or SQL.", ["Python", "SQL"], set()),
    ("No experience with Java, Python, or SQL. Built applications in Go.", ["Java", "Python", "SQL", "Go"], {"Go"}),
    ("Developed Python tools, but never used SQL.", ["Python", "SQL"], {"Python"}),
    ("Used JavaScript and NoSQL.", ["Java", "JavaScript", "SQL", "NoSQL"], {"JavaScript", "NoSQL"}),
    ("Golang, C++, C#", ["Go", "C++", "C#", "Python"], {"Go", "C++", "C#"}),
    ("No experience with Python or SQL.", ["Python", "SQL"], set()),
    ("Built dashboards using SQL and Python.", ["Python", "SQL", "Java"], {"Python", "SQL"}),
    ("Created a design system in Figma.", ["Figma", "A/B testing", "SQL"], {"Figma"}),
    ("Without Kubernetes experience, I deployed Docker containers on AWS.", ["Kubernetes", "Docker", "AWS", "Terraform"], {"Docker", "AWS"}),
    ("No Java experience. Built GraphQL services in FastAPI and PostgreSQL.", ["Java", "GraphQL", "FastAPI", "PostgreSQL"], {"GraphQL", "FastAPI", "PostgreSQL"}),
    ("Scrum Master managing Agile sprints and Jira boards.", ["Scrum", "Agile", "Jira", "Master’s degree"], {"Scrum", "Agile", "Jira"}),
    ("Bachelor of Science in Computer Science.", ["Bachelor’s degree", "Computer science", "Master’s degree"], {"Bachelor’s degree", "Computer science"}),
    ("CI/CD pipelines, Playwright tests, and TypeScript.", ["CI/CD", "Playwright", "TypeScript", "Cypress"], {"CI/CD", "Playwright", "TypeScript"}),
    ("Power BI, Google Analytics, and Excel modeling.", ["Power BI", "Google Analytics", "Excel", "Tableau"], {"Power BI", "Google Analytics", "Excel"}),
    # Non-technical roles, including close distractors and negated claims.
    ("Balanced cash drawers and served customers at a grocery store.", ["Cash handling", "Customer service", "Inventory"], {"Cash handling", "Customer service"}),
    ("Fulfilled orders and tracked inventory. No forklift experience.", ["Order fulfillment", "Inventory", "Forklift"], {"Order fulfillment", "Inventory"}),
    ("Operated forklifts and maintained accurate stock levels.", ["Forklift", "Inventory", "CDL"], {"Forklift", "Inventory"}),
    ("Registered nurse. Provided bedside care and maintained patient records.", ["RN", "Patient care", "Patient records", "CNA"], {"RN", "Patient care", "Patient records"}),
    ("Certified nursing assistant with basic life support certification.", ["CNA", "RN", "BLS", "CPR"], {"CNA", "BLS"}),
    ("Managed appointment booking and updated medical records.", ["Scheduling", "Patient records", "Patient care"], {"Scheduling", "Patient records"}),
    ("Planned lessons and managed a classroom using Google Classroom.", ["Lesson planning", "Classroom management", "Google Classroom"], {"Lesson planning", "Classroom management", "Google Classroom"}),
    ("Reconciled bank statements and processed vendor invoices in QuickBooks.", ["Bank reconciliation", "Accounts payable", "QuickBooks", "Payroll"], {"Bank reconciliation", "Accounts payable", "QuickBooks"}),
    ("Coordinated preventive maintenance on HVAC units.", ["Preventive maintenance", "HVAC", "Welding"], {"Preventive maintenance", "HVAC"}),
    ("Trained cooks in safe food handling. No ServSafe certification.", ["Food safety", "Training", "ServSafe"], {"Food safety", "Training"}),
    ("Managed recruitment in an HRIS and prepared payroll.", ["Recruiting", "HRIS", "Payroll", "Salesforce"], {"Recruiting", "HRIS", "Payroll"}),
    ("Created email marketing campaigns in Mailchimp.", ["Email marketing", "Marketing", "Mailchimp", "Google Ads"], {"Email marketing", "Marketing", "Mailchimp"}),
    ("Built Node.js services with .NET integrations.", ["Node.js", ".NET", "Ruby"], {"Node.js", ".NET"}),
]

# Use one Node process for the whole batch so Python never duplicates the matcher.
SCAN = """
import { readFileSync } from 'node:fs'
import { scan } from './src/engine.mts'
const cases = JSON.parse(readFileSync(0, 'utf8'))
console.log(JSON.stringify(cases.map(([resume, job]) =>
  scan(resume, job).reqSkills.map(({label, hit}) => [label, hit])
)))
"""


SEMANTIC_CASES = [
    ("Technical support", "No experience in customer service, technical support, or training.", False),
    ("Customer service", "I haven't assisted guests at reception.", False),
    ("Customer service", "I have no IT experience, but assisted guests at reception.", True),
    ("Customer service", "Assisted guests at a busy front desk.", True),
    ("Maintain accessible interfaces", "Tested keyboard navigation on tablets.", True),
    ("Create data visualizations using dashboards", "Plotted trends for the sales team.", True),
    ("Maintain CI/CD build pipelines", "Built automated deployment workflows.", True),
    ("Mentor teammates", "Spent Fridays mentoring teammates.", True),
    ("Automate workflows", "Focused on automating workflows, never used Jenkins.", True),
    ("Perform root cause analysis", "Resolved support tickets during outages.", True),
    ("Build applications in Java", "Built JavaScript tools.", False),
    ("SQL experience", "Used NoSQL databases.", False),
    ("A/B testing", "Led usability testing.", False),
    ("Customer support", "No experience in customer support.", False),
    ("Customer support", "Supported clients. Call 213-555-0100.", False),
]


def run_semantic_benchmark():
    tp = fp = fn = tn = 0
    failures = 0
    for req, example, expected in SEMANTIC_CASES:
        matched = bool(related_examples([req], [example], [None]))
        if matched and expected:
            tp += 1
        elif matched and not expected:
            fp += 1
            failures += 1
            print(f"semantic false positive — {req!r} vs {example!r}")
        elif not matched and expected:
            fn += 1
            failures += 1
            print(f"semantic missed match — {req!r} vs {example!r}")
        else:
            tn += 1
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0
    print(f"Semantic benchmark: {tp + tn}/{len(SEMANTIC_CASES)} correct (P={precision:.2f}, R={recall:.2f}, F1={f1:.2f}).")
    return failures


def main():
    inputs = [(text, "Required skills\n" + ", ".join(skills)) for text, skills, _ in CASES]
    output = subprocess.check_output(
        ["node", "--experimental-strip-types", "--input-type=module", "-e", SCAN],
        cwd=ROOT, input=json.dumps(inputs), text=True,
    )
    results = json.loads(output)
    if len(results) != len(CASES):
        raise RuntimeError("Expected a result for each example")

    correct = total = 0
    for (_, skills, expected), pairs in zip(CASES, results):
        actual = dict(pairs)
        for skill in sorted(set(skills) | set(actual)):
            total += 1
            if skill not in actual:
                error = "missing requirement"
            elif skill not in skills:
                error = "unexpected requirement"
            elif actual[skill] != (skill in expected):
                error = "false match" if actual[skill] else "missed evidence"
            else:
                correct += 1
                continue
            print(f"{', '.join(skills)} — {skill} ({error})")

    print(f"{correct}/{total} skill checks passed across {len(CASES)} fictional examples.")
    semantic_failures = run_semantic_benchmark()
    return int(correct != total or semantic_failures != 0)


if __name__ == "__main__":
    raise SystemExit(main())
