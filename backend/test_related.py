import json
from http.client import HTTPConnection
import socket
from threading import Thread
from time import monotonic, sleep
import unittest

import uvicorn

from backend.app import app
from backend.related import related_examples


class RelatedExamples(unittest.TestCase):
    def test_connections_with_different_wording(self):
        matches = related_examples(
            ["Experience in customer service", "Maintain accessible interfaces", "Create data visualizations using dashboards"],
            ["Assisted guests at a busy front desk.", "Tested keyboard navigation on tablets.", "Plotted trends for the sales team."],
            [None, None, None],
        )
        self.assertEqual([(m["requirement"], m["example"]) for m in matches], [(0, 0), (1, 1), (2, 2)])
        self.assertEqual(matches[1]["concepts"], ["Accessibility"])

    def test_avoids_invented_tool_equivalences_and_ambiguous_testing(self):
        self.assertFalse(related_examples(
            ["Build applications in Java", "SQL", "A/B testing", "Automated tests"],
            ["Built JavaScript tools.", "Used NoSQL", "Led usability testing."], [None] * 4
        ))
        self.assertEqual(related_examples(["A/B testing"], ["Ran split tests for checkout."], [None])[0]["example"], 0)

    def test_prefers_a_concrete_example_to_a_bare_skill(self):
        examples = ["Customer service", "Assisted guests at reception.", "Assisted guests at reception across 40 shifts."]
        self.assertEqual(related_examples(["Customer service"], examples, [None])[0]["example"], 2)
        self.assertEqual(related_examples(["Customer service"], examples, [2])[0]["example"], 1)

    def test_no_contact_or_denied_evidence(self):
        for line in ("No experience in customer support", "I never assisted guests.",
                     "Assisted guests. Call 213 555 0100", "Contact customer support at team@example.org"):
            with self.subTest(line=line):
                self.assertFalse(related_examples(["Customer service"], [line], [None]))
        self.assertFalse(related_examples(["Customer support not required"], ["Assisted guests"], [None]))

    def test_prefers_specific_evidence_and_skips_the_existing_example(self):
        lines = ["Built accessible web pages", "Created charts for reporting", "Built dashboards for screen readers."]
        req = ["Create accessible dashboards"]
        self.assertEqual(related_examples(req, lines, [None])[0]["example"], 2)
        self.assertEqual(related_examples(req, lines, [2])[0]["example"], 0)
        self.assertFalse(related_examples(req, [lines[2], lines[2]], [0]))

    def test_clause_negation_preserves_separate_positive_evidence(self):
        matches = related_examples(
            ["Customer research", "Customer service"],
            ["Without SQL experience, I led usability studies.", "No experience in customer support, but assisted guests at reception."],
            [None, None],
        )
        self.assertEqual([(m["requirement"], m["example"]) for m in matches], [(0, 0), (1, 1)])
        # Denied clauses still never credit the denied topic itself.
        self.assertFalse(related_examples(
            ["SQL"], ["Without SQL experience, I led usability studies."], [None]
        ))

    def test_denied_lists_and_contractions_do_not_become_suggestions(self):
        needs = ["Customer service", "Technical support", "Training"]
        for text in (
            "No experience in customer service, technical support, or training.",
            "I haven’t worked in customer service, technical support, or training.",
            "Without customer service, technical support or training experience.",
            "Customer service and technical support weren't required.",
        ):
            with self.subTest(text=text):
                self.assertEqual(related_examples(needs, [text], [None] * len(needs)), [])

    def test_preserves_the_positive_side_of_a_mixed_statement(self):
        examples = [
            "Resolved support tickets without escalation.",
            "No customer service, technical support or training, but built dashboards.",
            "I did not provide phone support, I led usability studies.",
        ]
        needs = ["Technical support", "Data visualization", "Customer research", "Training"]
        matches = related_examples(needs, examples, [None] * len(needs))
        self.assertEqual([(m["requirement"], m["example"]) for m in matches], [(0, 0), (1, 1), (2, 2)])

    def test_expanded_semantic_synonyms(self):
        matches = related_examples(
            ["Maintain CI/CD build pipelines", "Audit accessibility with screen readers", "Create design tokens", "Perform root cause analysis"],
            ["Built automated deployment workflows.", "Added ARIA labels for keyboard accessible menus.", "Maintained the shared pattern library.", "Resolved support tickets during outages."],
            [None] * 4,
        )
        self.assertEqual([(m["requirement"], m["example"]) for m in matches], [(0, 0), (1, 1), (2, 2), (3, 3)])

    def test_inflected_phrases_and_trailing_negation(self):
        matches = related_examples(
            ["Mentor teammates", "Automate workflows", "Create interactive reports", "Resolve customer issues"],
            [
                "Spent Fridays mentoring teammates on code structure.",
                "Focused on automating workflows across billing, never used Jenkins.",
                "Visualizing data with KPI reports for leadership.",
                "Supported clients during launches, without formal SLA tools.",
            ],
            [None] * 4,
        )
        self.assertEqual([(m["requirement"], m["example"]) for m in matches], [(0, 0), (1, 1), (2, 2), (3, 3)])
        # Ensure the trailing negated tool is still never credited.
        self.assertFalse(related_examples(
            ["CI/CD"], ["Focused on automating workflows across billing, never used Jenkins."], [None]
        ))


class LoopbackAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sock = socket.socket()
        sock.bind(("127.0.0.1", 0))
        cls.port = sock.getsockname()[1]
        config = uvicorn.Config(app, access_log=False, log_level="error", lifespan="off")
        cls.server = uvicorn.Server(config)
        cls.thread = Thread(target=cls.server.run, kwargs={"sockets": [sock]}, daemon=True)
        cls.thread.start()
        deadline = monotonic() + 5
        while not cls.server.started and cls.thread.is_alive() and monotonic() < deadline:
            sleep(.01)
        if not cls.server.started:
            cls.server.should_exit = True
            raise RuntimeError("Test server did not start")

    @classmethod
    def tearDownClass(cls):
        cls.server.should_exit = True
        cls.thread.join(5)

    def request(self, path, body=None, **headers):
        conn = HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            method = "GET" if body is None else "POST"
            params = {"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{self.port}", **headers}
            conn.request(method, path, json.dumps(body) if body is not None else None, params)
            response = conn.getresponse()
            return response.status, response.headers, response.read().decode()
        finally:
            conn.close()

    payload = {"requirements": ["Provide customer service"], "examples": ["Assisted guests at reception"], "excluded": [None]}
    path = "/api/related-experience"

    def test_local_html_and_device_only_configuration(self):
        status, headers, body = self.request("/")
        self.assertEqual(status, 200)
        self.assertIn('<meta name="resumematch-local" content="python">', body)
        self.assertEqual(headers["cache-control"], "no-store")
        status, headers, reader = self.request("/pdf-reader.json")
        self.assertEqual(status, 200)
        self.assertEqual(headers["content-type"], "application/json")
        self.assertEqual(len(json.loads(reader)), 2)
        status, headers, tools = self.request("/career-tools.json")
        self.assertEqual(status, 200)
        self.assertEqual(headers["content-type"], "application/json")
        self.assertIn("createTools", json.loads(tools))
        self.assertEqual(json.loads(self.request("/firebase.web.json")[2]), {})
        self.assertEqual(json.loads(self.request("/api/health")[2]), {"status": "ok", "mode": "local-python"})
        self.assertEqual(self.request("/src/engine.mts")[0], 404)
        self.assertEqual(self.request("/src/engine.mjs")[0], 404)

    def test_success_returns_indices_and_concepts_only(self):
        status, headers, body = self.request(self.path, self.payload)
        self.assertEqual(status, 200)
        self.assertEqual(headers["cache-control"], "no-store")
        self.assertEqual(json.loads(body), {"matches": [{"requirement": 0, "example": 0, "concepts": ["Customer service"]}]})

    def test_validation_does_not_return_private_text(self):
        for edits in ({"examples": ["sensitive " * 60]}, {"unknown": "sensitive"}, {"excluded": [1]},
                      {"excluded": [-1]}, {"excluded": [True]}, {"examples": []}, {"requirements": [" "]},
                      {"requirements": ["sensitive"] * 33}, {"examples": ["sensitive"] * 101}):
            with self.subTest(keys=list(edits)):
                status, _, body = self.request(self.path, {**self.payload, **edits})
                self.assertEqual(status, 422)
                self.assertNotIn("sensitive", body)
        self.assertEqual(self.request(self.path, {"examples": ["a" * 262144]})[0], 413)

    def test_local_origin_and_content_type(self):
        self.assertEqual(self.request(self.path, self.payload, Origin="https://example.org")[0], 403)
        self.assertEqual(self.request(self.path, self.payload, **{"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.request("/", Host="example.org")[0], 400)
