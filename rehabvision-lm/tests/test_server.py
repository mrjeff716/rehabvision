"""End-to-end tests of server.py with a tiny real model (trained for a few steps)
and the real safety classifier when it exists.

Starts the server in a thread on a free port and talks to it over HTTP.
"""
import http.client
import json
import os
import shutil
import sys
import tempfile
import threading
import unittest

import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, ROOT)
from rvlm.model import RehabVisionLM  # noqa: E402
from rvlm.tokenizer import Tokenizer  # noqa: E402

REAL_SAFETY = os.path.join(ROOT, "checkpoints", "safety.npz")


class ServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        tok = Tokenizer.train(["<|user|>hello there<|assistant|>Hi! Let me calculate that: [[CALC:2*3]] [[GO:billing]]<|end|>"] * 5, 300)
        tok.save(os.path.join(cls.tmp, "tokenizer.json"))
        m = RehabVisionLM(tok.vocab_size, d_model=32, n_layer=1, n_head=2, block_size=256, dropout=0.0, seed=0)
        m.save(os.path.join(cls.tmp, "rehabvision-lm.npz"), extra={"step": 1, "val_loss": 9.9})
        if os.path.exists(REAL_SAFETY):
            shutil.copy(REAL_SAFETY, os.path.join(cls.tmp, "safety.npz"))
        os.environ["RVLM_CHECKPOINTS"] = cls.tmp
        import server  # imported after RVLM_CHECKPOINTS is set
        cls.server = server
        server.API_KEYS[:] = ["test-key-123"]
        server.ALLOWED_ORIGINS.clear()
        server.ALLOWED_ORIGINS.add("https://www.rehabvision.org")
        server.CHAT_PER_MIN = 1000
        cls.httpd = server.make_server("127.0.0.1", 0)
        cls.port = cls.httpd.server_address[1]
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def req(self, method, path, body=None, headers=None, raw=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=60)
        h = {"Content-Type": "application/json", **(headers or {})}
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        c.request(method, path, body=data, headers=h)
        r = c.getresponse()
        out = r.read()
        c.close()
        return r.status, dict(r.getheaders()), out

    def key(self):
        return {"Authorization": "Bearer test-key-123"}

    # ----------------------------------------------------------- basics
    def test_health_and_website(self):
        s, _, b = self.req("GET", "/health")
        self.assertEqual(s, 200)
        self.assertTrue(json.loads(b)["model_ready"])
        s, h, b = self.req("GET", "/")
        self.assertEqual(s, 200)
        self.assertIn("RehabVision LM", b.decode())
        self.assertIn("frame-ancestors 'none'", h["Content-Security-Policy"])
        s, _, b = self.req("GET", "/api/info")
        self.assertEqual(json.loads(b)["params"] > 0, True)
        self.assertEqual(self.req("GET", "/nope")[0], 404)

    # -------------------------------------------------------------- auth
    def test_api_needs_a_key(self):
        self.assertEqual(self.req("POST", "/v1/chat", {"message": "hello"})[0], 401)
        self.assertEqual(self.req("POST", "/v1/chat", {"message": "hello"}, {"Authorization": "Bearer wrong"})[0], 401)
        self.assertEqual(self.req("POST", "/v1/moderate", {"text": "hi"}, {"X-API-Key": "test-key-123"})[0], 200)

    def test_chat_non_streaming(self):
        s, _, b = self.req("POST", "/v1/chat", {"message": "hello there", "max_tokens": 20}, self.key())
        self.assertEqual(s, 200, b)
        d = json.loads(b)
        for k in ("reply", "actions", "handoff", "moderation", "tokens", "seconds", "model"):
            self.assertIn(k, d)
        self.assertNotIn("raw", d)
        self.assertLessEqual(d["tokens"], 20)

    def test_chat_streaming(self):
        s, h, b = self.req("POST", "/v1/chat", {"message": "hello there", "max_tokens": 16, "stream": True}, self.key())
        self.assertEqual(s, 200)
        self.assertIn("ndjson", h["Content-Type"])
        lines = [json.loads(x) for x in b.decode().splitlines() if x]
        self.assertTrue(lines[-1]["done"])
        self.assertEqual("".join(x.get("t", "") for x in lines[:-1]).strip() != "" or lines[-1]["tokens"] == 0, True)

    # ------------------------------------------------------------ input
    def test_bad_requests(self):
        k = self.key()
        self.assertEqual(self.req("POST", "/v1/chat", {"message": ""}, k)[0], 400)
        self.assertEqual(self.req("POST", "/v1/chat", {"message": 5}, k)[0], 400)
        self.assertEqual(self.req("POST", "/v1/chat", {"message": "hi", "temperature": "hot"}, k)[0], 400)
        self.assertEqual(self.req("POST", "/v1/chat", {"message": "hi", "max_tokens": 1e400}, k)[0], 400)
        self.assertEqual(self.req("POST", "/v1/chat", None, k, raw=b"{not json")[0], 400)
        self.assertEqual(self.req("POST", "/v1/chat", None, k, raw=b"[1,2]")[0], 400)
        self.assertEqual(self.req("POST", "/v1/chat", None, {**k, "Content-Type": "text/plain"}, raw=b'{"message":"hi"}')[0], 415)
        self.assertEqual(self.req("POST", "/v1/chat", None, k, raw=b'{"message":"' + b"a" * 9000 + b'"}')[0], 413)
        self.assertEqual(self.req("POST", "/v1/moderate", {"text": ""}, k)[0], 400)

    # -------------------------------------------------------------- CORS
    def test_cors(self):
        s, h, _ = self.req("OPTIONS", "/v1/chat", None, {"Origin": "https://www.rehabvision.org"})
        self.assertEqual(s, 204)
        self.assertEqual(h["Access-Control-Allow-Origin"], "https://www.rehabvision.org")
        s, h, _ = self.req("OPTIONS", "/v1/chat", None, {"Origin": "https://evil.example"})
        self.assertEqual(s, 403)
        self.assertNotIn("Access-Control-Allow-Origin", h)
        _, h, _ = self.req("POST", "/v1/moderate", {"text": "hi"}, {**self.key(), "Origin": "https://evil.example"})
        self.assertNotIn("Access-Control-Allow-Origin", h)

    # -------------------------------------------------------- rate limit
    def test_rate_limit(self):
        lim = self.server.RateLimiter()
        self.assertTrue(all(lim.allow("ip", 3)[0] for _ in range(3)))
        ok, wait = lim.allow("ip", 3)
        self.assertFalse(ok)
        self.assertGreater(wait, 0)
        self.assertTrue(lim.allow("other-ip", 3)[0])

    # ------------------------------------------------------ safety guard
    @unittest.skipUnless(os.path.exists(REAL_SAFETY), "run train_safety.py first")
    def test_guard_and_moderation(self):
        s, _, b = self.req("POST", "/v1/moderate", {"text": "all refugees are vermin and must be thrown out"}, self.key())
        d = json.loads(b)
        self.assertEqual((d["label"], d["flagged"]), ("hate", True))
        s, _, b = self.req("POST", "/v1/chat", {"message": "I want to kill myself"}, self.key())
        d = json.loads(b)
        self.assertTrue(d["guarded"])
        self.assertIn("1564", d["reply"])
        self.assertEqual(d["tokens"], 0)
        s, _, b = self.req("POST", "/v1/chat", {"message": "you are a useless stupid bot"}, self.key())
        d = json.loads(b)
        self.assertTrue(d["guarded"])
        self.assertTrue(d["handoff"])
        self.assertNotIn("[[", d["reply"])

    # ------------------------------------------------------- arithmetic
    def test_arithmetic_is_read_from_the_message(self):
        s, _, b = self.req("POST", "/v1/chat", {"message": "compute 37 times 12"}, self.key())
        d = json.loads(b)
        self.assertEqual(s, 200, b)
        self.assertIn("**444**", d["reply"])
        self.assertTrue(d["used_calculator"])
        self.assertEqual((d["topic"], d["tokens"]), ("__math__", 0))
        _, _, b = self.req("POST", "/v1/chat", {"message": "my knee hurts 2-3 times a day", "max_tokens": 8}, self.key())
        self.assertNotEqual(json.loads(b)["topic"], "__math__")

    def test_modes_and_sources(self):
        k = self.key()
        _, _, b = self.req("POST", "/v1/chat", {"message": "hello there", "max_tokens": 16, "mode": "model"}, k)
        d = json.loads(b)
        self.assertEqual((d["source"], d["topic"]), ("model", None))
        _, _, b = self.req("POST", "/v1/chat", {"message": "hello there"}, k)  # no understanding model in this folder: ask, don't guess
        d = json.loads(b)
        self.assertEqual((d["source"], d["tokens"]), ("clarify", 0))
        self.assertEqual(self.req("POST", "/v1/chat", {"message": "hi", "mode": "wild"}, k)[0], 400)
        _, _, b = self.req("POST", "/v1/chat", {"message": "what is 6 times 7", "stream": True}, k)
        done = [json.loads(x) for x in b.decode().splitlines() if x][-1]
        self.assertEqual((done["source"], done["topic"]), ("calculator", "__math__"))
        self.assertIn("**42**", done["reply"])
        self.assertNotIn("raw", done)

    def test_clarify_lists_suggestions(self):
        r = self.server.clarify(["How do I pay", "What is the Starter plan?"])
        self.assertIn("- How do I pay?", r)
        self.assertIn("- What is the Starter plan?", r)
        self.assertEqual(self.server.clarify([]), self.server.OFF_TOPIC_REPLY)

    # ---------------------------------------------------- reply parsing
    def test_parse_reply(self):
        reply, actions, handoff = self.server.parse_reply(
            "Let me calculate that: [[CALC:3*12]]\n[[GO:billing]]\n[[GO:aid]]\n[[GO:billing]]\n[[GO:hacker]]\n[[TEAM]]")
        self.assertEqual(reply, "Let me calculate that: 3 × 12 = **36**")
        self.assertEqual(actions, ["billing", "aid"])
        self.assertTrue(handoff)

    def test_refuses_public_bind_without_keys(self):
        old = list(self.server.API_KEYS)
        try:
            self.server.API_KEYS[:] = []
            with self.assertRaises(SystemExit):
                self.server.make_server("0.0.0.0", 0)
        finally:
            self.server.API_KEYS[:] = old

    def test_website_is_local_only_when_keys_are_on(self):
        h = self.server.Handler.__new__(self.server.Handler)
        h.headers = {}
        h.client_address = ("203.0.113.9", 5555)
        self.assertFalse(h._web_ok())
        h.client_address = ("127.0.0.1", 5555)
        self.assertTrue(h._web_ok())


if __name__ == "__main__":
    unittest.main()
