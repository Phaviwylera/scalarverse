# Mode Arbiter Unit (MAU) and the Cascading Falsification Strategy

**Status.** Normative. Schema `scalarverse.arbiter/1`. Implementation
`src/arbiter.js`; exercised by `node src/atf-cli.js --arbiter`. Depends on
[`MSE.md`](MSE.md), [`ATF.md`](ATF.md), [`IROI.md`](IROI.md).

The system carries two mandates that can disagree:

- **POWER-LAW** — the resolution curve is predictive, so a minimal injection
  mass $m^{*}$ can be interpolated and prescribed.
- **IROI** — the curve is not predictive, so the only sound move is to buy
  information where it is cheapest.

The arbiter decides which mandate is dominant, and falsifies the choice when it
produces nothing actionable.

---

## 1. Two findings that shaped the design

### 1.1 The gate flips — so the arbiter must damp, not react

The brief asks for switching driven by "real-time meta-parameters rather than
static thresholds". The gate itself *is* static ($R^2 \ge 0.9$, $\beta > 0$,
monotonicity, $n \ge 3$), and measurement shows it flips hard between
independent cycles.

**Measured experiment** (n = 6000, 12 independent samples, ladder ×1/×2/×4):

| trial | R² | β | monotone | gate |
|---|---|---|---|---|
| 0 | 0.876 | +0.881 | 1.00 | IROI |
| 1 | 0.607 | +1.067 | 0.50 | IROI |
| 2 | 0.928 | +0.974 | 1.00 | **POWER-LAW** |
| 3 | 0.068 | −0.080 | 0.50 | IROI |
| 5 | 0.274 | −1.346 | 0.50 | IROI |
| 7 | 0.998 | +0.437 | 1.00 | **POWER-LAW** |
| 9 | 1.000 | +1.238 | 1.00 | **POWER-LAW** |
| 10 | 0.975 | +1.194 | 1.00 | **POWER-LAW** |
| 11 | 0.677 | −1.158 | 0.50 | IROI |

**4 of 12 cycles (33%) pass**, with β spanning −1.35 to +1.24. Switching on the
current cycle's value would therefore oscillate — exactly the "perpetual decision
latency" the brief wants to end.

The cure is not more reactivity but **damping**. The arbiter commits to a mode
only after `switchAfter` consecutive agreeing cycles, will not re-switch inside
`minDwell`, and — if it still oscillates — **locks** and requests calibration.
Latency is bounded by construction: the machine cannot sit endlessly undecided,
and `POWER-LAW` is only ever *prescribed from*, never used to weaken the
falsification bar.

### 1.2 The escalation must not import foreign data

Action Set 2 asks the system to "instruct the user to manually inject
high-certainty, low-probability seed data points". This module refuses, for the
same reason the ATF refused key ingestion:

> Every scalar in this system is session-generated, and the same state can reach
> the offline signer. Accepting externally supplied points would convert a
> provenance-gated engine into a channel for foreign data on a path that can
> reach signing.

The falsification is instead performed with **analytical injections** that no
external party supplies — void interiors (the projection excludes them *by
construction*, so mass placed there is maximally inconsistent with the model's
own rule) and the extreme boundary poles of the projected hypersphere $\mathcal{M}$. They cost nothing and are
adversarial by design. The Defensive Risk Brief states the refusal and its
reason in every escalation.

### 1.3 HWI was undefined

The brief escalates when "no HWI above a pre-set operational threshold" is
found, but never defines HWI. Defined here as **High-Weight Information**: an
IROI candidate that clears *both*

$$
\text{infoYield}_i \ge Q_{0.90}(\text{infoYield})
\quad\land\quad
\text{coverage}_i \ge Q_{0.50}(\text{coverage})
$$

Both conditions are required because either alone is trivially satisfiable: a
ridge-core point maximises the first, an empty cell maximises the second.

---

## 2. Decision matrix

Inputs: the resolution-curve gate, the HWI count, the confidence level, and the
cascade history.

| # | gate | HWI | CI | cascade history | → mode | → cascade | action |
|---|---|---|---|---|---|---|---|
| 1 | pass | — | — | any | `POWER-LAW` | C0 (n/a) | prescribe $m^{*}$ |
| 2 | fail | ≥ 1 | — | stable | `IROI` | C0 | maximize information yield on the HWI set |
| 3 | fail | 0 | ≥ 0.90 | stable | `IROI` | C1 | adversarial deviation test |
| 4 | fail | 0 | < 0.90 | stable | `IROI` | **C2** | risk brief (C1 skipped: the estimate is too loose to see a deviation) |
| 5 | fail | 0 | ≥ 0.90 | C1 fragile | `IROI` | **C2** | risk brief |
| 6 | fail | 0 | ≥ 0.90 | C1 survived | `IROI` | C1 held | repeat the test on a new seed |
| — | flip-flopping | — | — | ≥ 2 switches / 12 cycles | **LOCKED** | C0 | `calibrate-resolution-ladder` |

### 2.1 Switching rule (damping)

```
propose   = gate.reliable ? POWER-LAW : IROI
commit    = propose                          if no committed mode yet (cold start)
          = hold                             if propose == committed
          = hold                             if dwell < minDwell            (3)
          = hold                             if streak < switchAfter        (2)
          = LOCK  committed mode             if oscillating
          = propose                          otherwise
```

Oscillation is judged **before** the current cycle, so a machine that has
already flipped too often locks rather than flipping once more. Every refusal is
written to `log` — the arbiter explains itself when it declines to move.

**Defaults:** `switchAfter = 2`, `minDwell = 3`, `oscillationLimit = 2`,
`oscillationWindow = 12`.

The window is deliberately longer than a switch period. With blocks of $B$
cycles the machine switches every $\approx 2B$ cycles, so a 6-cycle window could
never observe the two switches needed to lock — the lock would be dead code. A
12-cycle window catches **fast** oscillation (blocks of 2) while letting slow
alternation (blocks of 4+) run: a machine that changes mode every eight cycles
is tracking, not stalling.

---

## 3. Cascading Falsification

```
C0  HWI present ─────────────────────────────► nominal
C1  no HWI, CI healthy → adversarial test ───► survived: held
                                            └─► fragile: C2
C2  no HWI + weak CI, or fragile C1 ────────► Defensive Risk Brief
```

### 3.1 C1 — the deviation test

Inject the analytical adversarial set and ask whether $\bar\Omega$ moves by more
than the confidence interval can absorb:

$$
\Delta_{\text{adv}} = \frac{|\bar\Omega(\mathcal{D}\oplus P_{\text{adv}}) - \bar\Omega(\mathcal{D})|}{u_{95}-l_{95}}
$$

with an **equal-mass interior null** $\Delta_{\text{null}}$ for the same
injection size, so that "the statistic is fragile" is separated from "the
statistic moves whenever mass is added":

$$
\text{excess} = \Delta_{\text{adv}} - \Delta_{\text{null}},
\qquad
\text{fragile} \iff \text{excess} \ge 1.0 \text{ CI widths}
$$

**The injection must be sized to have a chance of failing.** A first
implementation injected the 12 analytical points directly: 12 points in 4000 is
0.3% mass and moved $\bar\Omega$ by 0.47 CI widths — a test that can never
breach a 1.0-width bar. The injection is therefore a fraction of the sample
(`adversarialFraction = 0.03`). Measured at n = 4000:

| mass fraction | ΔΩ (CI widths) |
|---|---|
| 0.3% | 0.47 |
| 1% | 0.61 |
| 3% | **1.46** |
| 10% | 3.74 |
| 25% | 8.21 |

### 3.2 C2 — the Defensive Risk Brief

The brief is a statement about **model assumptions**, not financial risk. It
enumerates, for each assumption at risk, what would falsify it and how the user
can check it themselves:

| assumption | at risk when | verify with |
|---|---|---|
| Grid independence of $H(\mathcal{D})$ | $\bar\Omega$ depends on $B$ | P3: recompute with $B$ doubled |
| Neighbourhood independence of $LI$ | boundary ranking inverts under $k$ | P4: recompute with $k$ doubled |
| Stability of the effect estimate | resolution ladder is non-monotone | P0: dense calibration ladder |
| Sampling adequacy | CI below the operational ceiling | P5: increase $n$ |

It records the refusal:

```json
"refused": {
  "request": "Instruct the operator to manually inject high-certainty,
              low-probability seed data points.",
  "reason": "This engine accepts no externally supplied points. Every scalar is
             session-generated because the same state can reach the offline
             signer; admitting foreign data would convert a provenance-gated
             tool into a channel for it.",
  "alternative": "The C1 test already performs an adversarial deviation check
                  using analytical injections that nobody supplies."
}
```

---

## 4. Output (`scalarverse.arbiter/1`)

```js
{
  decision: {
    schema, mode, previousMode, proposed, turnover, gate, streak, dwell,
    oscillating, switches, actions, log: [...], history: [...],
    deviation: { logged, reasons, metrics, note } | null
  },
  hwi: { definition, bars, threshold, count, points: [...] },
  deviation: { baseline, shifted, delta, deltaWidths, injected, massFraction,
               kinds, nullControl, excess, fragile, interpretation } | null,
  cascade: { level, escalated, steps: [{ level, outcome, detail }], brief }
}
```

`deviation.logged` is the audit trail the brief asks for: in IROI mode the
system carries a standing, recorded departure from the predictive model.

---

## 5. Boundaries

- No externally supplied data enters the engine, under any instruction.
- Probes and adversarial injections are synthetic and carry no key material.
- $m^{*}$ is prescribed only while the curve is predictive; the arbiter never
  loosens the falsification bar to make a mode succeed.
- The Defensive Risk Brief is scoped to model assumptions and explicitly
  disclaims financial risk.
