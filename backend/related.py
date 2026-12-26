"""Rank evidence by shared concepts. No user examples are cached or stored."""

from collections import Counter
from dataclasses import dataclass
import json
from math import log
from pathlib import Path
import re
from unicodedata import normalize

ROOT = Path(__file__).resolve().parents[1]

# These additional phrases are useful leads for review, not proof of a skill.
# Keep them out of the browser's score and its stricter skill detection.
RELATED = {
    "Customer service": ["assisted customers", "helped shoppers", "answered customer questions",
                         "assisted guests", "supported clients", "resolved customer issues",
                         "customer inquiries", "front desk support", "client support"],
    "Technical support": ["diagnosed device issues", "fixed hardware issues", "resolved support tickets",
                          "troubleshoot", "troubleshoot devices", "diagnosed software problems",
                          "root cause analysis", "incident response", "resolved bugs"],
    "Training": ["mentor", "mentored teammates", "trained new hires", "coached colleagues",
                 "onboarded new employees", "onboarding new hires", "taught", "ran workshops",
                 "pair programming", "code reviews"],
    "Collaboration": ["collaborated", "worked with developers", "worked across teams", "teamed up",
                      "cross functional", "led design reviews", "partnered with engineers",
                      "facilitated workshops"],
    "Communication": ["shared findings", "presented results", "delivered presentations",
                      "stakeholder alignment", "executive presentations", "status updates"],
    "Customer research": ["interviewed customers", "interviewed users", "usability studies",
                          "user testing", "observed participants", "user feedback",
                          "heuristic evaluation"],
    "Design systems": ["shared ui components", "component libraries", "reusable ui components",
                       "component library", "design tokens", "pattern library", "ui kit"],
    "Data analysis": ["interpreted data", "uncovered trends", "evaluated trends", "analyzed trends",
                      "analyzed metrics", "kpi analysis"],
    "Data visualization": ["dashboard", "dashboards", "visualized data", "plotted trends",
                           "interactive reports", "interactive dashboards", "kpi reports",
                           "reported metrics"],
    "Accessibility": ["screen reader", "screen readers", "keyboard navigation", "keyboard accessible",
                      "assistive technologies", "aria labels", "accessibility audits", "wcag"],
    "Documentation": ["wrote instructions", "authored guides", "created training guides", "runbooks",
                      "technical documentation", "api documentation", "standard operating procedures",
                      "maintained wiki"],
    "Performance optimization": ["cut latency", "sped up", "reduced load time", "faster page loads",
                                 "improved page speed", "reduced bundle size", "query optimization"],
    "Testing": ["wrote automated tests", "regression tests", "integration tests", "end to end tests"],
    "Experiment design": ["a b testing", "a b test", "split test", "split testing", "split tests"],
    "Automation": ["eliminated manual steps", "replaced manual processes", "scheduled scripts",
                   "reduced manual effort", "automated workflows", "built automation"],
    "Inventory": ["restocked", "reconciled stock", "cycle counts", "stock counts"],
    "Conflict resolution": ["de escalated", "resolved disputes", "handled escalations"],
    "Project management": ["coordinated projects", "planned project milestones", "managed timelines"],
    "CI/CD": ["ci cd", "build pipeline", "build pipelines", "automated deployment",
              "continuous integration", "continuous deployment", "release pipeline"],
}
# Avoid unrelated uses such as usability testing vs A/B testing, or retail vs app onboarding.
AMBIGUOUS = {"testing", "rest", "onboarding", "accuracy", "stores", "charts", "ai tools"}
# This grammar is shared with the browser scanner. Keep the original
# sentence for display, but extract concepts only from affirmative claims.
PATTERNS = json.loads((ROOT / "src" / "claim-patterns.json").read_text(encoding="utf-8"))
DENIED = re.compile(PATTERNS["denial"], re.I)
WAIVER = re.compile(PATTERNS["waiver"], re.I)
CLAUSE_SPLIT = re.compile(PATTERNS["boundary"], re.I)
TRAILING_AUXILIARY = re.compile(PATTERNS["trailingAuxiliary"], re.I)
ACTION = re.compile(PATTERNS["action"], re.I)
METRIC = re.compile(PATTERNS["metric"], re.I)
CONTACT = re.compile(r"@|(?:\d[\s().-]*){8,}|https?://|www\.", re.I)


def _strip_denied_clauses(text: str) -> str:
    if not DENIED.search(text):
        return text
    kept = []
    for part in CLAUSE_SPLIT.split(text):
        clause = part.strip()
        if not clause or WAIVER.search(clause):
            continue
        denial = DENIED.search(clause)
        if denial:
            clause = TRAILING_AUXILIARY.sub("", clause[:denial.start()].strip()).strip()
        if clause:
            kept.append(clause)
    return ". ".join(kept)


def tokenize(text: str) -> tuple[str, ...]:
    return tuple(re.findall(r"[a-z0-9]+", normalize("NFKC", text).casefold()))


def _stem_token(word: str) -> str:
    """Conservative inflection normalization used only for multi-word phrase lookup."""
    if len(word) < 5:
        return word
    if word.endswith("ies"):
        return word[:-3] + "y"
    for suffix in ("ing", "ed", "es", "s", "e"):
        if word.endswith(suffix) and len(word) - len(suffix) >= 3:
            stem = word[:-len(suffix)]
            if len(stem) >= 3 and stem[-1] == stem[-2]:
                return stem[:-1]
            return stem.rstrip("e") if suffix != "e" and len(stem) >= 5 else stem
    return word


def vocabulary():
    topics = json.loads((ROOT / "src" / "topics.json").read_text(encoding="utf-8"))
    exact = {}
    stemmed = {}
    for label in topics.keys() | RELATED.keys():
        for phrase in [label, *topics.get(label, []), *RELATED.get(label, [])]:
            words = tokenize(phrase)
            if " ".join(words) in AMBIGUOUS:
                continue
            exact.setdefault(words, set()).add(label)
            if len(words) >= 2:
                stemmed.setdefault(tuple(_stem_token(w) for w in words), set()).add(label)
    return exact, stemmed


PHRASES, STEMMED_PHRASES = vocabulary()
MAX_PHRASE = max(map(len, PHRASES))


@dataclass(frozen=True)
class Features:
    concepts: frozenset[str]
    words: frozenset[str]
    evidence_rank: int = 0


def features(text: str) -> Features:
    if CONTACT.search(text):
        return Features(frozenset(), frozenset())
    supported = _strip_denied_clauses(text)
    if not supported:
        return Features(frozenset(), frozenset())
    tokens = tokenize(supported)
    stems = tuple(_stem_token(w) for w in tokens)
    concepts = set()
    for start in range(len(tokens)):
        limit = min(MAX_PHRASE, len(tokens) - start)
        for size in range(1, limit + 1):
            hits = PHRASES.get(tokens[start:start + size])
            if hits:
                concepts.update(hits)
            elif size >= 2:
                concepts.update(STEMMED_PHRASES.get(stems[start:start + size], ()))
    action = ACTION.match(re.sub(r"^(?:I|we)\s+", "", supported, flags=re.I))
    rank = 0
    if action:
        rank = 2 if METRIC.search(re.sub(r"\b(?:19|20)\d\d\b", "", supported)) else 1
    return Features(frozenset(concepts), frozenset(w for w in tokens if len(w) > 3), rank)


def related_examples(requirements: list[str], examples: list[str], excluded: list[int | None]):
    """Return one alternative per requirement, using input indices instead of resume text."""
    candidates = [features(text) for text in examples]
    frequency = Counter(topic for item in candidates for topic in item.concepts)
    weights = {key: 1 + log((len(candidates) + 1) / (count + 1)) for key, count in frequency.items()}
    matches = []
    for index, requirement in enumerate(requirements):
        need = features(requirement)
        if not need.concepts:
            continue
        blocked = excluded[index]
        best = None
        best_rank = (0, 0, 0)
        for line, candidate in enumerate(candidates):
            if blocked is not None and candidate == candidates[blocked]:
                continue
            shared = need.concepts & candidate.concepts
            if not shared:
                continue
            # Reward distinctive shared concepts. Use overlap in wording only to break ties.
            # Break topic ties with evidence of actual work before literal wording.
            rank = (sum(weights[c] for c in sorted(shared)), candidate.evidence_rank,
                    len(need.words & candidate.words))
            if rank > best_rank:
                best_rank = rank
                best = {"requirement": index, "example": line, "concepts": sorted(shared)}
        if best is not None:
            matches.append(best)
    return matches
