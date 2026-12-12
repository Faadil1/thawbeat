# FreezeGame adversarial review

**Result: 32 tests passed, 0 failed, 0 skipped.** I added 14 adversarial Foundry tests in [contracts/test/Adversarial.t.sol](contracts/test/Adversarial.t.sol) and ran the complete suite using `forge test --offline` from `contracts/`, with Solidity 0.8.28.

I also exercised the Python relay using local mock responses and temporary evidence files. No network access was used. Production source files were left unchanged.

The passing adversarial tests include tests that **successfully reproduce defects**.

## Summary

| Severity | Count |
|---|---:|
| Critical | 0 |
| High | 0 |
| Medium | 4 |
| Low | 6 |
| Info | 2 |

Severity reflects the stake-free design, the explicitly trusted relayer, and the impact on game integrity and availability.

The most important issue is that historical replays award the same permanent player statistics as live predictions. The second is that the relay can accidentally submit settlement evidence from an unrelated feed.

## Findings

### M-01 — Historical replays contaminate live player statistics

**Medium** · `contracts/src/FreezeGame.sol:102,244,262,359-369`

All rounds share the same `stats` mapping. None of the statistics updates check `p.replay`.

**Scenario:** A player looks up a historical result, seals its exact prediction, and earns 1,000 points and a bullseye. Those points are indistinguishable from points earned by predicting a genuinely unknown live thaw.

Repeated historical games can dominate a leaderboard built from `stats`.

**Reproduced:** Yes — `testReplayPollutesStatsButNotLiveEntry`. A historical replay incremented all five statistics while the live round had zero entries.

**Minimal fix:** Maintain separate live and replay statistics, or exclude replays from every update to `stats`, including seal and reveal counts.

---

### M-02 — Relay does not bind settlement evidence to the target game

**Medium** · `relay/relay.py:231-241,276-282` · `contracts/src/FreezeGame.sol:279-293`

`cmd_resolve` extracts the thaw point and evidence hash without checking the target game's stored parameters.

It ignores the evidence's source chain, symbol, feed, anchor ID and replay provenance.

**Scenario:** NVDA and AAPL games happen to use the same numerical aggregator round ID. The operator supplies an AAPL thaw file to the NVDA game. If the ID and timestamps satisfy the contract, the NVDA game resolves using AAPL's price.

The contract cannot detect this because the submitted `FeedPoint` contains no feed identity.

**Reproduced:** Yes — `testSameIdDifferentFeedsAndImpossibleMetadata` accepted identical settlement data for two distinct feeds. A mocked Python execution also confirmed that `cmd_resolve` forwards unrelated historical evidence to the transaction sender.

**Minimal fix:** Before sending, read `getRound(gameRoundId)` and compare the evidence against its source chain, feed, symbol, anchor ID and replay mode. Give replay thaw files a distinct evidence kind and reject mismatches.

This protects against operator mistakes. A malicious trusted signer can still bypass the script.

---

### M-03 — Relayer can unconditionally cancel any open game

**Medium** · `contracts/src/FreezeGame.sol:311-320`

The documentation says the relayer cannot cancel an inconvenient result. The implementation permits exactly that.

`cancelPhaseChanged` checks authorization and open status, but requires no evidence of a phase transition.

**Scenario:** The relayer observes an unfavorable thaw, calls `cancelPhaseChanged`, and permanently cancels the game despite the expected successor existing. It can also cancel during commitment or after the resolution deadline before someone calls `expire`.

**Reproduced:** Yes — `testPhaseClaimBeforeCommitAndAfterExpiry`.

**Minimal fix:** Remove discretionary cancellation and rely on permissionless expiry when the expected successor cannot be delivered. Alternatively, require phase-change evidence, restrict the time window, and explicitly disclose that this remains a trusted assertion.

The relayer can always withhold evidence, so the current architecture cannot guarantee settlement availability.

---

### M-04 — Duplicate live games can award points repeatedly for one freeze

**Medium** · `contracts/src/FreezeGame.sol:176-201,359-369`

`createRound` allocates a fresh game ID without checking whether the same live source feed and anchor were already used.

**Scenario:** An operator retries a successful creation transaction or deliberately creates multiple identical live rounds. A player submits the same prediction with separately bound commitments and receives multiple awards for one market event.

**Reproduced:** Yes — `testDuplicateLiveFreezeScoresTwice` awarded 2,000 points for two copies of the same freeze.

**Minimal fix:** Track used live anchors keyed by `keccak256(abi.encode(sourceChainId, sourceFeed, anchor.roundId))`. Reject duplicate live creation. Keep historical replay creation separate.

---

### L-01 — Explicit `int32` conversion silently wraps large market moves

**Low** · `contracts/src/FreezeGame.sol:302-304`

Solidity's checked arithmetic does not prevent truncation during explicit narrowing conversions.

**Scenario:** With an anchor answer of `10,000` and a thaw answer of `4,294,977,296`, the mathematical move is `4,294,967,296` basis points. Casting this to `int32` produces zero.

A prediction of zero earns a perfect score.

A move of `2,147,483,648` basis points instead becomes `-2,147,483,648`.

**Reproduced:** Yes — `testInt32WrapAwardsPerfectScore`.

**Minimal fix:** Compute the result in a sufficiently wide representation, validate it against `type(int32).min` and `type(int32).max`, then cast. Define an explicit cancellation policy for unrepresentable results.

The required price ratio is extreme for an ordinary equity feed, which limits practical severity.

---

### L-02 — Intermediate multiplication can prevent otherwise valid resolution

**Low** · `contracts/src/FreezeGame.sol:302-303`

The expression `delta * 10_000` can overflow `int256` even when the final quotient fits comfortably in `int32`.

**Scenario:** An anchor near `type(int256).max` followed by an approximately 1% decline causes arithmetic panic during settlement. The round remains open without recorded thaw evidence until expiry.

**Reproduced:** Yes — `testIntermediateOverflowEvenForSmallMove`. Permissionless expiry subsequently succeeded.

**Minimal fix:** Use full-precision `mulDiv` on the unsigned absolute difference and apply the sign afterward. Validate the final result before narrowing. Alternatively, enforce a justified upper bound on accepted feed answers.

---

### L-03 — RPC failures, missing rounds and phase changes are conflated

**Low** · `relay/relay.py:49-63,83-91,106,231-238,244-253`

`read_round` catches every `RuntimeError` and returns `None`. This includes RPC backend errors and exhausted rate-limit retries.

`cmd_thaw` interprets `None` as evidence that the feed is still frozen.

**Scenario:** The successor already exists, but the RPC returns an internal error. The operator sees “still frozen” and may miss the resolution deadline.

The same message appears when the old aggregator phase has ended or when a successor round is permanently missing.

**Reproduced:** Yes — mocked Python RPC backend failure returned `None`, and `cmd_thaw` exited with code 3 reporting a frozen feed. The Foundry phase-transition test also confirmed that a new phase cannot substitute for the missing successor.

**Minimal fix:** Distinguish recognized missing-round responses from transport and RPC errors. When the expected successor is absent, read the latest round and compare phase and aggregator IDs. Report separate states for RPC failure, waiting, phase transition and round gap.

Never substitute a later round automatically.

---

### L-04 — Scheduled closure detection can accept an unrelated stale-feed outage

**Low** · `relay/relay.py:39-40,130-166,218-228,261-273`

Classification considers the current calendar window and whether the latest update is older than 30 minutes. It does not establish that the last update belongs to the expected closing session.

**Scenario:** A feed stops updating one week before Saturday. On Saturday, `classify` reports `FROZEN_SCHEDULED_CLOSURE`, allowing an obsolete price to become a live anchor.

Additional weaknesses include:

- Future timestamps produce negative ages and classify as `LIVE`.
- Any nonzero multiplier effective time on a stale feed produces `FROZEN_CORPORATE_ACTION`, without checking its temporal relevance.
- A fresh feed with a pending multiplier returns `LIVE`.
- `--force` bypasses the normal classification and settled-window checks, and `cmd_create` does not revalidate them.
- The holiday list covers only three dates.

**Reproduced:** Yes — local Python classification tests.

| Input | Observed classification |
|---|---|
| Friday noon, one hour stale | `STALE_UNEXPECTED` |
| Saturday, seven days stale | `FROZEN_SCHEDULED_CLOSURE` |
| Saturday, one hour stale, effective time `1` | `FROZEN_CORPORATE_ACTION` |
| Saturday, one minute old, pending multiplier | `LIVE` |
| Timestamp ten seconds in the future | `LIVE` |

**Minimal fix:** Require the anchor to fall inside an expected closing-session window, reject future timestamps, validate corporate-action timing independently, and recheck live eligibility during `create`. Treat forced captures as ineligible for ordinary live creation.

The actual token multiplier semantics and exchange calendar were not independently verified because this review was offline.

---

### L-05 — RPC endpoint credentials can leak through evidence

**Low** · `relay/relay.py:27,107-113,171-177,208-215,227-228`

`snapshot` stores the complete configured `MAINNET_RPC` URL. Status output and anchor evidence include this value.

**Scenario:** A provider API key is embedded in the URL path or query string. Publishing the evidence file discloses that key, potentially enabling unauthorized provider usage or quota exhaustion.

**Reproduced:** Yes — a mocked snapshot using a URL containing a synthetic secret preserved the secret in the returned evidence.

**Minimal fix:** Omit the RPC URL from public evidence or store only a sanitized provider hostname. Avoid printing credential-bearing error messages.

---

### L-06 — Settlement accepts internally inconsistent metadata

**Low** · `contracts/src/FreezeGame.sol:176-197,285-293` · `relay/relay.py:94-113`

The contract checks some anchor timestamp consistency but does not enforce equivalent checks for the thaw.

**Scenario:** A relayer submits a thaw with `startedAt = 999`, `updatedAt = 111`, and `sourceBlock = 1`, despite an anchor read at block 50. The game resolves successfully.

The relay also hardcodes source chain ID 8453 without verifying the configured source RPC's chain ID.

**Reproduced:** Yes — `testSameIdDifferentFeedsAndImpossibleMetadata` reproduced the on-chain acceptance. The missing source-chain check was established by inspection.

**Minimal fix:** Require `thaw.startedAt <= thaw.updatedAt`, positive source block numbers, and `thaw.sourceBlock >= anchor.sourceBlock`. Verify `eth_chainId` before capturing evidence and validate the configured feed against the intended symbol.

These checks catch inconsistent reporting but cannot authenticate fabricated source-chain data.

---

### I-01 — Historical replay mode permits future-dated evidence

**Info** · `contracts/src/FreezeGame.sol:191-197,290` · `relay/relay.py:244-270`

The `replay` flag disables both live anchor and live thaw future-time protections.

**Scenario:** At timestamp 111, a replay with cutoff 1000 and thaw timestamp 1001 resolves successfully. Such a game is labeled historical despite containing future-dated evidence.

**Reproduced:** Yes — `testFutureReplayCanScore`.

**Minimal fix:** Require historical anchors and freeze cutoffs to predate game creation. Require replay thaw timestamps to be historical as well, preferably before creation.

Separating replay statistics as recommended in M-01 substantially reduces the impact.

---

### I-02 — Lost salts permanently prevent individual participation

**Info** · `contracts/src/FreezeGame.sol:226-245,248-264,359-362`

There is no commitment replacement or salt recovery mechanism.

**Scenario:** A player seals a valid prediction but loses the salt. A wrong salt fails verification. Once the reveal deadline passes, even a recovered correct salt cannot be used.

The entry remains sealed and unscored. Other players and settlement remain unaffected.

**Reproduced:** Yes — `testLostSaltDoesNotBlockResolution`.

**Minimal fix:** Handle recovery in the client through secure local storage and an optional encrypted export containing the chain ID, contract, game ID, player, prediction and salt. Generate cryptographically random salts.

A zero or predictable salt also makes the small prediction domain susceptible to enumeration.

## Relayer trust and round integrity

The contract provides meaningful **structural enforcement** of the submitted data. Its authenticity remains dependent on the relayer.

| Capability | Enforced behavior |
|---|---|
| Choose an arbitrary anchor during creation | Relayer can |
| Prove that the anchor is the last pre-freeze round | No on-chain proof |
| Change a stored anchor after creation | Cannot |
| Resolve with `anchor + 2` | Cannot |
| Replace a missing round with a new-phase round | Cannot |
| Invent an answer under the expected successor ID | Relayer can |
| Supply an arbitrary nonzero evidence hash | Relayer can |
| Withhold settlement evidence | Relayer can |
| Claim a nonexistent phase transition | Relayer can |
| Resolve after the resolution deadline | Cannot |
| Change a resolved game's result | Cannot |

In particular, the statement at `FreezeGame.sol:11-14` that the relayer cannot choose the settling round is accurate only after accepting the reported anchor and trusting the authenticity of the successor's fields.

An evidence hash provides a commitment to evidence bytes. It does not establish that those bytes came from Chainlink, that the source block is canonical, or that the file remains available.

### Aggregator rollover and missing rounds

The contract handles numerical rollover correctly for its chosen settlement rule.

- The lower 64-bit aggregator ID cannot be zero or `uint64.max`.
- An anchor at `uint80.max - 1` can successfully resolve using `uint80.max`.
- An anchor at `uint80.max` is rejected before successor arithmetic.
- A successor in the next phase cannot satisfy the old phase's expected ID.
- A missing successor cannot be skipped.

If the exact successor never exists, the game can be cancelled or expired. The Solidity implementation does not permanently lock the round due to arithmetic rollover.

The operational weakness is the relay's inability to diagnose these cases reliably, as described in L-03.

## Properties tested that held

| Property | Result |
|---|---|
| Cross-player commitment replay | Rejected |
| Cross-round commitment replay | Rejected |
| Cross-chain commitment replay | Rejected |
| Cross-contract commitment replay | Rejected |
| Wrong prediction or salt | Rejected |
| Duplicate seal by the same player in one game | Rejected |
| Duplicate reveal | Rejected |
| Duplicate scoring | Rejected |
| Commitment exactly at commit deadline | Accepted |
| Reveal or resolve exactly at commit deadline | Rejected |
| Resolution exactly at resolve deadline | Accepted |
| Expiry exactly at resolve deadline | Rejected |
| Permissionless expiry after resolve deadline | Accepted |
| Reveal exactly at reveal deadline | Accepted |
| Reveal after reveal deadline | Rejected |
| Thaw exactly at freeze cutoff | Cancels |
| Future-dated live thaw | Rejected |
| Later successor and phase-crossing substitution | Rejected |
| Aggregator ID overflow boundary | Protected |
| Replay entry modifying a live entry | Prevented |
| Negative basis-point truncation toward zero | Correct |
| Full `int32` scoring difference | Correct |
| Lost salt blocking settlement for others | Prevented |
| Scoring an unrevealed entry | Rejected |

Two fuzz tests ran 1,000 cases each, covering scoring monotonicity and signed basis-point arithmetic within the tested representable range.

### Deadline and stuck-state assessment

I found no unavoidable permanent stuck state for a normally configured game. Permissionless expiry remains available after the resolution deadline, including after settlement arithmetic failure.

There are two operational qualifications:

- Expiry requires someone to submit a transaction.
- The trusted relayer controls the initial deadlines without a maximum duration, so it can create an effectively indefinite game.

An unrevealed entry and an unscored entry are also distinct. Players who reveal before settlement may need a subsequent permissionless `score` transaction.

## Test artifacts and verification

Added [contracts/test/Adversarial.t.sol](contracts/test/Adversarial.t.sol), containing 14 new tests.

```text
Solc 0.8.28
Compiler run successful

FreezeGameTest    18 passed, 0 failed, 0 skipped
AdversarialTest   14 passed, 0 failed, 0 skipped

Total             32 passed, 0 failed, 0 skipped
```

Reproduce locally with:

```bash
cd contracts
forge test --offline
```

The Python checks were executed as temporary offline mock-based probes. They were not added as a persistent Python test suite.

**Recommended priority:** isolate replay statistics first, bind relay evidence to the target game, remove or accurately disclose discretionary cancellation, and prevent duplicate live anchors. Then harden the arithmetic and relay classification paths.

This is a source review and adversarial test exercise, not an audit certification. No deployed contract, live feed, RPC provider, or historical evidence was independently authenticated.