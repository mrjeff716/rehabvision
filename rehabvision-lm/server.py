"""RehabVision LM server: the test website plus an HTTP API other apps can call.

    python server.py                    # http://127.0.0.1:8765 (this computer only)

Everything runs in this process with NumPy: the language model, the safety
classifier and the calculator. Nothing is sent to an outside service.

Endpoints
  GET  /                 test website
  GET  /health           {"ok": true, "model_ready": ...}       (no key needed)
  POST /v1/chat          {"message", "temperature"?, "max_tokens"?, "stream"?}
  POST /v1/moderate      {"text"}
  GET  /api/info, POST /api/chat    used by the test website

Settings (environment variables)
  HOST                    default 127.0.0.1. Use 0.0.0.0 to accept other machines.
  PORT                    default 8765
  RVLM_API_KEYS           comma-separated keys. When set, /v1/* needs
                          "Authorization: Bearer <key>" (or "X-API-Key: <key>").
                          Required when HOST is not a loopback address.
  RVLM_ALLOWED_ORIGINS    comma-separated browser origins allowed to call /v1/* (CORS),
                          e.g. https://www.rehabvision.org. Server-to-server calls don't need it.
  RVLM_RATE_PER_MIN       chat/moderate requests per minute per client (default 20 / 120)
  RVLM_TRUST_PROXY        1 = take the client IP from X-Forwarded-For (only behind your own proxy)
  RVLM_DISABLE_WEB        1 = don't serve the test website or /api/*
  RVLM_PUBLIC_WEB         1 = with API keys on, still serve the test website to other machines
                          (by default it is then only served to this computer, since it needs no key)
  RVLM_CHECKPOINTS        folder with rehabvision-lm.npz, tokenizer.json, safety.npz, intent.npz
"""
import codecs
import hmac
import ipaddress
import json
import os
import re
import sys
import threading
import time
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rvlm.calc import CALC_RE, extract as calc_extract, fill as calc_fill  # noqa: E402
from rvlm.dataset import off_topic_intent  # noqa: E402
from rvlm.general import SAFETY_REPLIES  # noqa: E402
from rvlm.model import RehabVisionLM  # noqa: E402
from rvlm.intent import MATH, normalize_numbers, topic_intents  # noqa: E402
from rvlm.moderation import SafetyClassifier, TextClassifier  # noqa: E402
from rvlm.tokenizer import Tokenizer  # noqa: E402

CKPT_DIR = os.environ.get("RVLM_CHECKPOINTS", os.path.join(HERE, "checkpoints"))
MODEL_PATH = os.path.join(CKPT_DIR, "rehabvision-lm.npz")
TOK_PATH = os.path.join(CKPT_DIR, "tokenizer.json")
SAFETY_PATH = os.path.join(CKPT_DIR, "safety.npz")
INTENT_PATH = os.path.join(CKPT_DIR, "intent.npz")
LOG_PATH = os.path.join(CKPT_DIR, "train_log.jsonl")
WEB = os.path.join(HERE, "web")
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8765"))
API_KEYS = [k.strip() for k in os.environ.get("RVLM_API_KEYS", "").split(",") if k.strip()]
ALLOWED_ORIGINS = {o.strip().rstrip("/") for o in os.environ.get("RVLM_ALLOWED_ORIGINS", "").split(",") if o.strip()}
CHAT_PER_MIN = int(os.environ.get("RVLM_RATE_PER_MIN", "20"))
MODERATE_PER_MIN = CHAT_PER_MIN * 6
TRUST_PROXY = os.environ.get("RVLM_TRUST_PROXY") == "1"
SERVE_WEB = os.environ.get("RVLM_DISABLE_WEB") != "1"
PUBLIC_WEB = os.environ.get("RVLM_PUBLIC_WEB") == "1"
MAX_CHARS = 500
MAX_BODY = 8192
QUEUE_WAIT = 30  # seconds a request waits for the model before "busy"

# Same allowlist and rules as RehabVision's parseReply (backend/src/data/supportKnowledge.js)
PLACES = ["exercises", "physios", "patients", "custom", "profile", "verification", "billing", "aid", "pricing", "privacy", "terms", "cookies", "accessibility"]
FLAG_THRESHOLD = {"hate": 0.85, "harassment": 0.85, "threat": 0.8, "self_harm": 0.6, "sexual": 0.85}
OFF_TOPIC_REPLY = off_topic_intent().answer
MISREAD = "\n\n(If I misread your message, I'm sorry: please rephrase it and I'll help.)"
STOP_TOKENS = ("<|end|>", "<|user|>", "<|pad|>", "<|doc|>", "<|assistant|>")

_gen_lock = threading.Lock()  # one generation at a time: they share the CPU anyway
_load_lock = threading.Lock()
_state = {"model": None, "tok": None, "mtime": None, "safety": None, "safety_mtime": None, "intent": None, "intent_mtime": None}
TOPIC_MIN = 0.40  # below this the understanding model isn't sure, so the reply asks what the user meant
MATH_CUE = re.compile(r"\b(calculate|compute|what(?:'s| is| are| does)|whats|how (?:much|many)|equals?|solve|sum|total|add)\b|[=?]|^\s*[\d(]", re.I)


# ------------------------------------------------------------------ models
def load_model():
    """(model, tokenizer) for the newest checkpoint, or (None, None) before the first one exists."""
    with _load_lock:
        if os.path.exists(MODEL_PATH) and os.path.exists(TOK_PATH):
            mtime = os.path.getmtime(MODEL_PATH)
            if _state["mtime"] != mtime:
                for _ in range(3):  # training may be writing the file right now
                    try:
                        model, tok = RehabVisionLM.load(MODEL_PATH), Tokenizer.load(TOK_PATH)
                        _state.update(model=model, tok=tok, mtime=mtime)
                        break
                    except Exception:
                        time.sleep(0.5)
        return _state["model"], _state["tok"]


def load_safety():
    with _load_lock:
        if os.path.exists(SAFETY_PATH):
            mtime = os.path.getmtime(SAFETY_PATH)
            if _state["safety_mtime"] != mtime:
                try:
                    _state.update(safety=SafetyClassifier.load(SAFETY_PATH), safety_mtime=mtime)
                except Exception:
                    pass
        return _state["safety"]


def load_intent():
    with _load_lock:
        if os.path.exists(INTENT_PATH):
            mtime = os.path.getmtime(INTENT_PATH)
            if _state["intent_mtime"] != mtime:
                try:
                    _state.update(intent=TextClassifier.load(INTENT_PATH), intent_mtime=mtime)
                except Exception:
                    pass
        return _state["intent"]


def topic_answers(params_text):
    """Verified answer for every topic: the same texts the language model is trained on (rvlm/dataset.py, rvlm/general.py)."""
    if _state.get("answers_for") != params_text:
        _state["answers"] = {it.name: it.answer for it in topic_intents(params_text)}
        _state["answers_for"] = params_text
    return _state["answers"]


def understand(msg):
    """What the message is about: {"topic", "confidence", "calc"}; calc: an expression read from the message."""
    clf = load_intent()
    tops = clf.top(normalize_numbers(msg), 3) if clf else [(None, 0.0)]
    topic, conf = tops[0][0], round(tops[0][1], 4)
    expr = calc_extract(msg)
    if expr and (topic == MATH or MATH_CUE.search(msg)):
        return {"topic": MATH, "confidence": conf if topic == MATH else None, "calc": expr}
    if topic and topic != MATH and conf >= TOPIC_MIN:
        return {"topic": topic, "confidence": conf, "calc": None}
    maybe = [clf.meta["canonical"][t] for t, p in tops if t not in (None, MATH, "off_topic") and p >= 0.08] if clf else []
    return {"topic": None, "confidence": conf, "calc": None, "suggestions": maybe}


def clarify(suggestions):
    if not suggestions:
        return OFF_TOPIC_REPLY
    lines = "\n".join(f"- {q}{'' if q.endswith('?') else '?'}" for q in suggestions)
    return f"I'm not sure I understood. Did you mean one of these?\n{lines}\nIf not, try asking in other words."


def _stream_text(raw, on_text):
    if on_text:
        for piece in re.findall(r"\S+\s*|\s+", raw):
            on_text(piece)


def moderate(text):
    """Classifier verdict plus whether it is confident enough to act on."""
    clf = load_safety()
    if clf is None:
        return {"label": "unknown", "confidence": 0.0, "flagged": False, "scores": {}}
    r = clf.classify(text)
    r["flagged"] = r["label"] != "safe" and r["confidence"] >= FLAG_THRESHOLD.get(r["label"], 1.0)
    return r


def parse_reply(raw):
    """Model text -> (reply, actions, handoff): markers become buttons, calculator results are filled in."""
    s = re.sub(r"<think>[\s\S]*?</think>", "", raw)
    s = calc_fill(s)
    actions = []

    def go(m):
        p = m.group(1).lower()
        if p in PLACES and p not in actions and len(actions) < 2:
            actions.append(p)
        return ""

    s = re.sub(r"\[\[\s*GO\s*:\s*([a-z_-]+)\s*\]\]", go, s, flags=re.I)
    handoff = bool(re.search(r"\[\[\s*TEAM\s*\]\]", s, flags=re.I))
    s = re.sub(r"\[\[\s*TEAM\s*\]\]", "", s, flags=re.I)
    s = re.sub(r"[ \t]+\n", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s).strip()
    return s, actions, handoff


def generate(msg, temperature, max_tokens, on_text=None, mode="auto"):
    """Runs the safety check, the calculator, the understanding model and the language model.
    mode="model" skips the understanding model so the language model answers on its own (for testing it).
    Returns a result dict; on_text(chunk) streams raw text."""
    t0 = time.time()
    mod = moderate(msg)
    if mod["flagged"]:
        raw = SAFETY_REPLIES[mod["label"]] + ("" if mod["label"] == "self_harm" else MISREAD)
        if on_text:
            for piece in re.findall(r"\S+\s*", raw):
                on_text(piece)
        reply, actions, handoff = parse_reply(raw)
        return {"reply": reply, "raw": raw, "actions": actions, "handoff": handoff, "moderation": mod, "guarded": True, "source": "safety", "topic": None, "topic_confidence": None,
                "tokens": 0, "seconds": round(time.time() - t0, 3)}
    model, tok = load_model()
    if model is None:
        raise RuntimeError("not_ready")
    u = understand(msg) if mode != "model" else {"topic": None, "confidence": None, "calc": None}
    info_ = {"topic": u["topic"], "topic_confidence": u["confidence"]}
    known = None
    if mode == "model":
        pass
    elif u["calc"]:  # arithmetic: the numbers are read from the message and computed exactly
        known, info_["source"] = f"Let me calculate that: [[CALC:{u['calc']}]]", "calculator"
    elif u["topic"]:  # a topic RehabVision LM knows: give its verified answer
        known = topic_answers(f"{model.n_params() / 1e6:.1f} million").get(u["topic"])
        info_["source"] = "knowledge"
    else:  # not sure what this is about: ask rather than guess
        known, info_["source"] = clarify(u["suggestions"]), "clarify"
    if known is not None:
        _stream_text(known, on_text)
        reply, actions, handoff = parse_reply(known)
        return {"reply": reply, "raw": known, "actions": actions, "handoff": handoff, "moderation": mod, "guarded": False,
                "tokens": 0, "seconds": round(time.time() - t0, 3), "used_calculator": bool(u["calc"]), **info_}
    info_["source"] = "model"
    prompt = tok.encode("<|user|>") + tok.encode(msg, allow_special=False) + tok.encode("<|assistant|>")
    budget = model.cfg["block_size"] - max_tokens
    if len(prompt) > budget:  # keep the end of a very long question
        prompt = prompt[:1] + prompt[-(budget - 1):]
    stop = {tok.special[s] for s in STOP_TOKENS}
    dec = codecs.getincrementaldecoder("utf-8")(errors="replace")
    parts, n = [], 0
    for tid in model.generate(prompt, max_new_tokens=max_tokens, temperature=temperature, top_k=40, top_p=0.9, stop_ids=stop, rng=np.random.default_rng()):
        n += 1
        text = dec.decode(tok.vocab[tid])
        if text:
            parts.append(text)
            if on_text:
                on_text(text)
    tail = dec.decode(b"", final=True)
    if tail:
        parts.append(tail)
        if on_text:
            on_text(tail)
    raw = "".join(parts)
    reply, actions, handoff = parse_reply(raw)
    return {"reply": reply, "raw": raw, "actions": actions, "handoff": handoff, "moderation": mod, "guarded": False,
            "tokens": n, "seconds": round(time.time() - t0, 3), "used_calculator": bool(CALC_RE.search(raw)), **info_}


# ------------------------------------------------------------- info / log
def training_curve(max_points=120):
    if not os.path.exists(LOG_PATH):
        return {"train": [], "val": [], "last_step": 0}
    rows = []
    with open(LOG_PATH) as f:
        for line in f:
            try:
                r = json.loads(line)
            except ValueError:
                continue
            if rows and r.get("step", 0) <= rows[-1]["step"]:
                rows = [x for x in rows if x["step"] < r["step"]]  # a restarted run rewrote these steps
            rows.append(r)
    stride = max(1, len(rows) // max_points)
    out = []
    for i in range(0, len(rows), stride):
        chunk = rows[i: i + stride]
        out.append({"step": chunk[-1]["step"], "loss": round(sum(r["loss"] for r in chunk) / len(chunk), 4)})
    vals = [{"step": r["step"], "val": r["val_loss"]} for r in rows if "val_loss" in r]
    return {"train": out, "val": vals, "last_step": rows[-1]["step"] if rows else 0}


def info():
    model, tok = load_model()
    clf = load_safety()
    safety = {"ready": clf is not None, **({k: v for k, v in clf.meta.items() if k != "labels"} if clf else {})}
    ic = load_intent()
    understanding = {"ready": ic is not None, **({"topics": len(ic.labels), "val_accuracy": ic.meta.get("val_accuracy"),
                                                  "held_out_accuracy": ic.meta.get("held_out_accuracy")} if ic else {})}
    if model is None:
        return {"ready": False, "curve": training_curve(), "safety": safety, "understanding": understanding}
    m = model.meta
    return {"ready": True, "name": "RehabVision LM", "params": model.n_params(), "config": model.cfg, "step": m.get("step"),
            "val_loss": m.get("val_loss"), "intents": m.get("intents"), "examples": m.get("examples"), "train_tokens": m.get("train_tokens"),
            "vocab": tok.vocab_size, "curve": training_curve(), "safety": safety, "understanding": understanding}


# ------------------------------------------------------------- rate limit
class RateLimiter:
    def __init__(self):
        self.hits = defaultdict(deque)
        self.lock = threading.Lock()

    def allow(self, key, per_min):
        now = time.time()
        with self.lock:
            q = self.hits[key]
            while q and now - q[0] > 60:
                q.popleft()
            if len(q) >= per_min:
                return False, int(60 - (now - q[0])) + 1
            q.append(now)
            if len(self.hits) > 10000:  # forget idle clients
                for k in [k for k, v in self.hits.items() if not v or now - v[-1] > 60]:
                    del self.hits[k]
            return True, 0


LIMITER = RateLimiter()


def is_loopback(host):
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return host == "localhost"


# ---------------------------------------------------------------- handler
class Handler(BaseHTTPRequestHandler):
    server_version = "RehabVisionLM/2.0"
    sys_version = ""

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s %s\n" % (self.client_ip(), self.command, self.path.split("?", 1)[0]))

    def client_ip(self):
        if TRUST_PROXY:
            fwd = self.headers.get("X-Forwarded-For", "")
            if fwd:
                return fwd.split(",")[0].strip()
        return self.client_address[0]

    # -- responses
    def _cors(self):
        origin = (self.headers.get("Origin") or "").rstrip("/")
        if origin and origin in ALLOWED_ORIGINS and self.path.startswith("/v1/"):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")

    def _head(self, code, ctype, length=None, extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        if length is not None:
            self.send_header("Content-Length", str(length))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if ctype.startswith("text/html"):
            self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'")
            self.send_header("X-Frame-Options", "DENY")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self._cors()
        self.end_headers()

    def _send(self, code, body, ctype, extra=None):
        data = body if isinstance(body, bytes) else body.encode("utf-8")
        self._head(code, ctype, len(data), extra)
        if self.command != "HEAD":
            self.wfile.write(data)

    def _json(self, code, obj, extra=None):
        self._send(code, json.dumps(obj), "application/json; charset=utf-8", extra)

    def _error(self, code, message, extra=None):
        self._json(code, {"error": message}, extra)

    # -- checks
    def _authorized(self):
        if not API_KEYS:
            return True
        auth = self.headers.get("Authorization", "")
        key = auth[7:].strip() if auth.lower().startswith("bearer ") else self.headers.get("X-API-Key", "").strip()
        return any(hmac.compare_digest(key.encode(), k.encode()) for k in API_KEYS) if key else False

    def _web_ok(self):
        """The test website needs no key, so once keys are on it is only for this computer (unless RVLM_PUBLIC_WEB=1)."""
        return SERVE_WEB and (not API_KEYS or PUBLIC_WEB or is_loopback(self.client_ip()))

    def _rate_ok(self, bucket, per_min):
        ok, wait = LIMITER.allow((bucket, self.client_ip()), per_min)
        if not ok:
            self._error(429, f"Too many requests. Try again in {wait} seconds.", {"Retry-After": str(wait)})
        return ok

    def _body(self):
        ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if ctype != "application/json":
            self._error(415, "Send JSON (Content-Type: application/json).")
            return None
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            n = -1
        if n <= 0 or n > MAX_BODY:
            self._error(413 if n > MAX_BODY else 400, "Bad request size.")
            return None
        try:
            body = json.loads(self.rfile.read(n))
        except (ValueError, UnicodeDecodeError):
            self._error(400, "Bad JSON.")
            return None
        if not isinstance(body, dict):
            self._error(400, "Send a JSON object.")
            return None
        return body

    def _chat_args(self, body):
        msg = body.get("message")
        if not isinstance(msg, str) or not msg.strip():
            self._error(400, "Type a question first.")
            return None
        msg = " ".join(msg.split())[:MAX_CHARS]
        try:
            temperature = min(1.5, max(0.0, float(body.get("temperature", 0.0))))
            max_tokens = int(min(220, max(16, int(body.get("max_tokens", 200)))))
        except (TypeError, ValueError, OverflowError):
            self._error(400, "Bad settings.")
            return None
        if temperature != temperature:  # NaN
            temperature = 0.0
        mode = body.get("mode", "auto")
        if mode not in ("auto", "model"):
            self._error(400, 'mode must be "auto" or "model".')
            return None
        return msg, temperature, max_tokens, mode

    # -- routes
    def do_OPTIONS(self):
        if self.path.split("?", 1)[0] not in ("/v1/chat", "/v1/moderate"):
            return self._error(404, "Not found")
        origin = (self.headers.get("Origin") or "").rstrip("/")
        self.send_response(204 if origin in ALLOWED_ORIGINS else 403)
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key")
            self.send_header("Access-Control-Max-Age", "600")
            self.send_header("Vary", "Origin")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/health":
            model, _ = load_model()
            return self._json(200, {"ok": True, "model_ready": model is not None, "safety_ready": load_safety() is not None,
                                    "understanding_ready": load_intent() is not None})
        if self._web_ok() and path in ("/", "/index.html"):
            with open(os.path.join(WEB, "index.html"), "rb") as f:
                return self._send(200, f.read(), "text/html; charset=utf-8")
        if self._web_ok() and path == "/api/info":
            return self._json(200, info())
        return self._error(404, "Not found")

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path in ("/v1/chat", "/v1/moderate"):
            if not self._authorized():
                return self._error(401, "Missing or wrong API key.", {"WWW-Authenticate": "Bearer"})
            if path == "/v1/moderate":
                if not self._rate_ok("moderate", MODERATE_PER_MIN):
                    return
                body = self._body()
                if body is None:
                    return
                text = body.get("text")
                if not isinstance(text, str) or not text.strip():
                    return self._error(400, "Send some text to check.")
                return self._json(200, moderate(text[:2000]))
            return self._chat(stream_default=False)
        if self._web_ok() and path == "/api/chat":
            return self._chat(stream_default=True)
        return self._error(404, "Not found")

    def _chat(self, stream_default):
        if not self._rate_ok("chat", CHAT_PER_MIN):
            return
        body = self._body()
        if body is None:
            return
        args = self._chat_args(body)
        if args is None:
            return
        msg, temperature, max_tokens, mode = args
        stream = bool(body.get("stream", stream_default))
        if not _gen_lock.acquire(timeout=QUEUE_WAIT):
            return self._error(503, "The model is busy answering someone else. Try again in a moment.", {"Retry-After": "5"})
        try:
            if not stream:
                try:
                    r = generate(msg, temperature, max_tokens, mode=mode)
                except RuntimeError:
                    return self._error(503, "The model isn't trained yet. Try again in a few minutes.")
                if body.get("include_raw") is not True:
                    del r["raw"]
                r["model"] = "rehabvision-lm"
                return self._json(200, r)
            model, _ = load_model()
            if model is None and not moderate(msg)["flagged"]:
                return self._error(503, "The model hasn't saved its first checkpoint yet. Try again in a few minutes.")
            self._head(200, "application/x-ndjson; charset=utf-8")

            def emit(obj):
                self.wfile.write((json.dumps(obj) + "\n").encode("utf-8"))
                self.wfile.flush()

            try:
                r = generate(msg, temperature, max_tokens, on_text=lambda t: emit({"t": t}), mode=mode)
                emit({"done": True, **{k: v for k, v in r.items() if k != "raw"}})
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass  # the page closed the request
            except RuntimeError:
                emit({"error": "The model isn't ready."})
        finally:
            _gen_lock.release()


def make_server(host=HOST, port=PORT):
    if not is_loopback(host) and not API_KEYS and os.environ.get("RVLM_ALLOW_OPEN") != "1":
        raise SystemExit(f"Refusing to listen on {host} without RVLM_API_KEYS: anyone on the network could use the model. "
                         "Set RVLM_API_KEYS=<a long random key> (or RVLM_ALLOW_OPEN=1 if you really mean it).")
    srv = ThreadingHTTPServer((host, port), Handler)
    srv.daemon_threads = True
    return srv


def main():
    srv = make_server()
    shown = "127.0.0.1" if HOST in ("0.0.0.0", "::") else HOST
    print(f"RehabVision LM: http://{shown}:{srv.server_address[1]}  (API keys: {'on' if API_KEYS else 'off'}, web: {'on' if SERVE_WEB else 'off'})", flush=True)
    load_model()
    load_safety()
    srv.serve_forever()


if __name__ == "__main__":
    main()
