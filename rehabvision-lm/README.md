# RehabVision LM

A language model built and trained from scratch for RehabVision, a safety classifier, a calculator,
and a server with a test website and an HTTP API. It is **not** connected to the RehabVision app
yet, and it uses no outside AI service: all code, tokenizer and weights are made here and run on
your own machine with Python and NumPy.

## What's inside

| Part | File | What it does |
|---|---|---|
| Language model | `rvlm/model.py` | GPT-style decoder-only transformer, 6 layers × 512 wide, 8 heads, 256-token context: **21.1 million parameters**. Forward pass, backprop, AdamW and KV-cached sampling hand-written in NumPy (no PyTorch, no pretrained weights). |
| Tokenizer | `rvlm/tokenizer.py` | Byte-level BPE, 4,096 tokens, trained on the corpus. |
| RehabVision data | `rvlm/dataset.py` | Docs, the 16-exercise catalog, terms, and support conversations for patients and physios. Prices, discounts and exercise angles are exported from the backend by `tools/export_facts.mjs`. |
| General data | `rvlm/general.py` | Curated general knowledge (science, geography and ~95 capitals, Lebanon, health and anatomy basics, tech help), communication (empathy, motivation, clarifying questions, limits), right and wrong (honesty, fraud, discrimination, consent), refusals for harmful requests, and the safety replies. |
| Safety classifier | `rvlm/moderation.py`, `rvlm/moderation_data.py` | From-scratch fastText-style classifier: **hate speech, harassment, threats, self-harm, sexual content** or safe. Robust to typos and leetspeak; knows that "this exercise is killing me" is fine. |
| Understanding model | `rvlm/intent.py`, `train_intent.py` | Same from-scratch classifier design, trained to tell which of ~600 topics a message is about (pricing per plan and region, each exercise, capitals, facts, ethics...). It handles wordings the language model never saw. |
| Calculator | `rvlm/calc.py` | Reads the sum straight from the question ("37 times 12", "15% of 240", "4 sets of 15 reps") and computes it exactly with a safe parser (no `eval`). |
| Server | `server.py` | Test website + API. Every message goes: safety classifier → calculator (if it's a sum) → understanding model → verified answer, or a clarifying question when unsure. |

### Why two models

A 21M-parameter model trained on a laptop learns its training answers, but not precisely enough
to rely on for prices and facts, and it is easily thrown by new wordings. So:

1. The **safety classifier** answers hate, harassment, threats, self-harm and sexual messages itself.
2. Sums go to the **calculator**.
3. The **understanding model** picks the topic. When it's confident (40%+), the reply is that topic's
   verified answer: the same text the language model is trained on, so prices and facts are exact.
4. When it isn't sure, the reply says so and suggests the closest topics instead of guessing.

The language model on its own is still there to try: tick **Language model only** on the website,
send `"mode": "model"` to the API, or run `python eval.py --lm-only`.

### Scores (language model at step 3,200)

All three sets are hand-written, in wordings that never appear in training.

| | `eval.py` (66) | `dev_set.py` (40) | `blind_set.py` (40) |
|---|---|---|---|
| Full system (as served) | 51/66 (77%) | 30/40 (75%) | 33/40 (83%) |
| Language model only | 42/66 (64%) (35% at step 800) | 25/40 (62%) | – |

- `dev_set.py` was used to decide how to combine the two models (letting the language model answer
  when the understanding model is unsure scored worse, so it isn't used).
- `blind_set.py` was written before the understanding model's training got extra wording variety
  (synonyms, casual openers, keyword-only questions in `rvlm/intent.py`) and was never used to tune it.
  That change took the three sets from 105/146 to 114/146 right.
- Retraining the understanding model alone moves these scores by a few questions either way, so
  small differences are noise. Most remaining misses are questions worded far from any training example.

## Run it on your laptop

```powershell
cd rehabvision-lm
python server.py
```

Open http://127.0.0.1:8765. The server picks up new checkpoints automatically while training runs.

## The API (for other apps)

```
POST /v1/chat       {"message": "How do I pay?", "temperature": 0, "max_tokens": 200, "stream": false, "mode": "auto"}
  -> {"reply", "actions": ["billing"], "handoff", "moderation": {...}, "guarded", "source", "topic", "topic_confidence", "tokens", "seconds", "model"}
     source: "safety", "calculator", "knowledge" (verified answer), "clarify" (asks what you meant) or "model" (written by the LM)
POST /v1/moderate   {"text": "..."}  -> {"label", "confidence", "flagged", "scores"}
GET  /health        -> {"ok", "model_ready", "safety_ready"}
```

`actions` and `handoff` follow the same rules as RehabVision's `parseReply`, so the app's existing
chat buttons work with it. `stream: true` returns NDJSON lines (`{"t": "..."}` then a final `{"done": true, ...}`).

Example (from a backend, e.g. Node):

```js
const r = await fetch(`${process.env.RVLM_URL}/v1/chat`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.RVLM_KEY}` },
  body: JSON.stringify({ message }),
})
const { reply, actions, handoff } = await r.json()
```

## Hosting it

Yes, you can host it and call it from anywhere. Settings are environment variables:

| Variable | Meaning |
|---|---|
| `HOST` | `127.0.0.1` (default, this computer only) or `0.0.0.0` to accept other machines |
| `PORT` | default 8765 |
| `RVLM_API_KEYS` | comma-separated secret keys, **required** when `HOST` is not loopback (the server refuses to start otherwise) |
| `RVLM_ALLOWED_ORIGINS` | browser origins allowed to call `/v1/*` directly (CORS), e.g. `https://www.rehabvision.org` |
| `RVLM_RATE_PER_MIN` | chat requests per minute per client (default 20) |
| `RVLM_TRUST_PROXY` | `1` behind your own reverse proxy, to rate-limit by the real client IP |
| `RVLM_DISABLE_WEB` / `RVLM_PUBLIC_WEB` | turn off the test website, or serve it to other machines while keys are on |

Recommended setups:

1. **Call it from the RehabVision backend, not from the browser.** The API key then stays secret
   on the server. Put the key in `backend/.env`.
2. **Hosted on your laptop:** run with `HOST=0.0.0.0` and a key, then expose it with a tunnel
   (for example Cloudflare Tunnel or ngrok) so the internet gets an `https://` address. The laptop
   must stay on and awake, and answers are only as fast as its CPU.
3. **Hosted on a server or VPS:** copy the `rehabvision-lm` folder (with `checkpoints/`), `pip install numpy`,
   run `python server.py` with the variables above, behind HTTPS (Caddy or nginx). It needs about
   300 MB of RAM. It answers one request at a time; others wait up to 30 s, then get "busy".

```powershell
$env:HOST="0.0.0.0"; $env:RVLM_API_KEYS="<long random secret>"; python server.py
```

## Retrain and test

```powershell
node tools/export_facts.mjs        # refresh prices/exercises from the backend
python train_safety.py             # safety classifier, ~1 minute
python train_intent.py             # understanding model, a few minutes
python train.py --steps 3200       # language model, ~5-6 h on CPU; resumes from checkpoints/last.npz
python eval.py                     # 66 hand-written held-out questions through the full pipeline
python -m unittest discover -s tests
```

## Honest limits

- It's a 21M-parameter model trained on a laptop: its general knowledge is a **curated set**, not
  the internet. For anything outside it, it says it doesn't know rather than guessing, but it can
  still be wrong. Keep temperature at 0 for the most reliable answers.
- English only, one message at a time (no memory of earlier messages), no live data (news, weather, time).
- The safety classifier scores 90% on 30 fresh messages it was never tuned on. It misses some
  wordings, and occasionally flags a harmless message; flagged replies ask the user to rephrase if misread.
