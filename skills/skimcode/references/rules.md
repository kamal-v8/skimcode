# SkimCode Grammar & Extraction Reference

## 1. Prose-to-Clause Grammar

1. **Code-block preservation:** Detect fenced code blocks (` ```...``` ` or `~~~...~~~`) before splitting paragraphs. Never sentence-split inside fenced code blocks.
2. **Safe sentence splitting:** Split at `.`, `!`, `?`, `…` (including trailing closing quotes/brackets) followed by whitespace and a sentence starter (`[A-Z0-9"“‘(\[]`), except after:
   - Known abbreviations (`e.g.`, `i.e.`, `etc.`, `vs.`, `Dr.`, `Mr.`, `Mrs.`, `Ms.`, `Prof.`, `U.S.`, `U.K.`, month abbreviations) or single-letter initials (`J.`).
   - Decimal numbers (`3.14`, `$1,250.50`), semantic versions (`v2.4.1`, `140.0`), or URLs (`https://...`).
3. **Parenthetical comments:** Balanced top-level `(...)` spans with 14+ inner characters become standalone indented comment lines (`indent = min(lastDepth + 1, 3)`). Short parentheticals stay inline.
4. **Clause breaking & indentation:**
   - **Subordinating conjunctions** (`because`, `since`, `although`, `though`, `while`, `whereas`, `unless`, `until`, `if`, `when`, `whenever`, `which`, `who`, `whom`, `whose`, `where`, `before`, `after`, `once`, `whether`, `provided`): step in deeper (up to depth `2`).
   - **Coordinating conjunctions & transitions** (`and`, `but`, `or`, `so`, `yet`, `nor`, `however`, `therefore`, `thus`, `hence`, `also`, `instead`, `otherwise`, `meanwhile`, `then`, `still`, `besides`, `moreover`, `furthermore`, `anyway`, `despite`, `except`): break onto depth `1` when enough preceding context exists (`>= 24` chars for coordinators, `>= 14` chars otherwise) and `>= 14` chars remain.
   - **Mid-sentence punctuation** (`,`, `;`, `:`, `—`, `–`): break onto `max(depth, 1)` when segment is `>= 18` chars and `>= 12` chars remain.
   - **Fragment merging:** Merge trailing segments shorter than 10 chars back into the previous segment.
5. **Line wrapping:** Break before soft prepositions/particles (`that`, `to`, `of`, `in`, `on`, `for`, `with`, `about`, `from`, `into`, `by`, `as`, `than`, `like`) when near the target width.

## 2. Signal Buckets (`--json`)

- **Negations:** `not`, `no`, `never`, `nor`, `none`, `nothing`, `nobody`, `nowhere`, `neither`, `cannot`, `can't`, `won't`, `don't`, `doesn't`, `didn't`, `isn't`, `aren't`, `wasn't`, `weren't`, `shouldn't`, `wouldn't`, `couldn't`, `haven't`, `hasn't`, `hadn't`, `without`, `hardly`, `barely`, `rarely`, `seldom`, `no longer`.
- **Exceptions & Conditionals:** `unless`, `except`, `provided`, `provided that`, `however`, `although`, `though`, `whereas`, `despite`, `until`, `whether`, `if`.
- **Obligations:** `must`, `shall`, `required`, `prohibited`, `forbidden`, `mandatory`, `may`.
- **Figures:** numbers, currencies, percentages, dates/counts, and semantic versions (`v2.4.1`).

## 3. Credits & Prior Art

- **[codeshape.vercel.app](https://codeshape.vercel.app/)** — Original *"read prose like code"* web application concept.
- **`sssemil`** — Author of [`CodeShape-In-Place.user.js`](https://gist.github.com/sssemil/b2951c41c2c3244d5ac8bf4431667cfc) for in-place DOM transformation and prefix fixation anchors.
- **Word-prefix fixation anchors** — Inspired by half-bold reading fixation techniques.
