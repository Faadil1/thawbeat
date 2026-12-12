# Codex review (Dec 12, 2026): disposition

Reviewer: Codex CLI (`codex exec`, workspace-write sandbox in an isolated copy, no network), prompted to review the source and write and run adversarial tests.
Report: `codex-review-2026-12-12.md`. Its tests: `codex-adversarial.t.sol.txt`. This was a review, not an audit or a certification.

| Finding | Disposition | Where |
|---|---|---|
| M-01 Replays pollute player stats | **Fixed.** Replay rounds never write `stats` (seal, reveal or score). | `FreezeGame.sol` seal/reveal/_score; test `test_fullReplayLifecycle_realNvdaWeekend` |
| M-02 Relay doesn't bind thaw evidence to the game | **Fixed.** `resolve` reads `getRound` and refuses on any mismatch (chain, feed, symbol, anchor round, anchor+1, replay/live). Sending is refused without the check. | `relay.py cmd_resolve`; checked on anvil: a replay thaw against a live game → refused |
| M-03 Relayer can cancel any open game | **Fixed.** `cancelPhaseChanged` removed; a phase change is handled by permissionless expiry. | `FreezeGame.sol` |
| M-04 Duplicate live games on one freeze | **Fixed.** `liveGameForAnchor[keccak(chain, feed, anchorRoundId)]`; a duplicate reverts `anchorAlreadyUsed`. | test `test_oneLiveGamePerAnchor_replaysUnaffected`; checked on anvil |
| L-01 int32 wrap | **Fixed.** The move is computed in int256 and range-checked (`moveOutOfRange`); the round then expires. | test `test_unrepresentableMoveRevertsThenExpires` |
| L-02 Intermediate overflow | **Fixed.** Answers are capped at 2^128 (`anchorAnswer` / `BadAnswer`). | same |
| L-03 RPC errors read as "still frozen" | **Fixed.** Only a revert counts as a missing round; transport errors propagate. `thaw` reports a phase change (exit 4) or a round gap (exit 5). | `relay.py read_round`, `cmd_thaw` |
| L-04 Closure classification accepts old outages | **Fixed.** A future timestamp is never LIVE; the last update must belong to the closing session (within 8 h of the closure start); a multiplier change counts only within ±7 days; `create` refuses forced or non-closure anchors and any sealing window past Sun 18:00 ET. | `relay.py`; `relay/test_relay.py` (10 tests) |
| L-05 RPC credentials could leak into evidence | **Fixed.** Evidence stores only the RPC host name. The existing evidence used the public `mainnet.base.org` and is unchanged. | `relay.py snapshot` |
| L-06 Inconsistent thaw metadata accepted | **Fixed.** Requires `thaw.startedAt <= updatedAt`, `thaw.sourceBlock >= anchor.sourceBlock` and `anchor.sourceBlock > 0`. The relay checks the source chain id is 8453. | test `test_replayRejectsFutureThaw_andInconsistentThaw` |
| I-01 Replay can carry future-dated evidence | **Fixed.** A replay's freeze cutoff must already be in the past at creation, and future thaws are rejected for every round. | test `test_replayMustBeHistorical` |
| I-02 Lost salt = lost entry | **Mitigated in the client.** The salt is saved before sending, a seal key file can be downloaded, and a **"Load your seal key file"** recovery path now exists. It was browser-tested, including a key file for the wrong round. On-chain recovery is impossible by design. | `web/src/main.ts` |

Re-run of the Codex tests against the fixed contract: every test that reproduced a defect now fails at the corresponding new guard (`anchorAlreadyUsed`, `replayNotHistorical`, `anchorAnswer`, `thawTime`, stats 0 ≠ 1). The property tests still pass, including cross-domain commitment replay (adapted to use distinct anchors).

Residual, disclosed risks: the relayer is trusted for authenticity, for its choice of anchor, and for liveness.
