"""Trains RehabVision LM from scratch.

    python train.py                 # full training run (resumes from checkpoints/last.npz if present)
    python train.py --smoke         # tiny model, a few steps: checks the pipeline end to end

Outputs (in checkpoints/): tokenizer.json, rehabvision-lm.npz (the model the
website loads), last.npz + last_opt.npz (for resuming), train_log.jsonl.
"""
import argparse
import json
import math
import os
import random
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rvlm.dataset import build_examples, format_example  # noqa: E402
from rvlm.model import AdamW, RehabVisionLM, clip_grads  # noqa: E402
from rvlm.tokenizer import Tokenizer  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))


def tokenize_examples(tok, examples, T):
    """Each example -> (ids, weights) where weight 1 marks tokens the model learns to write."""
    out = []
    for ex in examples:
        prompt, answer = format_example(ex)
        p_ids = tok.encode(prompt)
        if answer is None:  # a document: learn every token, in pieces of at most T+1
            for s in range(0, max(1, len(p_ids) - 1), T):
                piece = p_ids[s: s + T + 1]
                if len(piece) > 8:
                    out.append((piece, [1.0] * len(piece)))
            continue
        a_ids = tok.encode(answer)
        ids = p_ids + a_ids
        if len(ids) > T + 1:
            raise ValueError(f"example longer than the context ({len(ids)} > {T + 1}): {ex[0][:60]}")
        out.append((ids, [0.0] * len(p_ids) + [1.0] * len(a_ids)))
    return out


def pack(seqs, T, pad_id, rng):
    """Greedily packs examples into windows of T+1 tokens; returns (inputs, targets, weights)."""
    rng.shuffle(seqs)
    windows, cur_ids, cur_w = [], [], []
    for ids, w in seqs:
        if len(cur_ids) + len(ids) > T + 1:
            windows.append((cur_ids, cur_w))
            cur_ids, cur_w = [], []
        cur_ids = cur_ids + ids
        cur_w = cur_w + w
    if cur_ids:
        windows.append((cur_ids, cur_w))
    n = len(windows)
    X = np.full((n, T), pad_id, np.int32)
    Y = np.full((n, T), pad_id, np.int32)
    W = np.zeros((n, T), np.float32)
    for i, (ids, w) in enumerate(windows):
        L = len(ids) - 1
        X[i, :L] = ids[:-1]
        Y[i, :L] = ids[1:]
        W[i, :L] = w[1:]  # weight of predicting token j+1 = that token's weight
    return X, Y, W


def lr_at(step, total, peak, warmup, floor):
    if step < warmup:
        return peak * (step + 1) / warmup
    p = min(1.0, (step - warmup) / max(1, total - warmup))
    return floor + 0.5 * (peak - floor) * (1 + math.cos(math.pi * p))


def human(n):
    return f"{n / 1e6:.1f} million"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--d_model", type=int, default=512)
    ap.add_argument("--n_layer", type=int, default=6)
    ap.add_argument("--n_head", type=int, default=8)
    ap.add_argument("--block", type=int, default=256)
    ap.add_argument("--vocab", type=int, default=4096)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--steps", type=int, default=2400)
    ap.add_argument("--lr", type=float, default=8e-4)
    ap.add_argument("--warmup", type=int, default=100)
    ap.add_argument("--dropout", type=float, default=0.1)
    ap.add_argument("--seeds", type=int, default=3, help="how many differently-sampled copies of the dataset")
    ap.add_argument("--out", default=os.path.join(HERE, "checkpoints"))
    ap.add_argument("--smoke", action="store_true")
    args = ap.parse_args()
    if args.smoke:
        args.d_model, args.n_layer, args.n_head, args.batch, args.steps, args.seeds, args.warmup = 64, 2, 4, 4, 6, 1, 2
        args.out = os.path.join(HERE, "checkpoints_smoke")
    os.makedirs(args.out, exist_ok=True)

    # the model is created first so the training data can state its real size
    model = RehabVisionLM(args.vocab, args.d_model, args.n_layer, args.n_head, args.block, args.dropout, seed=1234)
    n_params = model.n_params()
    print(f"RehabVision LM: {n_params:,} parameters (d_model={args.d_model}, layers={args.n_layer}, heads={args.n_head}, context={args.block})", flush=True)

    examples = []
    for s in range(args.seeds):
        exs, intents = build_examples(human(n_params), seed=100 + s)
        examples += exs
    print(f"{len(intents)} intents, {len(examples):,} examples", flush=True)

    tok_path = os.path.join(args.out, "tokenizer.json")
    if os.path.exists(tok_path):
        tok = Tokenizer.load(tok_path)
    else:
        texts = [format_example(e)[0] + (format_example(e)[1] or "") for e in examples]
        t0 = time.time()
        tok = Tokenizer.train(texts, args.vocab)
        tok.save(tok_path)
        print(f"tokenizer trained in {time.time() - t0:.0f}s, vocab {tok.vocab_size}", flush=True)
    assert tok.vocab_size <= args.vocab

    rng = random.Random(7)
    seqs = tokenize_examples(tok, examples, args.block)
    rng.shuffle(seqs)
    n_val = max(16, len(seqs) // 50)
    val_seqs, train_seqs = seqs[:n_val], seqs[n_val:]
    n_tok = sum(len(s[0]) for s in train_seqs)
    n_learn = int(sum(sum(s[1]) for s in train_seqs))
    print(f"train: {len(train_seqs):,} sequences, {n_tok:,} tokens ({n_learn:,} learned); val: {len(val_seqs):,}", flush=True)
    Xv, Yv, Wv = pack(list(val_seqs), args.block, tok.special["<|pad|>"], random.Random(0))
    Xv, Yv, Wv = Xv[:48], Yv[:48], Wv[:48]

    opt = AdamW(model.params, lr=args.lr, weight_decay=0.1)
    start = 0
    last = os.path.join(args.out, "last.npz")
    if os.path.exists(last) and not args.smoke:
        model = RehabVisionLM.load(last)
        opt = AdamW(model.params, lr=args.lr, weight_decay=0.1)
        opt.load_state(np.load(os.path.join(args.out, "last_opt.npz")))
        start = model.meta["step"]
        print(f"resumed from step {start}", flush=True)

    meta = dict(n_params=n_params, intents=len(intents), examples=len(examples), train_tokens=n_tok, vocab=tok.vocab_size)
    log_path = os.path.join(args.out, "train_log.jsonl")
    np_rng = np.random.default_rng(start)
    epoch, X, Y, W, cursor = 0, None, None, None, 0
    best_val = float("inf")
    best_path = os.path.join(args.out, "rehabvision-lm.npz")
    if start and os.path.exists(best_path):  # on resume, only replace the saved model with a better one
        best_val = RehabVisionLM.load(best_path).meta.get("val_loss", float("inf"))
    t_start = time.time()
    for step in range(start, args.steps):
        if X is None or cursor + args.batch > len(X):
            X, Y, W = pack(list(train_seqs), args.block, tok.special["<|pad|>"], random.Random(1000 * epoch + step))
            cursor, epoch = 0, epoch + 1
        xb, yb, wb = X[cursor: cursor + args.batch], Y[cursor: cursor + args.batch], W[cursor: cursor + args.batch]
        cursor += args.batch
        lr = lr_at(step, args.steps, args.lr, args.warmup, args.lr / 10)
        t0 = time.time()
        loss, grads = model.forward_backward(xb, yb, wb, rng=np_rng)
        gnorm = clip_grads(grads, 1.0)
        opt.step(model.params, grads, lr=lr)
        dt = time.time() - t0
        rec = dict(step=step + 1, loss=round(loss, 4), lr=lr, gnorm=round(gnorm, 3), sec=round(dt, 2))
        done = step + 1
        if done % 50 == 0 or done == args.steps or args.smoke:
            val = sum(model.loss(Xv[i: i + 8], Yv[i: i + 8], Wv[i: i + 8]) for i in range(0, len(Xv), 8)) / math.ceil(len(Xv) / 8)
            rec["val_loss"] = round(val, 4)
            model.save(last, extra=dict(step=done, **meta))
            np.savez(os.path.join(args.out, "last_opt.npz"), **opt.state())
            if val < best_val:
                best_val = val
                model.save(os.path.join(args.out, "rehabvision-lm.npz"), extra=dict(step=done, val_loss=val, **meta))
            rec["eta_min"] = round((time.time() - t_start) / (done - start) * (args.steps - done) / 60, 1)
        with open(log_path, "a") as f:
            f.write(json.dumps(rec) + "\n")
        if done % 10 == 0 or "val_loss" in rec:
            print(json.dumps(rec), flush=True)
    print("done", flush=True)


if __name__ == "__main__":
    main()
