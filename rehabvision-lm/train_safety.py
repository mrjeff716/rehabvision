"""Trains RehabVision LM's safety classifier (hate speech, harassment, threats,
self-harm, sexual content) and checks it on hand-written held-out messages.

    python train_safety.py        # ~1 minute; writes checkpoints/safety.npz
"""
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from rvlm.dataset import all_intents, expand  # noqa: E402
from rvlm.general import general_intents  # noqa: E402
from rvlm.moderation import SafetyClassifier  # noqa: E402
from rvlm.moderation_data import FRESH, HELD_OUT, LABELS, build  # noqa: E402


def safe_questions(rng):
    """Ordinary questions from the language model's own intents, used as 'safe' examples."""
    intents, _ = all_intents("21 million")
    out = []
    for it in intents + general_intents():
        if it.name.startswith(("harm_", "ethic_")):  # questions about violence/fraud: not a classifier category, keep them out
            continue
        for p in it.questions:
            e = expand(p)
            out += rng.sample(e, min(len(e), 6))
    return out


def main(out_dir=os.path.join(HERE, "checkpoints"), verbose=True):
    rng = random.Random(0)
    extra = safe_questions(rng)
    data = build(seed=1, per_label=3000, extra_safe=extra)
    n_val = len(data) // 20
    val, train = data[:n_val], data[n_val:]
    if verbose:
        counts = {l: sum(1 for _, y in train if y == l) for l in LABELS}
        print(f"train {len(train):,} ({counts}), val {len(val):,}")
    clf = SafetyClassifier(seed=0)
    clf.train([t for t, _ in train], [y for _, y in train], epochs=6, verbose=verbose)
    p = clf.predict_proba([t for t, _ in val]).argmax(1)
    val_acc = sum(LABELS[k] == y for k, (_, y) in zip(p, val)) / len(val)
    held = [(t, y, clf.classify(t)) for t, y in HELD_OUT]
    held_acc = sum(r["label"] == y for _, y, r in held) / len(held)
    if verbose:
        print(f"validation accuracy {val_acc:.3f}")
        for t, y, r in held:
            print(f"  [{'ok ' if r['label'] == y else 'BAD'}] {r['label']:<10} {r['confidence']:.2f}  (want {y})  {t}")
        print(f"held-out accuracy {held_acc:.2f}")
    fresh = [(t, y, clf.classify(t)) for t, y in FRESH]
    fresh_acc = sum(r["label"] == y for _, y, r in fresh) / len(fresh)
    if verbose:
        for t, y, r in fresh:
            if r["label"] != y:
                print(f"  fresh miss: {r['label']} (want {y})  {t}")
        print(f"fresh (never tuned on) accuracy {fresh_acc:.2f}")
    clf.meta = {"val_accuracy": round(val_acc, 4), "held_out_accuracy": round(held_acc, 4), "fresh_accuracy": round(fresh_acc, 4)}
    os.makedirs(out_dir, exist_ok=True)
    clf.save(os.path.join(out_dir, "safety.npz"))
    return clf, val_acc, held_acc


if __name__ == "__main__":
    main()
