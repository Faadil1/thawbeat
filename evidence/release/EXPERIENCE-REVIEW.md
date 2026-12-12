# Experience review: focused pre-release pass (2026-12-12)

**Method, stated plainly.** This is a bounded review by the builder agent, structured on the TRACE accessibility and
experience review dimensions (semantics, keyboard and focus, status and recovery, visual access, motion) and
on the Creative OS questions about signature and distinctiveness. **It is not a formal TRACE execution.** No TRACE
gate was run, no TRACE canonical state was written, and no Creative OS route was executed. No independent human or
Finisher assurance is claimed.

**Target.** Default production build (`npm run build` with the committed `web/.env.production`), served locally and
driven in headless Chromium 1259 against the real Base mainnet feed and the deployed Base Sepolia contract
`0x539b…7Dc3`. Desktop 1280×860 and mobile 390×844 (touch, DPR 2). No wallet extension. Screenshots and measurements
are in this folder (`*-0N-*.png`, `final-observations.json`, `run-final.mjs`).

## 1. Immediate comprehension (non-crypto user)

- Above the fold on both viewports: the wordmark, the headline "When Wall Street sleeps, we play.", one plain sentence
  ("Predict where a frozen stock price wakes up… No money. No wallet needed.") and the frozen price tile
  ($127.98, "Frozen · market closed", "Wall Street is closed, so this price has stopped moving").
  The slider is also above the fold on desktop (bottom at 836 of 860 px) but not on mobile.
- No crypto vocabulary before the play section. "Base Sepolia", "wallet" and "onchain" appear only after a guess is
  sealed, framed as "Make it official".
- **Gap:** the signature moment (the thaw) is in the replay section, below the fold on both viewports (the page is
  2,506 px tall on desktop, about 2.9 screens, and 2,607 px on mobile, about 3.1 screens; the replay comes after the play section). A first-time visitor on Saturday sees a frozen price and a slider but no thaw
  unless they scroll. See recommendation A.

## 2. Visual identity and distinctiveness

- Coherent "ice" system: deep navy ground, ice-blue type and controls, a diagonal frost texture on frozen tiles,
  and a single warm orange reserved for the thaw (the woken price, the result, the actual-move bar).
  The color change carries the meaning: blue means frozen, orange means awake.
- Large, high-contrast numerals make the price the hero.
- Less distinctive: system UI font and no logo mark, so at thumbnail size it can read as a generic dark dashboard.
  Not a release blocker.

## 3. Emotional impact of freeze and thaw

- Sealing frosts the guess into a blurred glass chip (`*-02-guest-draft-vs-onchain.png`). This is a tactile "locked in"
  moment.
- The thaw (`*-04-thaw-in-progress.png` → `*-05-*.png`): crack lines spread across the frozen tile, then the price
  flips from ice-blue $134.08 to orange $137.00, followed by "+2.17%" and "983 points". It has a clear before and
  after, and the payoff lands on the score.
- With reduced motion, the result appears after about 76 ms with no animation.

## 4. Is the signature interaction memorable?

Yes. The metaphor is literal, because the price really is frozen by the market closure, and the interaction mirrors
it: frost to seal, crack to reveal. "Thaw it" and "Freeze it again" are short and repeatable, so a viewer can explain
the game in one sentence after seeing it once.

## 5. Mobile usability and accessibility (measured)

| Check | Result |
|---|---|
| Horizontal overflow | 0 px on both viewports |
| Smallest rendered text | 12 px (the wordmark) |
| Slider | keyboard arrows work; `aria-valuetext` reads "down 1.2 percent"; the implied price updates live |
| Keyboard order | What is this price? → slider → Seal → replay slider → Thaw it → How it stays fair (logical, no traps) |
| Reduced motion | thaw result after about 76 ms |
| Console errors | none (desktop and mobile) |
| Small targets | "What is this price?" and "How it stays fair" (21 px tall), "Change my draft" (21 px), the inline "round #2" link (16 px), the feed address link (14 px). Below the WCAG 2.2 2.5.8 24 px guideline unless the spacing exception applies. See recommendation C. |

Not covered: screen readers, Safari/iOS, Firefox, physical devices, real wallet extensions.

## 6. Finished consumer product or hackathon prototype?

Mostly a finished product: consistent tone, honest microcopy, no placeholder text, empty or error states written in
plain words, and a working live feed. Remaining prototype tells:
- The replay section's dashed outline.
- The histogram legend "orange bar = actual" sits under bars whose height is the count of guesses. With one guess
  in the winning bucket, the guess and the truth look like one bar. See recommendation D.

## 7. Guest draft, onchain commitment, historical replay and the unresolved live round

| State | How the UI marks it |
|---|---|
| Guest draft | "**Sealed on this device only.** It's a draft, not on any blockchain yet." plus "Change my draft" |
| Onchain commitment | Separate box: "Make it official: seal it on Base Sepolia…" (wallet flow tested earlier on a simulated chain only) |
| Historical replay | Orange pill "HISTORICAL REPLAY · REAL RECORDED DATA · NOT LIVE", a dated intro (Dec 4), and "marked *replay* onchain" with "1 from the builder's labelled demo wallets" |
| Unresolved live round | "This weekend's frozen price"; shows no outcome; "Usually wakes around Sun 8:00 PM ET… Not guaranteed." |

The distinctions hold. One soft gap: the existence of onchain live round #1 is only visible after sealing a draft.

## Recommendations (not applied; each needs owner approval)

- **A. Signature above the fold (copy/link only):** add a small "Try last weekend's thaw ↓" link under the hero
  that scrolls to the replay. Highest value for the 10-second test. About 5 lines of HTML and CSS; no new behaviour.
- **C. Tap targets:** add padding so the summaries and "Change my draft" are at least 24 px tall. CSS only.
- **D. Histogram legend wording:** "highlighted column = where it woke up (+2.17%) · height = number of guesses".
  Copy only.
- **B. Identity (post-deadline):** a simple ice-cube mark and a display face for the wordmark. Not for today.

## Addendum: Thawbeat rebrand and approved polish (re-measured)

Owner-approved changes A, C and D were applied together with the public rename to **Thawbeat** (phases: The Freeze,
The Thaw). Recommendation B was not applied. Re-measured in the same real-chain setup on desktop and mobile
(`thawbeat/`, `thawbeat/thawbeat-observations.json`):

- **A.** "Try last weekend's thaw ↓" sits under the lede, above the fold on both viewports (36 px tall), first in tab
  order. Clicking it lands the historical replay section at the top of the viewport (`#replay`). Smooth scrolling
  applies only when reduced motion is not requested.
- **C.** Disclosure summaries and "Change my draft" now measure at least 24 px. The only targets under 24 px are
  two links inside sentences (the feed address and "round #2"), which fall under WCAG 2.5.8's inline exception.
- **D.** Chart legend: "highlighted = woke up +2.17% · height = guesses".
- Unchanged: no overflow, smallest text 12 px, reduced-motion thaw after about 72 ms, no console errors, the onchain replay
  panel reads genuine round #2 data, and the guest draft still says "on this device only".
