"""Byte-level BPE tokenizer for RehabVision LM, written from scratch.

Text is split into "words" (a letter run with its leading space, single digits,
punctuation runs, whitespace), each word is turned into UTF-8 bytes, and learned
merges join frequent byte pairs. Every byte is in the vocabulary, so any text
(Arabic, emoji, typos) can be encoded and decoded losslessly.
"""
import json
import re
from collections import Counter, defaultdict

SPECIAL_TOKENS = ["<|pad|>", "<|user|>", "<|assistant|>", "<|end|>", "<|doc|>"]
# Digits stay single tokens so prices like $17.50 are copied digit by digit.
WORD_RE = re.compile(r"'s|'t|'re|'ve|'m|'ll|'d| ?[A-Za-z]+| ?[0-9]| ?[^\sA-Za-z0-9]+|\s+(?!\S)|\s+")
SPECIAL_RE = re.compile("(" + "|".join(re.escape(t) for t in SPECIAL_TOKENS) + ")")


class Tokenizer:
    def __init__(self, merges=None):
        self.merges = [tuple(m) for m in (merges or [])]
        self._build()

    def _build(self):
        n_special = len(SPECIAL_TOKENS)
        self.special = {t: i for i, t in enumerate(SPECIAL_TOKENS)}
        # ids: specials, then the 256 bytes, then one id per merge
        self.vocab = {}  # id -> bytes (non-special)
        for b in range(256):
            self.vocab[n_special + b] = bytes([b])
        self.ranks = {}
        for r, (a, b) in enumerate(self.merges):
            new_id = n_special + 256 + r
            self.ranks[(a, b)] = new_id
            self.vocab[new_id] = self.vocab[a] + self.vocab[b]
        self.byte_offset = n_special
        self._cache = {}

    @property
    def vocab_size(self):
        return len(SPECIAL_TOKENS) + 256 + len(self.merges)

    @staticmethod
    def _pair_counts(words):
        counts = Counter()
        for w, c in words.items():
            for p in zip(w, w[1:]):
                counts[p] += c
        return counts

    @classmethod
    def train(cls, texts, vocab_size, verbose=False):
        """Learn merges until the vocabulary reaches vocab_size."""
        tok = cls()
        word_counts = Counter()
        for t in texts:
            for part in SPECIAL_RE.split(t):
                if part in tok.special or not part:
                    continue
                for w in WORD_RE.findall(part):
                    word_counts[w] += 1
        # each distinct word as a tuple of byte ids
        words = {}
        for w, c in word_counts.items():
            key = tuple(tok.byte_offset + b for b in w.encode("utf-8"))
            words[key] = words.get(key, 0) + c
        words = [[list(k), c] for k, c in words.items()]
        pair_counts = Counter()
        where = defaultdict(set)  # pair -> indices of words containing it
        for i, (w, c) in enumerate(words):
            for p in zip(w, w[1:]):
                pair_counts[p] += c
                where[p].add(i)
        merges = []
        next_id = tok.byte_offset + 256
        while next_id < vocab_size and pair_counts:
            best = max(pair_counts, key=lambda p: (pair_counts[p], -p[0], -p[1]))
            if pair_counts[best] < 2:
                break
            merges.append(best)
            a, b = best
            for i in list(where[best]):
                w, c = words[i]
                # remove old pair counts of this word
                for p in zip(w, w[1:]):
                    pair_counts[p] -= c
                    if pair_counts[p] <= 0:
                        del pair_counts[p]
                    where[p].discard(i)
                j, out = 0, []
                while j < len(w):
                    if j < len(w) - 1 and w[j] == a and w[j + 1] == b:
                        out.append(next_id)
                        j += 2
                    else:
                        out.append(w[j])
                        j += 1
                words[i][0] = out
                for p in zip(out, out[1:]):
                    pair_counts[p] += c
                    where[p].add(i)
            where.pop(best, None)
            next_id += 1
            if verbose and len(merges) % 500 == 0:
                print(f"  {len(merges)} merges")
        tok.merges = merges
        tok._build()
        return tok

    def _encode_word(self, w):
        hit = self._cache.get(w)
        if hit is not None:
            return hit
        ids = [self.byte_offset + b for b in w.encode("utf-8")]
        while len(ids) > 1:
            best, best_rank = None, None
            for k in range(len(ids) - 1):
                r = self.ranks.get((ids[k], ids[k + 1]))
                if r is not None and (best_rank is None or r < best_rank):
                    best, best_rank = k, r
            if best is None:
                break
            ids = ids[:best] + [best_rank] + ids[best + 2:]
        if len(self._cache) < 200000:
            self._cache[w] = ids
        return ids

    def encode(self, text, allow_special=True):
        out = []
        parts = SPECIAL_RE.split(text) if allow_special else [text]
        for part in parts:
            if not part:
                continue
            if allow_special and part in self.special:
                out.append(self.special[part])
                continue
            for w in WORD_RE.findall(part):
                out.extend(self._encode_word(w))
        return out

    def decode_bytes(self, ids, skip_special=True):
        names = {v: k.encode() for k, v in self.special.items()}
        return b"".join(self.vocab[i] if i in self.vocab else (b"" if skip_special else names.get(i, b"")) for i in ids)

    def decode(self, ids, skip_special=True):
        return self.decode_bytes(ids, skip_special).decode("utf-8", errors="replace")

    def save(self, path):
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"special": SPECIAL_TOKENS, "merges": self.merges}, f)

    @classmethod
    def load(cls, path):
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
        assert d["special"] == SPECIAL_TOKENS, "tokenizer special tokens changed"
        return cls(d["merges"])
