"""RehabVision LM's understanding model: which topic is a message about?

The language model writes the answers, but on its own it is easily thrown by
wordings it never saw. This classifier (the same from-scratch fastText-style
model as the safety classifier: hashed words, word pairs and character n-grams,
so it copes with typos and new phrasings) reads the message and picks one of
the topics the language model was trained on. When it is confident, the
server replies with that topic's verified answer (the same text the language
model learns from), so the answer is right even when the user phrased it very
differently; when it isn't, the server asks the user what they meant.

Special labels:
    __math__   an arithmetic question (handled by the calculator)
"""
import random
import re

from .dataset import all_intents, expand, noisy, sample_expansions
from .general import arithmetic_examples, general_intents

MATH = "__math__"


def topic_intents(params_text="21 million"):
    intents, _ = all_intents(params_text)
    return intents + general_intents()


def canonical_question(intent):
    """The plain first wording of a topic: the language model has seen it many times."""
    q = expand(intent.questions[0])[0].strip()
    return q[0].upper() + q[1:] if not q.startswith(("iP", "x")) else q


def build(seed=0, per_intent=140, params_text="21 million", hold_out=False, augment=0.5):
    """(texts, labels, canonical, test) for training the topic classifier.

    hold_out=True keeps the last question template of every topic that has
    several out of training and returns wordings made from it as `test`:
    whole sentence shapes the classifier never saw, to measure how well it
    understands new phrasings."""
    rng = random.Random(seed)
    texts, labels, canonical, test = [], [], {}, []
    # augment: share of training questions re-worded by vary() (synonyms, casual openers, keywords only)
    for it in topic_intents(params_text):
        canonical[it.name] = canonical_question(it)
        pats = it.questions
        if hold_out and len(pats) >= 2:
            unseen = expand(pats[-1])
            pats = pats[:-1]
            seen = {q.lower() for p in pats for q in expand(p)}
            unseen = [q for q in unseen if q.lower() not in seen]
            test += [(normalize_numbers(q), it.name) for q in rng.sample(unseen, min(3, len(unseen)))]
        n_unique = sum(len(expand(p)) for p in pats)
        clean = sample_expansions(pats, rng, n_unique)
        k = max(per_intent, min(3 * len(clean), 400)) if it.weight >= 1 else per_intent
        for i in range(k):
            q = clean[i % len(clean)]
            if rng.random() < augment:
                q = vary(q, rng)
            texts.append(normalize_numbers(noisy(q[0].upper() + q[1:], rng) if rng.random() < 0.85 else q))
            labels.append(it.name)
    for q, _ in arithmetic_examples(rng, 1500):
        texts.append(noisy(q, rng))
        labels.append(MATH)
    # a random re-wording can reproduce a held-out question word for word: keep the test set truly unseen
    trained = {t.lower() for t in texts}
    test = [(q, name) for q, name in test if q.lower() not in trained]
    return texts, labels, canonical, test


_NUMBER_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
                 "eleven": 11, "twelve": 12, "fourteen": 14, "fifteen": 15, "twenty": 20, "thirty": 30, "a": 1, "an": 1, "single": 1}
_UNIT_DAYS = {"day": 1, "days": 1, "week": 7, "weeks": 7, "fortnight": 14, "month": 30, "months": 30}
_SPAN_RE = re.compile(r"\b(\d+|" + "|".join(_NUMBER_WORDS) + r")[\s-]+(day|days|week|weeks|fortnight|month|months)\b", re.I)


def normalize_numbers(text):
    """'one week' -> '7 days', 'a month' -> '30 days', 'two weeks' -> '14 days', so spans are compared by their length."""
    def sub(m):
        n = m.group(1).lower()
        n = int(n) if n.isdigit() else _NUMBER_WORDS[n]
        days = n * _UNIT_DAYS[m.group(2).lower()]
        return f"{days} day" if days == 1 else f"{days} days"
    return _SPAN_RE.sub(sub, text)


# ---------------------------------------------------- wording variety
# Interchangeable everyday wordings. A training question containing one phrase of a
# group sometimes gets it swapped for another, so the model learns that they mean the
# same thing instead of memorising one template's words.
SYNONYMS = [
    ["physiotherapist", "physio", "physical therapist", "therapist", "PT"],
    ["price", "cost", "fee", "charge"],
    ["how much is", "how much does", "what's the price of", "what does it cost for"],
    ["pay", "make a payment", "send the payment"],
    ["exercises", "workouts", "rehab exercises", "exercise routine"],
    ["exercise", "workout", "movement"],
    ["session", "workout session"],
    ["camera", "webcam", "cam", "phone camera"],
    ["the app", "the website", "the site", "RehabVision", "the platform"],
    ["app", "website", "site", "platform"],
    ["documents", "papers", "files", "docs"],
    ["delete", "remove", "get rid of", "erase"],
    ["see", "view", "look at", "check"],
    ["find", "look for", "search for", "locate"],
    ["how do I", "how can I", "how to", "what's the way to", "where do I"],
    ["can I", "am I able to", "is it possible to", "could I"],
    ["what is", "what's", "whats", "what does it mean"],
    ["patients", "clients"],
    ["patient", "client"],
    ["free", "free of charge", "at no cost", "without paying"],
    ["start", "begin", "get started with"],
    ["stop", "quit", "end"],
    ["problem", "issue", "trouble"],
    ["doesn't work", "isn't working", "is broken", "won't work"],
    ["subscription", "plan", "membership"],
    ["internet", "wifi", "connection", "network"],
    ["page", "screen"],
    ["video", "footage", "recording", "camera feed"],
    ["upload", "send", "submit"],
    ["want to", "would like to", "need to", "wanna"],
    ["I", "i"],
]
_SYN_INDEX = []
for _group in SYNONYMS:
    for _p in _group:
        _SYN_INDEX.append((re.compile(r"(?<![\w'])" + re.escape(_p) + r"(?![\w'])", re.I), _group))
_SYN_INDEX.sort(key=lambda x: -len(x[0].pattern))  # longest phrases first

OPENERS = ["can you tell me ", "I'd like to know ", "I want to know ", "quick question, ", "do you know ", "help, ", "so ", "ok so ",
           "hi, I have a question: ", "I was wondering ", "tell me ", "pls ", "um ", "hey, "]
CLOSERS = [" please help", " any idea?", " thx", " please", " asap", " I'm confused", " thanks in advance", "??", " lol"]
STOPWORDS = set("a an the is are am do does did i I my me you your it its to of in on for at with and or can could would will "
                "how what what's whats where when why which please there this that be have has".split())


def vary(q, rng):
    """A differently-worded version of a training question (same meaning)."""
    r = rng.random()
    if r < 0.55:  # swap 1-2 phrases for synonyms
        for _ in range(rng.choice([1, 1, 2])):
            hits = [(m, g) for pat, g in _SYN_INDEX for m in [pat.search(q)] if m]
            if not hits:
                break
            m, group = rng.choice(hits)
            q = q[:m.start()] + rng.choice([w for w in group if w.lower() != m.group(0).lower()] or group) + q[m.end():]
    elif r < 0.85:  # casual opener / closer
        if rng.random() < 0.6:
            q = rng.choice(OPENERS) + (q[0].lower() + q[1:] if q[:2] != "I " else q)
        else:
            q = q.rstrip("?") + rng.choice(CLOSERS)
    else:  # keywords only, like a search box
        words = [w for w in re.findall(r"[\w'$%.-]+", q) if w.lower() not in STOPWORDS]
        if len(words) >= 2:
            q = " ".join(words)
    return q
