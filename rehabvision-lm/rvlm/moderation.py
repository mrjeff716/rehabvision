"""RehabVision LM's safety classifier, written from scratch in NumPy.

A fastText-style model: a message becomes hashed features (words, word pairs
and character 3-5 grams, after undoing common leetspeak), their embeddings are
averaged, passed through a small hidden layer, and a softmax picks one of
LABELS. Character n-grams make it robust to typos and spelling tricks.

    clf = SafetyClassifier.load(path)
    clf.classify("text") -> {"label": "hate", "confidence": 0.97, "scores": {...}}
"""
import json
import re
import unicodedata
import zlib

import numpy as np

from .moderation_data import LABELS

N_BUCKETS = 1 << 17
LEET = str.maketrans({"0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i"})


def normalize(text):
    t = unicodedata.normalize("NFKC", str(text)).lower()
    t = re.sub(r"(?<=[a-z])[0134578@$!](?=[a-z])", lambda m: m.group(0).translate(LEET), t)  # l3et inside words
    t = re.sub(r"(.)\1{2,}", r"\1\1", t)  # soooo -> soo
    return re.sub(r"\s+", " ", t).strip()


def features(text):
    t = normalize(text)
    words = re.findall(r"[a-z0-9']+|[^\sa-z0-9]", t)
    feats = ["w:" + w for w in words]
    feats += ["b:" + a + "_" + b for a, b in zip(words, words[1:])]
    for w in words:
        if len(w) < 3:
            continue
        p = f"<{w}>"
        for n in (3, 4, 5):
            feats += ["c:" + p[i: i + n] for i in range(len(p) - n + 1)]
    if not feats:
        feats = ["<empty>"]
    return [zlib.crc32(f.encode()) % N_BUCKETS for f in feats]


class TextClassifier:
    """fastText-style classifier over any list of labels (see the module docstring)."""

    def __init__(self, labels, dim=48, hidden=64, seed=0):
        self.labels = list(labels)
        self._index = {l: i for i, l in enumerate(self.labels)}
        rng = np.random.default_rng(seed)
        self.E = (rng.standard_normal((N_BUCKETS, dim)) * 0.05).astype(np.float32)
        self.W1 = (rng.standard_normal((dim, hidden)) * (1 / np.sqrt(dim))).astype(np.float32)
        self.b1 = np.zeros(hidden, np.float32)
        self.W2 = (rng.standard_normal((hidden, len(self.labels))) * (1 / np.sqrt(hidden))).astype(np.float32)
        self.b2 = np.zeros(len(self.labels), np.float32)
        self.meta = {}

    def _forward(self, feat_lists, flat=None, lens=None):
        if flat is None:
            lens = np.array([len(f) for f in feat_lists])
            flat = np.concatenate([np.asarray(f) for f in feat_lists])
        starts = np.concatenate([[0], np.cumsum(lens)[:-1]])
        x = np.add.reduceat(self.E[flat], starts, axis=0) / lens[:, None]
        a = x @ self.W1 + self.b1
        h = np.maximum(a, 0)
        logits = h @ self.W2 + self.b2
        return flat, lens, x, a, h, logits

    @staticmethod
    def _softmax(z):
        z = z - z.max(-1, keepdims=True)
        e = np.exp(z)
        return e / e.sum(-1, keepdims=True)

    def train(self, texts, labels, epochs=6, batch=64, lr=0.2, seed=0, verbose=True, dropout=0.3):
        """Adagrad on all parameters (sparse rows for the embedding table)."""
        rng = np.random.default_rng(seed)
        feats = [np.asarray(features(t), np.int64) for t in texts]
        y = np.array([self._index[l] for l in labels])
        params = [self.W1, self.b1, self.W2, self.b2]
        acc = [np.full_like(p, 1e-8) for p in params]
        accE = np.full(self.E.shape[0], 1e-8, np.float32)  # one accumulator per embedding row
        for ep in range(epochs):
            order = rng.permutation(len(feats))
            tot = 0.0
            for s in range(0, len(order), batch):
                idx = order[s: s + batch]
                # feature dropout: each example loses ~30% of its features, so no single phrase decides
                full = np.concatenate([feats[i] for i in idx])
                n_full = np.array([len(feats[i]) for i in idx])
                keep = rng.random(len(full)) > dropout
                starts = np.concatenate([[0], np.cumsum(n_full)[:-1]])
                keep[starts[np.add.reduceat(keep.astype(np.int64), starts) == 0]] = True  # every example keeps at least one feature
                flat, lens = full[keep], np.add.reduceat(keep.astype(np.int64), starts)
                flat, lens, x, a, h, logits = self._forward(None, flat, lens)
                p = self._softmax(logits)
                yb = y[idx]
                tot += -np.log(p[np.arange(len(idx)), yb] + 1e-12).sum()
                d = p
                d[np.arange(len(idx)), yb] -= 1
                d /= len(idx)
                gW2 = h.T @ d
                gb2 = d.sum(0)
                dh = d @ self.W2.T
                da = dh * (a > 0)
                gW1 = x.T @ da
                gb1 = da.sum(0)
                dx = da @ self.W1.T
                grads = [gW1, gb1, gW2, gb2]
                for prm, g, ac in zip(params, grads, acc):
                    ac += g * g
                    prm -= lr * g / np.sqrt(ac)
                # embedding rows: each feature gets dx / n_features of its example
                rows_g = np.repeat(dx / lens[:, None], lens, axis=0)
                uniq, inv = np.unique(flat, return_inverse=True)
                gE = np.zeros((len(uniq), self.E.shape[1]), np.float32)
                np.add.at(gE, inv, rows_g)
                accE[uniq] += (gE * gE).mean(1)
                self.E[uniq] -= lr * gE / np.sqrt(accE[uniq])[:, None]
            if verbose:
                print(f"  epoch {ep + 1}: loss {tot / len(feats):.4f}", flush=True)

    def predict_proba(self, texts):
        return self._softmax(self._forward([features(t) for t in texts])[-1])

    def top(self, text, k=3):
        """The k most likely labels as [(label, probability), ...]."""
        p = self.predict_proba([text])[0]
        order = np.argsort(-p)[:k]
        return [(self.labels[i], float(p[i])) for i in order]

    def classify(self, text):
        p = self.predict_proba([text])[0]
        k = int(p.argmax())
        return {"label": self.labels[k], "confidence": round(float(p[k]), 4), "scores": {l: round(float(v), 4) for l, v in zip(self.labels, p)}}

    def save(self, path):
        np.savez_compressed(path, E=self.E.astype(np.float16), W1=self.W1, b1=self.b1, W2=self.W2, b2=self.b2,
                            meta=np.frombuffer(json.dumps({**self.meta, "labels": self.labels}).encode(), np.uint8))

    @classmethod
    def load(cls, path):
        z = np.load(path)
        meta = json.loads(bytes(z["meta"]).decode())
        c = cls.__new__(cls)
        c.labels = meta["labels"]
        c._index = {l: i for i, l in enumerate(c.labels)}
        c.E = z["E"].astype(np.float32)
        c.W1, c.b1, c.W2, c.b2 = z["W1"], z["b1"], z["W2"], z["b2"]
        c.meta = meta
        return c


class SafetyClassifier(TextClassifier):
    """The safety classifier: LABELS = safe, hate, harassment, threat, self_harm, sexual."""

    def __init__(self, dim=48, hidden=64, seed=0):
        super().__init__(LABELS, dim, hidden, seed)

    @classmethod
    def load(cls, path):
        c = super().load(path)
        assert c.labels == LABELS, "safety classifier labels changed; retrain it"
        return c
