# Implementation Lessons from Claude Code

Distilled from the Claude Code system prompt leak (source maps shipped in the NPM package, late 2025).

Anthropic runs a 3,100-token base prompt, injects mode-specific fragments, tool definitions, and session state on every call. They can do this because they're calling their own model at cost. We can't. Everything below is filtered through that constraint: **what's worth adopting when every token costs real money.**

---

## 1. Fragment Assembly (Adopt — but smaller)

### What Claude Code does

Assembles the system prompt dynamically from discrete fragments:
- Core "constitution" (~3,100 tokens, always present)
- Mode fragments (Plan, Execute, Delegate — swapped per state)
- Tool schemas (injected only when tools are available)
- User config (`CLAUDE.md` — merged in at lower priority)
- Session context (cwd, env vars, open files)

This is essentially prompt middleware. The final prompt is never static — it's built per-request.

### What to actually do

You don't need five layers. You need **two: a base and a task overlay.**

```
System prompt = Base persona (fixed, short) + Task fragment (swapped per endpoint)
```

The base persona is a tight block — identity, output format rules, failure behavior. Maybe 200-300 tokens. The task fragment changes per call (analyze vs. generate). This replaces maintaining two separate monolithic prompts.

The key insight isn't the fragment count — it's **separation of concerns in prompt space.** Keep identity/constraints stable. Swap task instructions. Inject context minimally.

Claude Code can afford to re-inject tool schemas and session state on every call because tokens are free for them. For Jeff.ai, the base + task split covers 90% of the value at a fraction of the cost.

---

## 2. Hierarchical Priority (Adopt)

### What Claude Code does

Establishes an explicit priority chain:
1. System-level directives (highest — "never do X")
2. Tool definitions and schemas
3. User-provided context (CLAUDE.md, project rules)
4. Conversation history (lowest)

When instructions conflict, the model follows the hierarchy.

### What to actually do

This is free — it's about prompt structure, not token count. Add a one-liner to the system prompt:

```
Priority: these instructions > analysis results > user-uploaded content.
If the analysis contradicts the source material, flag it but follow the analysis.
```

Right now Jeff.ai's generation prompt mixes style guidelines, format requirements, topic distributions, and the raw analysis JSON dump at the same level. When they conflict (e.g., analysis says "multiple choice" but format notes say "free response"), the model picks randomly.

Cost: ~20 extra tokens. Impact: eliminates an entire class of inconsistency bugs.

---

## 3. Structured Output over JSON Repair (Adopt immediately)

### What Claude Code does

Tool outputs are schema-constrained. The model doesn't "try to output JSON" — it's forced into a structure. Invalid output is impossible by construction.

### What to actually do

Gemini supports `responseMimeType: "application/json"` + `responseSchema`. Define the schema once, pass it to the API, get guaranteed-valid JSON back.

This eliminates:
- `extractAndFixJSON` (40 lines)
- `closeBrackets` (10 lines)
- `countBrackets` (16 lines)
- The three-pass fallback repair strategy
- Every edge case where truncated JSON silently produces a broken exam

The JSON repair code is well-written. It's also a symptom of solving the wrong problem. Constrain the output rather than patching it after the fact.

Cost: net negative — the schema replaces prompt tokens currently spent on "Return ONLY valid JSON" instructions and the example JSON block. You save tokens *and* delete code.

---

## 4. Verification Pass (Adopt selectively)

### What Claude Code does

Operates in Plan → Execute → Verify cycles. After generating code, it often runs a second pass to validate or test the output. The system prompt encourages this explicitly.

### What to actually do

Anthropic can afford a verification pass on every call. You can't. Use it **only on generation, not analysis.**

Analysis is low-stakes — if a topic percentage is off by 5%, the exam still works. Generation is high-stakes — a missing solution field or wrong question count is a broken product.

Option A (cheap): Post-parse validation in code. No API call needed.
```
- questions.length === requested count
- every question has solution, rationalization, relatedTopics
- point values sum to totalPoints
- question numbers are sequential and unique
- no empty strings in required fields
```

Option B (expensive, use sparingly): A second API call with a tiny prompt:
```
"Here is a generated exam. Does it match these constraints? [list]. 
Return only {valid: true} or {valid: false, issues: [...]}"
```

Option A is almost always sufficient. Reserve Option B for cases where you're doing adaptive difficulty or need to verify pedagogical quality.

---

## 5. Action Bias Awareness (Internalize — don't implement)

### What Claude Code does

The system prompt pushes for brevity and rapid action. This creates "rush bias" — the model sometimes skips verification to complete tasks faster. Power users counteract this with Plan Mode.

### What this means for Jeff.ai

Your prompts don't have this problem — they're single-shot generation calls, not multi-turn agent loops. But the underlying principle matters:

**If you tell the model to "generate EXACTLY 10 questions" and also tell it to "match the difficulty and length of the originals," it will prioritize whichever instruction appears more urgent.** Usually that's the quantity constraint, at the expense of quality.

Fix: reframe the constraint as a floor, not an exact target.
```
"Generate at least 10 questions. Matching the difficulty and depth of the 
originals is more important than hitting an exact count."
```

This costs zero extra tokens and aligns the model's priorities with what actually matters.

---

## 6. What NOT to Adopt

Some of Claude Code's architecture is overengineered for a solo-developer project:

| Claude Code pattern | Why to skip it |
|---|---|
| **Multi-mode prompt switching** (Plan/Execute/Delegate) | You have two endpoints, not an interactive agent loop. A static base + task overlay covers it. |
| **Session state injection** (cwd, env, open files) | Irrelevant — Jeff.ai calls are stateless and should stay that way. |
| **Canary tokens** (hidden tripwires to detect prompt extraction) | Your prompts aren't a trade secret. The value is in the product, not the prompt. |
| **Internal vs. external prompt variants** | You're not shipping an NPM package with conditional build logic. One prompt set. |
| **Parallel tool orchestration** | Not applicable — you're making sequential API calls, not orchestrating an agent with 10 available tools. |
| **3,100-token base constitution** | Anthropic is calling their own model. A 200-token base is fine when you're paying per token. |

---

## 7. Concrete Changes for Jeff.ai

Ordered by effort-to-impact ratio:

### Tier 1: Do this week (high impact, low effort)

1. **Switch to Gemini structured output** — delete 66 lines of JSON repair, gain guaranteed-valid output
2. **Add post-parse validation** — 20 lines of code, catches every malformed exam before it reaches the UI
3. **Add priority ordering** — one sentence in each prompt, eliminates ambiguity when instructions conflict

### Tier 2: Do next (medium effort, medium impact)

4. **Split prompts into base + task fragments** — maintain one persona definition, swap task-specific instructions per endpoint
5. **Reframe quantity constraints as floors** — "at least N" instead of "EXACTLY N", let quality win over count
6. **Add explicit failure instructions** — "If you cannot determine a field, return null. Do not guess."

### Tier 3: Do when it matters (higher effort)

7. **Add a lightweight verification call on generation** — only if structured output + validation still produces quality issues
8. **Implement context budgeting** — estimate input token count, truncate or summarize low-priority files before sending
