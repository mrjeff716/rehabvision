"""Checks the hand-written backpropagation against numerical gradients, the
KV-cache sampler against the full forward pass, and the tokenizer round trip.

Run: python -m unittest discover -s tests   (from the rehabvision-lm folder)
"""
import os
import sys
import unittest

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import rvlm.model as M  # noqa: E402
from rvlm.model import RehabVisionLM, AdamW  # noqa: E402
from rvlm.tokenizer import Tokenizer  # noqa: E402


class GradientCheck(unittest.TestCase):
    def test_backprop_matches_numerical_gradient(self):
        m = RehabVisionLM(vocab_size=23, d_model=16, n_layer=2, n_head=4, block_size=8, dropout=0.0, seed=1, dtype=np.float64)
        rng = np.random.default_rng(0)
        # make norms/biases non-trivial so their gradients are exercised too
        for k, v in m.params.items():
            v += rng.standard_normal(v.shape) * 0.1
        idx = rng.integers(0, 23, (3, 7))
        tgt = rng.integers(0, 23, (3, 7))
        w = (rng.random((3, 7)) > 0.3).astype(np.float64)
        loss, G = m.forward_backward(idx, tgt, w)
        self.assertAlmostEqual(loss, m.loss(idx, tgt, w), places=10)
        eps = 1e-5
        worst = 0.0
        for name, p in m.params.items():
            flat = p.reshape(-1)
            for j in rng.choice(flat.size, size=min(6, flat.size), replace=False):
                old = flat[j]
                flat[j] = old + eps
                lp = m.loss(idx, tgt, w)
                flat[j] = old - eps
                lm = m.loss(idx, tgt, w)
                flat[j] = old
                num = (lp - lm) / (2 * eps)
                ana = G[name].reshape(-1)[j]
                rel = abs(num - ana) / max(1e-8, abs(num) + abs(ana))
                worst = max(worst, rel if abs(num) + abs(ana) > 1e-9 else 0)
                self.assertLess(rel if abs(num) + abs(ana) > 1e-9 else 0, 1e-4, f"{name}[{j}] num={num} ana={ana}")
        print(f"\n  gradient check: worst relative error {worst:.2e}")

    def test_dropout_gradients(self):
        # with a fixed dropout mask the loss is still differentiable; check one weight
        m = RehabVisionLM(vocab_size=11, d_model=8, n_layer=1, n_head=2, block_size=6, dropout=0.3, seed=2, dtype=np.float64)
        idx = np.array([[1, 2, 3, 4, 5]])
        tgt = np.array([[2, 3, 4, 5, 6]])
        w = np.ones((1, 5))
        loss, G = m.forward_backward(idx, tgt, w, rng=np.random.default_rng(5))
        p = m.params["h0.w_fc"].reshape(-1)
        eps = 1e-6
        for j in [0, 7, 30]:
            old = p[j]
            p[j] = old + eps
            lp, _ = m.forward_backward(idx, tgt, w, rng=np.random.default_rng(5))
            p[j] = old - eps
            lm, _ = m.forward_backward(idx, tgt, w, rng=np.random.default_rng(5))
            p[j] = old
            num = (lp - lm) / (2 * eps)
            self.assertAlmostEqual(num, G["h0.w_fc"].reshape(-1)[j], places=6)

    def test_kv_cache_matches_full_forward(self):
        m = RehabVisionLM(vocab_size=30, d_model=24, n_layer=2, n_head=3, block_size=10, seed=3, dtype=np.float64)
        ids = [3, 7, 1, 29, 4, 4, 0]
        full = m.logits(np.array([ids]))[0]
        kv = m.new_kv()
        for pos, t in enumerate(ids):
            step = m.step(t, pos, kv)
            np.testing.assert_allclose(step, full[pos], rtol=1e-9, atol=1e-9)

    def test_training_reduces_loss(self):
        m = RehabVisionLM(vocab_size=12, d_model=32, n_layer=2, n_head=4, block_size=16, dropout=0.0, seed=4)
        opt = AdamW(m.params, lr=3e-3, weight_decay=0.0)
        seq = np.array([[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2, 3, 4, 5]])
        idx, tgt, w = seq[:, :-1], seq[:, 1:], np.ones((1, 15), np.float32)
        first = None
        for _ in range(150):
            loss, G = m.forward_backward(idx, tgt, w)
            first = first or loss
            opt.step(m.params, G)
        self.assertLess(loss, 0.1 * first)
        out = list(m.generate([1, 2, 3], max_new_tokens=5))
        self.assertEqual(out, [4, 5, 6, 7, 8])


class TokenizerTest(unittest.TestCase):
    def test_round_trip(self):
        texts = ["Hello physio! The Growth plan costs $35/month.", "Supine heel slide: slide the heel.", "مرحبا ça va 🙂"] * 20
        tok = Tokenizer.train(texts, vocab_size=400)
        for t in texts[:3] + ["<|user|>new words never seen<|assistant|>ok<|end|>", "  spaces\n\nnewlines\t"]:
            self.assertEqual(tok.decode(tok.encode(t), skip_special=False), t)
        ids = tok.encode("<|user|>hi<|end|>")
        self.assertEqual(ids[0], tok.special["<|user|>"])
        self.assertEqual(ids[-1], tok.special["<|end|>"])
        self.assertLess(len(tok.encode("Growth plan")), len("Growth plan"))


if __name__ == "__main__":
    unittest.main()
