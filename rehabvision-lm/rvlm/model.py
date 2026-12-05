"""RehabVision LM: a decoder-only transformer (GPT-style) written from scratch in NumPy.

Everything is here: the forward pass, hand-derived backpropagation for every
layer, AdamW, and a KV-cached sampler for fast generation. No deep-learning
framework is used.

Architecture (pre-LayerNorm):
    x = token_embedding + position_embedding
    repeat n_layer times:
        x = x + Dropout(Attention(LayerNorm(x)))     # causal multi-head self-attention
        x = x + Dropout(MLP(LayerNorm(x)))           # Linear -> GELU -> Linear (4x wide)
    logits = LayerNorm(x) @ token_embedding.T        # tied input/output embeddings
"""
import json
import math
from concurrent.futures import ThreadPoolExecutor

import numpy as np

GELU_C = math.sqrt(2.0 / math.pi)
_POOL = ThreadPoolExecutor(max_workers=8)
PAR_MIN = 1 << 16  # arrays smaller than this are not split across threads


def bmm(a, b):
    """Batched matmul over the leading (batch) axis, split across threads.

    NumPy runs stacked matmuls on one core; the batch items are independent, so
    threads (NumPy releases the GIL) give a large speed-up for attention.
    """
    n = a.shape[0]
    if n < 4:
        return np.matmul(a, b)
    out = np.empty(a.shape[:-1] + (b.shape[-1],), dtype=np.result_type(a, b))
    chunks = np.array_split(np.arange(n), min(8, n))

    def run(idx):
        s, e = idx[0], idx[-1] + 1
        np.matmul(a[s:e], b[s:e], out=out[s:e])

    list(_POOL.map(run, chunks))
    return out


def par(fn, *args):
    """Run fn on chunks of the leading axis in threads and stitch the outputs.

    Element-wise NumPy ops use one core; on big activations they are the main
    cost after the matmuls. Every arg is split along axis 0; fn returns one
    array or a tuple of arrays, each with the same leading axis.
    """
    n = args[0].shape[0]
    if n < 2 or args[0].size < PAR_MIN:
        return fn(*args)
    parts = np.array_split(np.arange(n), min(8, n))
    res = list(_POOL.map(lambda ix: fn(*(a[ix[0]: ix[-1] + 1] for a in args)), parts))
    if isinstance(res[0], tuple):
        return tuple(np.concatenate([r[i] for r in res]) for i in range(len(res[0])))
    return np.concatenate(res)


def _ln(x, g, b, eps=1e-5):
    mu = x.mean(-1, keepdims=True)
    xc = x - mu
    var = (xc * xc).mean(-1, keepdims=True)
    rstd = 1.0 / np.sqrt(var + eps)
    xhat = xc * rstd
    return xhat * g + b, xhat, rstd


def layernorm_fwd(x, g, b):
    out, xhat, rstd = par(lambda xx: _ln(xx, g, b), x)
    return out, (xhat, rstd, g)


def layernorm_bwd(dout, cache):
    xhat, rstd, g = cache
    d = xhat.shape[-1]
    dg = (dout * xhat).reshape(-1, d).sum(0)
    db = dout.reshape(-1, d).sum(0)

    def core(do, xh, rs):
        dxhat = do * g
        return rs * (dxhat - dxhat.mean(-1, keepdims=True) - xh * (dxhat * xh).mean(-1, keepdims=True))

    return par(core, dout, xhat, rstd), dg, db


def _gelu_fwd(a):
    t = np.tanh(GELU_C * (a + 0.044715 * a * a * a))
    return 0.5 * a * (1.0 + t), t


def gelu_fwd(a):
    return par(_gelu_fwd, a)


def _gelu_bwd(dout, a, t):
    da = 0.5 * (1.0 + t) + 0.5 * a * (1.0 - t * t) * GELU_C * (1.0 + 3 * 0.044715 * a * a)
    return dout * da


def gelu_bwd(dout, a, t):
    return par(_gelu_bwd, dout, a, t)


def _softmax(x):
    m = x.max(-1, keepdims=True)
    e = np.exp(x - m)
    e /= e.sum(-1, keepdims=True)
    return e


def softmax_bwd(att, datt):
    return par(lambda a, da: a * (da - (da * a).sum(-1, keepdims=True)), att, datt)


def softmax(x):
    return par(_softmax, x)


class RehabVisionLM:
    def __init__(self, vocab_size, d_model=512, n_layer=8, n_head=8, block_size=256, dropout=0.1, seed=0, dtype=np.float32):
        assert d_model % n_head == 0
        self.cfg = dict(vocab_size=vocab_size, d_model=d_model, n_layer=n_layer, n_head=n_head, block_size=block_size, dropout=dropout)
        self.dtype = dtype
        rng = np.random.default_rng(seed)
        d = d_model
        std = 0.02
        res_std = 0.02 / math.sqrt(2 * n_layer)  # GPT-2 scaling for residual projections

        def nrm(shape, s):
            return (rng.standard_normal(shape) * s).astype(dtype)

        p = {"wte": nrm((vocab_size, d), std), "wpe": nrm((block_size, d), 0.01)}
        for l in range(n_layer):
            p[f"h{l}.ln1_g"] = np.ones(d, dtype)
            p[f"h{l}.ln1_b"] = np.zeros(d, dtype)
            p[f"h{l}.w_qkv"] = nrm((d, 3 * d), std)
            p[f"h{l}.b_qkv"] = np.zeros(3 * d, dtype)
            p[f"h{l}.w_o"] = nrm((d, d), res_std)
            p[f"h{l}.b_o"] = np.zeros(d, dtype)
            p[f"h{l}.ln2_g"] = np.ones(d, dtype)
            p[f"h{l}.ln2_b"] = np.zeros(d, dtype)
            p[f"h{l}.w_fc"] = nrm((d, 4 * d), std)
            p[f"h{l}.b_fc"] = np.zeros(4 * d, dtype)
            p[f"h{l}.w_pr"] = nrm((4 * d, d), res_std)
            p[f"h{l}.b_pr"] = np.zeros(d, dtype)
        p["lnf_g"] = np.ones(d, dtype)
        p["lnf_b"] = np.zeros(d, dtype)
        self.params = p
        self._mask_cache = {}

    # ------------------------------------------------------------------ utils
    def n_params(self):
        return int(sum(v.size for v in self.params.values()))

    def _causal(self, T):
        m = self._mask_cache.get(T)
        if m is None:
            m = np.triu(np.full((T, T), -1e9, dtype=self.dtype), k=1)
            self._mask_cache[T] = m
        return m

    def _dropout(self, x, rng):
        p = self.cfg["dropout"]
        if rng is None or p <= 0:
            return x, None
        keep = (rng.random(x.shape, dtype=np.float32) >= p).astype(self.dtype) * self.dtype(1.0 / (1.0 - p))
        return x * keep, keep

    # --------------------------------------------------------------- training
    def forward_backward(self, idx, targets, weights, rng=None):
        """Loss and gradients for a batch.

        idx, targets: (B, T) int arrays; weights: (B, T) loss weight per position
        (0 for prompt/padding, 1 for tokens the model must learn to write).
        rng: a numpy Generator to enable dropout (None = no dropout).
        """
        P, cfg, dt = self.params, self.cfg, self.dtype
        B, T = idx.shape
        d, H, L = cfg["d_model"], cfg["n_head"], cfg["n_layer"]
        hd = d // H
        scale = dt(1.0 / math.sqrt(hd))
        mask = self._causal(T)

        x = P["wte"][idx] + P["wpe"][:T]
        x, keep_emb = self._dropout(x, rng)
        caches = []
        for l in range(L):
            pre = f"h{l}."
            h, c_ln1 = layernorm_fwd(x, P[pre + "ln1_g"], P[pre + "ln1_b"])
            qkv = (h.reshape(-1, d) @ P[pre + "w_qkv"] + P[pre + "b_qkv"])
            q, k, v = np.split(qkv.reshape(B, T, 3, H, hd).transpose(2, 0, 3, 1, 4), 3, axis=0)
            q, k, v = q[0], k[0], v[0]  # (B, H, T, hd)
            att = bmm(q, k.transpose(0, 1, 3, 2)) * scale + mask
            att = softmax(att)
            y = bmm(att, v).transpose(0, 2, 1, 3).reshape(B, T, d)
            o = (y.reshape(-1, d) @ P[pre + "w_o"] + P[pre + "b_o"]).reshape(B, T, d)
            o, keep1 = self._dropout(o, rng)
            x = x + o
            h2, c_ln2 = layernorm_fwd(x, P[pre + "ln2_g"], P[pre + "ln2_b"])
            a = (h2.reshape(-1, d) @ P[pre + "w_fc"] + P[pre + "b_fc"]).reshape(B, T, 4 * d)
            g, t = gelu_fwd(a)
            m = (g.reshape(-1, 4 * d) @ P[pre + "w_pr"] + P[pre + "b_pr"]).reshape(B, T, d)
            m, keep2 = self._dropout(m, rng)
            x = x + m
            caches.append((h, c_ln1, q, k, v, att, y, keep1, h2, c_ln2, a, g, t, keep2))
        xf, c_lnf = layernorm_fwd(x, P["lnf_g"], P["lnf_b"])
        logits = (xf.reshape(-1, d) @ P["wte"].T).reshape(B, T, -1)  # (B, T, V)

        # cross-entropy, weighted
        V = logits.shape[-1]
        probs = softmax(logits)
        del logits
        wsum = float(weights.sum())
        flat_p = probs.reshape(-1, V)
        rows = np.arange(B * T)
        tflat = targets.reshape(-1)
        nll = -np.log(flat_p[rows, tflat] + 1e-12)
        loss = float((nll * weights.reshape(-1)).sum() / wsum)

        dlogits = flat_p  # reuse buffer: softmax - onehot, times weight
        dlogits[rows, tflat] -= 1.0
        dlogits *= (weights.reshape(-1, 1) / wsum).astype(dt)
        dlogits = dlogits.reshape(B, T, V)

        G = {k_: None for k_ in P}
        G["wte"] = dlogits.reshape(-1, V).T @ xf.reshape(-1, d)
        dxf = (dlogits.reshape(-1, V) @ P["wte"]).reshape(B, T, d)
        del dlogits, probs, flat_p
        dx, G["lnf_g"], G["lnf_b"] = layernorm_bwd(dxf, c_lnf)

        for l in reversed(range(L)):
            pre = f"h{l}."
            h, c_ln1, q, k, v, att, y, keep1, h2, c_ln2, a, g, t, keep2 = caches[l]
            # MLP branch
            dm = dx * keep2 if keep2 is not None else dx
            G[pre + "w_pr"] = g.reshape(-1, 4 * d).T @ dm.reshape(-1, d)
            G[pre + "b_pr"] = dm.reshape(-1, d).sum(0)
            dg = (dm.reshape(-1, d) @ P[pre + "w_pr"].T).reshape(B, T, 4 * d)
            da = gelu_bwd(dg, a, t)
            G[pre + "w_fc"] = h2.reshape(-1, d).T @ da.reshape(-1, 4 * d)
            G[pre + "b_fc"] = da.reshape(-1, 4 * d).sum(0)
            dh2 = (da.reshape(-1, 4 * d) @ P[pre + "w_fc"].T).reshape(B, T, d)
            dxl, G[pre + "ln2_g"], G[pre + "ln2_b"] = layernorm_bwd(dh2, c_ln2)
            dx = dx + dxl
            # attention branch
            do = dx * keep1 if keep1 is not None else dx
            G[pre + "w_o"] = y.reshape(-1, d).T @ do.reshape(-1, d)
            G[pre + "b_o"] = do.reshape(-1, d).sum(0)
            dy = (do.reshape(-1, d) @ P[pre + "w_o"].T).reshape(B, T, H, hd).transpose(0, 2, 1, 3)
            datt = bmm(dy, v.transpose(0, 1, 3, 2))
            dv = bmm(att.transpose(0, 1, 3, 2), dy)
            ds = softmax_bwd(att, datt)
            ds *= scale
            dq = bmm(ds, k)
            dk = bmm(ds.transpose(0, 1, 3, 2), q)
            dqkv = np.stack([dq, dk, dv], axis=0).transpose(1, 3, 0, 2, 4).reshape(B, T, 3 * d)
            G[pre + "w_qkv"] = h.reshape(-1, d).T @ dqkv.reshape(-1, 3 * d)
            G[pre + "b_qkv"] = dqkv.reshape(-1, 3 * d).sum(0)
            dh = (dqkv.reshape(-1, 3 * d) @ P[pre + "w_qkv"].T).reshape(B, T, d)
            dxl, G[pre + "ln1_g"], G[pre + "ln1_b"] = layernorm_bwd(dh, c_ln1)
            dx = dx + dxl
            caches[l] = None

        if keep_emb is not None:
            dx = dx * keep_emb
        G["wpe"] = np.zeros_like(P["wpe"])
        G["wpe"][:T] = dx.sum(0)
        np.add.at(G["wte"], idx.reshape(-1), dx.reshape(-1, d))
        return loss, G

    def loss(self, idx, targets, weights):
        """Forward-only weighted loss (no dropout), for validation."""
        logits = self.logits(idx)
        V = logits.shape[-1]
        lp = logits - logits.max(-1, keepdims=True)
        lp = lp - np.log(np.exp(lp).sum(-1, keepdims=True))
        nll = -lp.reshape(-1, V)[np.arange(idx.size), targets.reshape(-1)]
        return float((nll * weights.reshape(-1)).sum() / weights.sum())

    def logits(self, idx):
        P, cfg = self.params, self.cfg
        B, T = idx.shape
        d, H = cfg["d_model"], cfg["n_head"]
        hd = d // H
        scale = self.dtype(1.0 / math.sqrt(hd))
        x = P["wte"][idx] + P["wpe"][:T]
        for l in range(cfg["n_layer"]):
            pre = f"h{l}."
            h, _ = layernorm_fwd(x, P[pre + "ln1_g"], P[pre + "ln1_b"])
            qkv = h @ P[pre + "w_qkv"] + P[pre + "b_qkv"]
            q, k, v = qkv.reshape(B, T, 3, H, hd).transpose(2, 0, 3, 1, 4)
            att = softmax(bmm(q, k.transpose(0, 1, 3, 2)) * scale + self._causal(T))
            y = bmm(att, v).transpose(0, 2, 1, 3).reshape(B, T, d)
            x = x + y @ P[pre + "w_o"] + P[pre + "b_o"]
            h2, _ = layernorm_fwd(x, P[pre + "ln2_g"], P[pre + "ln2_b"])
            g, _ = gelu_fwd(h2 @ P[pre + "w_fc"] + P[pre + "b_fc"])
            x = x + g @ P[pre + "w_pr"] + P[pre + "b_pr"]
        xf, _ = layernorm_fwd(x, P["lnf_g"], P["lnf_b"])
        return xf @ P["wte"].T

    # -------------------------------------------------------------- inference
    def step(self, token, pos, kv):
        """Process one token at position pos using the KV cache; returns logits (V,)."""
        P, cfg = self.params, self.cfg
        d, H = cfg["d_model"], cfg["n_head"]
        hd = d // H
        scale = 1.0 / math.sqrt(hd)
        x = P["wte"][token] + P["wpe"][pos]
        for l in range(cfg["n_layer"]):
            pre = f"h{l}."
            h, _ = layernorm_fwd(x, P[pre + "ln1_g"], P[pre + "ln1_b"])
            qkv = h @ P[pre + "w_qkv"] + P[pre + "b_qkv"]
            q, k, v = qkv.reshape(3, H, hd)
            K, Vc = kv[l]
            K[:, pos] = k
            Vc[:, pos] = v
            Kt, Vt = K[:, : pos + 1], Vc[:, : pos + 1]
            att = softmax(np.einsum("hd,htd->ht", q, Kt) * scale)
            y = np.einsum("ht,htd->hd", att, Vt).reshape(d)
            x = x + y @ P[pre + "w_o"] + P[pre + "b_o"]
            h2, _ = layernorm_fwd(x, P[pre + "ln2_g"], P[pre + "ln2_b"])
            g, _ = gelu_fwd(h2 @ P[pre + "w_fc"] + P[pre + "b_fc"])
            x = x + g @ P[pre + "w_pr"] + P[pre + "b_pr"]
        xf, _ = layernorm_fwd(x, P["lnf_g"], P["lnf_b"])
        return xf @ P["wte"].T

    def new_kv(self):
        cfg = self.cfg
        H, hd, T = cfg["n_head"], cfg["d_model"] // cfg["n_head"], cfg["block_size"]
        return [(np.zeros((H, T, hd), self.dtype), np.zeros((H, T, hd), self.dtype)) for _ in range(cfg["n_layer"])]

    def generate(self, prompt_ids, max_new_tokens=200, temperature=0.0, top_k=40, top_p=0.9, stop_ids=(), rng=None, repetition_penalty=1.0):
        """Yields new token ids one at a time (streaming)."""
        rng = rng or np.random.default_rng()
        T = self.cfg["block_size"]
        ids = list(prompt_ids)[-(T - 1):]
        kv = self.new_kv()
        logits = None
        for pos, tok in enumerate(ids):
            logits = self.step(tok, pos, kv)
        generated = []
        for pos in range(len(ids), T):
            if len(generated) >= max_new_tokens:
                break
            lg = logits.astype(np.float64)
            if repetition_penalty != 1.0 and generated:
                for t_ in set(generated):
                    lg[t_] = lg[t_] / repetition_penalty if lg[t_] > 0 else lg[t_] * repetition_penalty
            if temperature <= 0:
                nxt = int(np.argmax(lg))
            else:
                lg = lg / temperature
                if top_k:
                    kth = np.partition(lg, -top_k)[-top_k]
                    lg = np.where(lg < kth, -np.inf, lg)
                pr = np.exp(lg - lg.max())
                pr /= pr.sum()
                if top_p < 1.0:
                    order = np.argsort(-pr)
                    cum = np.cumsum(pr[order])
                    cut = order[cum - pr[order] > top_p]
                    pr[cut] = 0
                    pr /= pr.sum()
                nxt = int(rng.choice(len(pr), p=pr))
            if nxt in stop_ids:
                return
            generated.append(nxt)
            yield nxt
            logits = self.step(nxt, pos, kv)

    # ------------------------------------------------------------------ save
    def save(self, path, extra=None):
        meta = {"cfg": self.cfg, **(extra or {})}
        np.savez(path, __meta__=np.frombuffer(json.dumps(meta).encode(), dtype=np.uint8), **self.params)

    @classmethod
    def load(cls, path, dtype=np.float32):
        z = np.load(path)
        meta = json.loads(bytes(z["__meta__"]).decode())
        m = cls(**meta["cfg"], dtype=dtype)
        for k in m.params:
            m.params[k] = z[k].astype(dtype)
        m.meta = meta
        return m


class AdamW:
    def __init__(self, params, lr=6e-4, betas=(0.9, 0.95), eps=1e-8, weight_decay=0.1):
        self.lr, self.b1, self.b2, self.eps, self.wd = lr, betas[0], betas[1], eps, weight_decay
        self.m = {k: np.zeros_like(v) for k, v in params.items()}
        self.v = {k: np.zeros_like(v) for k, v in params.items()}
        self.t = 0

    def step(self, params, grads, lr=None):
        lr = self.lr if lr is None else lr
        self.t += 1
        bc1 = 1 - self.b1 ** self.t
        bc2 = 1 - self.b2 ** self.t
        for k, p in params.items():
            g = grads[k]
            m, v = self.m[k], self.v[k]
            m *= self.b1
            m += (1 - self.b1) * g
            v *= self.b2
            v += (1 - self.b2) * (g * g)
            if p.ndim == 2 and self.wd > 0:  # decay matrices/embeddings, not norms or biases
                p *= 1 - lr * self.wd
            p -= (lr / bc1) * m / (np.sqrt(v / bc2) + self.eps)

    def state(self):
        return {"t": self.t, **{f"m.{k}": v for k, v in self.m.items()}, **{f"v.{k}": v for k, v in self.v.items()}}

    def load_state(self, z):
        self.t = int(z["t"])
        for k in self.m:
            self.m[k] = z[f"m.{k}"].copy()
            self.v[k] = z[f"v.{k}"].copy()


def clip_grads(grads, max_norm):
    total = math.sqrt(sum(float((g.astype(np.float64) ** 2).sum()) for g in grads.values()))
    if total > max_norm:
        s = max_norm / (total + 1e-6)
        for g in grads.values():
            g *= s
    return total
