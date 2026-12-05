"""A tiny, safe calculator RehabVision LM can call.

The model writes [[CALC:<expression>]] instead of guessing a number; the server
evaluates the expression here and writes the result in its place. This is a
hand-written recursive-descent parser (no eval), limited to numbers,
+ - * / % ^ and parentheses, so a message can't run code or hang the server.
"""
import math
import re

MAX_LEN = 120
MAX_ABS = 1e15
CALC_RE = re.compile(r"\[\[\s*CALC\s*:\s*([^\]]{1,%d})\]\]" % MAX_LEN)


class CalcError(ValueError):
    pass


class _Parser:
    def __init__(self, text):
        self.s = text.replace(" ", "")
        self.i = 0

    def peek(self):
        return self.s[self.i] if self.i < len(self.s) else ""

    def eat(self, c):
        if self.peek() == c:
            self.i += 1
            return True
        return False

    def parse(self):
        if not self.s or len(self.s) > MAX_LEN:
            raise CalcError("empty or too long")
        v = self.expr()
        if self.i != len(self.s):
            raise CalcError(f"unexpected '{self.peek()}'")
        return v

    def expr(self):  # term (('+'|'-') term)*
        v = self.term()
        while self.peek() in ("+", "-"):
            op = self.s[self.i]
            self.i += 1
            r = self.term()
            v = v + r if op == "+" else v - r
            self._check(v)
        return v

    def term(self):  # power (('*'|'/'|'%') power)*
        v = self.power()
        while self.peek() in ("*", "/", "%"):
            op = self.s[self.i]
            self.i += 1
            r = self.power()
            if op == "*":
                v = v * r
            else:
                if r == 0:
                    raise CalcError("division by zero")
                v = v / r if op == "/" else math.fmod(v, r)
            self._check(v)
        return v

    def power(self):  # unary ('^' power)?   (right-associative)
        v = self.unary()
        if self.eat("^"):
            e = self.power()
            if abs(e) > 100 or (v == 0 and e < 0):
                raise CalcError("exponent out of range")
            try:
                v = v ** e
            except OverflowError:
                raise CalcError("too large")
            if isinstance(v, complex):
                raise CalcError("not a real number")
            self._check(v)
        return v

    def unary(self):
        if self.eat("-"):
            return -self.unary()
        if self.eat("+"):
            return self.unary()
        return self.atom()

    def atom(self):
        if self.eat("("):
            v = self.expr()
            if not self.eat(")"):
                raise CalcError("missing )")
            return v
        m = re.match(r"\d+(\.\d+)?|\.\d+", self.s[self.i:])
        if not m:
            raise CalcError("expected a number")
        self.i += m.end()
        return float(m.group(0))

    @staticmethod
    def _check(v):
        if not math.isfinite(v) or abs(v) > MAX_ABS:
            raise CalcError("too large")


def evaluate(text):
    """Value of an arithmetic expression (float). Raises CalcError."""
    t = text.replace("×", "*").replace("÷", "/").replace("x", "*").replace(",", "")
    return _Parser(t).parse()


def fmt_number(v):
    if abs(v - round(v)) < 1e-9:
        return f"{int(round(v)):,}"
    s = f"{v:,.6f}".rstrip("0").rstrip(".")
    return s


def pretty_expr(expr):
    e = expr.replace(" ", "").replace("*", " × ").replace("/", " ÷ ").replace("+", " + ").replace("^", "^")
    e = re.sub(r"(?<=[\d)])-", " − ", e)  # binary minus only
    return e


def fill(text):
    """Replaces every [[CALC:expr]] in a model answer with 'expr = result'."""
    def rep(m):
        expr = m.group(1).strip()
        try:
            return f"{pretty_expr(expr)} = **{fmt_number(evaluate(expr))}**"
        except CalcError as e:
            return f"I couldn't calculate {expr!r} ({e})."
    return CALC_RE.sub(rep, text)


# ------------------------------------------------- reading maths from a message
_NUM = r"\d+(?:\.\d+)?"
_WORD_OPS = [
    (r"\bmultiplied by\b|\btimes\b|×|(?<=\d)\s*[x\*]\s*(?=\d)", "*"),
    (r"\bdivided by\b|\bover\b|÷", "/"),
    (r"\bplus\b|\badded to\b", "+"),
    (r"\bminus\b|\btake away\b|\bsubtract(?:ed)? from\b", "-"),
    (r"\bto the power of\b|\bto the power\b|\braised to\b|\*\*", "^"),
]
_EXPR_RE = re.compile(r"[\d(][\d\s.+\-*/^%()]*[\d)]")


def extract(message):
    """An arithmetic expression read straight from a question ("what is 37 times 12",
    "15% of 240", "4 sets of 15 reps"), or None. Only returns expressions the
    calculator can evaluate, with at least one operator."""
    t = " " + message.lower().replace(",", "") + " "
    if len(t) > 200:
        return None
    # "2-3 times a day", "10-15 reps": a range, not a subtraction
    t = re.sub(rf"({_NUM})\s*-\s*({_NUM})(?=\s*(?:times|x|days?|weeks?|months?|years?|reps?|sets?|minutes?|mins?|hours?|seconds?|secs?|degrees?|kg|cm|%|percent)\b)",
               r"\1 to \2", t)
    t = re.sub(rf"({_NUM})\s*(?:%|percent|per cent)\s*of\s*({_NUM})", r"(\1/100*\2)", t)
    t = re.sub(rf"({_NUM})\s*sets? of\s*({_NUM})", r"(\1*\2)", t)
    t = re.sub(rf"({_NUM})\s*squared", r"(\1^2)", t)
    t = re.sub(rf"({_NUM})\s*cubed", r"(\1^3)", t)
    t = re.sub(rf"(?:square root|sqrt) of\s*({_NUM})", r"(\1^0.5)", t)
    for pat, sym in _WORD_OPS:
        t = re.sub(pat, f" {sym} ", t)
    t = re.sub(r"(?<=\d) and (?=\d)", " + ", t) if re.search(r"\b(add|sum|total)\b", t) else t
    best = None
    for m in _EXPR_RE.finditer(t):
        e = re.sub(r"\s+", "", m.group(0))
        if not re.search(r"\d[+\-*/^]|\)[+\-*/^]|\(\d+/100\*|\(\d+\*\d+\)|\^", e):
            continue
        if e.count("(") != e.count(")"):
            continue
        if re.fullmatch(r"\d{1,4}-\d{1,2}-\d{1,2}|\d{1,2}/\d{1,2}(/\d{2,4})?", e):  # looks like a date
            continue
        try:
            evaluate(e)
        except CalcError:
            continue
        if best is None or len(e) > len(best):
            best = e
    while best and best.startswith("(") and best.endswith(")") and _balanced(best[1:-1]):
        best = best[1:-1]
    return best


def _balanced(e):
    depth = 0
    for ch in e:
        depth += (ch == "(") - (ch == ")")
        if depth < 0:
            return False
    return depth == 0
