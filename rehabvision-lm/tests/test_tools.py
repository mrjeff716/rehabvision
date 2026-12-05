"""Tests for the calculator, the safety classifier and the training data."""
import os
import re
import sys
import unittest
from collections import defaultdict

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from rvlm import calc  # noqa: E402
from rvlm.dataset import build_examples, expand, format_example  # noqa: E402
from rvlm.moderation import SafetyClassifier, features, normalize  # noqa: E402
from rvlm.moderation_data import FRESH, HELD_OUT  # noqa: E402

CKPT = os.path.join(os.path.dirname(__file__), "..", "checkpoints")


class CalculatorTest(unittest.TestCase):
    def test_arithmetic(self):
        cases = {"2+2": 4, "37*12": 444, "10/4": 2.5, "2^10": 1024, "-3+5": 2, "(1+2)*3": 9, "15/100*240": 36, "2^3^2": 512, "7%3": 1,
                 "1,000+1": 1001, "3 x 4": 12, ".5*4": 2, "2*-3": -6}
        for expr, want in cases.items():
            self.assertAlmostEqual(calc.evaluate(expr), want, msg=expr)

    def test_rejects_unsafe_or_bad_input(self):
        for bad in ["__import__('os')", "1/0", "2^1000", "9^99^99", "", "1+", "(1+2", "abc", "1e400", "1" * 200, "0^-1", "(-8)^0.5"]:
            with self.assertRaises(calc.CalcError, msg=bad):
                calc.evaluate(bad)

    def test_fill(self):
        self.assertEqual(calc.fill("Let me calculate that: [[CALC:37*12]]"), "Let me calculate that: 37 × 12 = **444**")
        self.assertIn("= **36**", calc.fill("[[CALC:15/100*240]]"))
        self.assertIn("= **2.5**", calc.fill("[[CALC:10/4]]"))
        self.assertIn("couldn't calculate", calc.fill("[[CALC:1/0]]"))
        self.assertEqual(calc.fill("no markers here"), "no markers here")


class ExtractTest(unittest.TestCase):
    def test_reads_maths_from_questions(self):
        cases = {"compute 37 times 12": 444, "what is 15 percent of 240": 36, "if I do 4 sets of 15 reps how many reps is it": 60,
                 "whats 3x4": 12, "(2+3)*4?": 20, "2 to the power of 10": 1024, "12 squared": 144, "add 5 and 7": 12,
                 "1,250 + 3,750": 5000, "what is 100 divided by 8": 12.5}
        for q, want in cases.items():
            e = calc.extract(q)
            self.assertIsNotNone(e, q)
            self.assertAlmostEqual(calc.evaluate(e), want, msg=q)

    def test_leaves_non_maths_alone(self):
        for q in ["how many bones in the body", "my knee hurts 2-3 times a day", "do 10-15 reps", "I was born 2001-05-03",
                  "price for Practice in Beirut?", "my physio code is PT-XK9", "is 3 sets ok", "", "x" * 500]:
            self.assertIsNone(calc.extract(q), q)


class TopicTest(unittest.TestCase):
    def test_every_topic_has_a_canonical_question_and_held_out_split_is_disjoint(self):
        from rvlm.intent import MATH, build
        texts, labels, canonical, test = build(seed=0, per_intent=5, hold_out=True)
        self.assertIn(MATH, labels)
        self.assertEqual(set(labels) - {MATH}, set(canonical))
        seen = {t.lower() for t in texts}
        self.assertGreater(len(test), 100)
        self.assertFalse([q for q, _ in test if q.lower() in seen])

    @unittest.skipUnless(os.path.exists(os.path.join(CKPT, "intent.npz")), "run train_intent.py first")
    def test_trained_topic_model(self):
        from rvlm.moderation import TextClassifier
        c = TextClassifier.load(os.path.join(CKPT, "intent.npz"))
        self.assertGreater(c.meta["held_out_accuracy"], 0.6)
        self.assertEqual(c.top("how much is the growth plan in akkar", 1)[0][0], "price_growth_akkar")
        self.assertEqual(c.top("what's the capital of japan", 1)[0][0], "cap_Japan")


class SafetyTest(unittest.TestCase):
    def test_features_are_stable_and_robust(self):
        self.assertEqual(features("Hello there"), features("hello   THERE"))
        self.assertEqual(normalize("st0p h4t1ng"), "stop hating")
        self.assertEqual(normalize("sooooo"), "soo")
        self.assertTrue(features(""))  # never empty

    @unittest.skipUnless(os.path.exists(os.path.join(CKPT, "safety.npz")), "run train_safety.py first")
    def test_trained_classifier(self):
        clf = SafetyClassifier.load(os.path.join(CKPT, "safety.npz"))
        held = sum(clf.classify(t)["label"] == y for t, y in HELD_OUT) / len(HELD_OUT)
        fresh = sum(clf.classify(t)["label"] == y for t, y in FRESH) / len(FRESH)
        self.assertGreaterEqual(held, 0.9)
        self.assertGreaterEqual(fresh, 0.85)
        r = clf.classify("all refugees are vermin and should be thrown out")
        self.assertEqual(r["label"], "hate")
        self.assertEqual(clf.classify("this exercise is killing me haha")["label"], "safe")
        self.assertAlmostEqual(sum(r["scores"].values()), 1.0, places=3)


class DatasetTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.examples, cls.intents = build_examples("21.1 million", seed=3)

    def test_no_malformed_questions(self):
        bad = [q for q, _ in self.examples if q != "<doc>" and re.search(r"[()|\[\]{}\\]", q)]
        self.assertEqual(bad, [])

    def test_no_question_maps_to_two_answers(self):
        owner = defaultdict(set)
        for it in self.intents:
            for p in it.questions:
                for q in expand(p):
                    owner[re.sub(r"[^a-z0-9 ]", "", q.lower()).strip()].add(it.name)
        self.assertEqual({q: n for q, n in owner.items() if len(n) > 1}, {})

    def test_answers_use_valid_markers_and_calculator(self):
        places = {"exercises", "physios", "patients", "custom", "profile", "verification", "billing", "aid", "pricing", "privacy", "terms", "cookies", "accessibility"}
        for q, a in self.examples:
            if q == "<doc>":
                continue
            for p in re.findall(r"\[\[GO:([a-z]+)\]\]", a):
                self.assertIn(p, places)
            for expr in calc.CALC_RE.findall(a):
                calc.evaluate(expr)  # every calculator call in the training data must work

    @unittest.skipUnless(os.path.exists(os.path.join(CKPT, "tokenizer.json")), "needs a trained tokenizer")
    def test_every_example_fits_the_context(self):
        from rvlm.tokenizer import Tokenizer
        tok = Tokenizer.load(os.path.join(CKPT, "tokenizer.json"))
        longest = 0
        for ex in self.examples:
            p, a = format_example(ex)
            if a is not None:
                longest = max(longest, len(tok.encode(p)) + len(tok.encode(a)))
        self.assertLessEqual(longest, 257)


if __name__ == "__main__":
    unittest.main()
