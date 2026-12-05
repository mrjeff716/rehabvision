"""Trains RehabVision LM's understanding model (topic classifier).

    python train_intent.py        # a few minutes; writes checkpoints/intent.npz

First a copy is trained with one question template per topic held out, to
measure accuracy on sentence shapes it never saw; then the final model is
trained on everything.
"""
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rvlm.intent import build  # noqa: E402
from rvlm.moderation import TextClassifier  # noqa: E402


def fit(texts, labels, verbose, epochs):
    order = list(range(len(texts)))
    random.Random(0).shuffle(order)
    texts = [texts[i] for i in order]
    labels = [labels[i] for i in order]
    names = sorted(set(labels))
    clf = TextClassifier(names, dim=64, hidden=192, seed=0)
    clf.train(texts, labels, epochs=epochs, verbose=verbose, dropout=0.35)
    return clf


def accuracy(clf, pairs):
    if not pairs:
        return 0.0
    p = clf.predict_proba([t for t, _ in pairs]).argmax(1)
    return sum(clf.labels[k] == y for k, (_, y) in zip(p, pairs)) / len(pairs)


def main(out_dir=os.path.join(HERE, "checkpoints"), verbose=True, epochs=8):
    texts, labels, _, test = build(seed=3, hold_out=True)
    if verbose:
        print(f"held-out check: {len(texts):,} training messages, {len(test):,} unseen-template questions")
    held = accuracy(fit(texts, labels, verbose, epochs), test)
    if verbose:
        print(f"accuracy on unseen question templates: {held:.3f}")

    texts, labels, canonical, _ = build(seed=3)
    n_val = len(texts) // 20
    pairs = list(zip(texts, labels))
    random.Random(1).shuffle(pairs)
    clf = fit([t for t, _ in pairs[n_val:]], [y for _, y in pairs[n_val:]], verbose, epochs)
    val = accuracy(clf, pairs[:n_val])
    if verbose:
        print(f"{len(clf.labels)} topics; validation accuracy {val:.3f}")
    clf.meta = {"val_accuracy": round(val, 4), "held_out_accuracy": round(held, 4), "canonical": canonical}
    os.makedirs(out_dir, exist_ok=True)
    clf.save(os.path.join(out_dir, "intent.npz"))
    return clf, val, held


if __name__ == "__main__":
    main()
