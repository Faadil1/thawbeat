// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {FreezeGame} from "../src/FreezeGame.sol";

/// Replay data: real Base mainnet "Coinbase NVDA" feed 0x04689a41629776563E6822F76f2e57D148d28513,
/// read at mainnet block 69266037 (evidence/nvda-freezes.json).
///   anchor round 36893488147419105462 (phase 2, agg 2230) answer 13407948788 updatedAt 1796425308 (Fri 2026-12-04 23:01:48 UTC)
///   thaw   round 36893488147419105463 (phase 2, agg 2231) answer 13699588251 updatedAt 1796605224 (Mon 2026-12-07 01:00:24 UTC)
contract FreezeGameTest is Test {
    FreezeGame game;
    address relayer = makeAddr("relayer");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address carol = makeAddr("carol");

    address constant FEED = 0x04689a41629776563E6822F76f2e57D148d28513;
    uint80 constant ANCHOR_ID = 36893488147419105462;
    int256 constant ANCHOR_ANSWER = 13407948788;
    uint64 constant ANCHOR_UPDATED = 1796425308;
    uint80 constant THAW_ID = 36893488147419105463;
    int256 constant THAW_ANSWER = 13699588251;
    uint64 constant THAW_UPDATED = 1796605224;
    uint64 constant SRC_BLOCK = 69266037;

    uint64 T0;

    function setUp() public {
        vm.warp(1797040000); // Sat 2026-12-12, after the replayed freeze
        T0 = uint64(block.timestamp);
        game = new FreezeGame(relayer);
    }

    // ---------------------------------------------------------------- helpers

    function _anchor() internal pure returns (FreezeGame.FeedPoint memory) {
        return FreezeGame.FeedPoint(ANCHOR_ID, ANCHOR_ANSWER, ANCHOR_UPDATED - 13, ANCHOR_UPDATED, SRC_BLOCK);
    }

    function _thaw() internal pure returns (FreezeGame.FeedPoint memory) {
        return FreezeGame.FeedPoint(THAW_ID, THAW_ANSWER, THAW_UPDATED - 16, THAW_UPDATED, SRC_BLOCK);
    }

    function _replayParams() internal view returns (FreezeGame.RoundParams memory p) {
        p.sourceChainId = 8453;
        p.sourceFeed = FEED;
        p.decimals = 8;
        p.symbol = bytes16("NVDAc");
        p.replay = true;
        p.anchor = _anchor();
        p.anchorEvidenceHash = keccak256("anchor-evidence");
        p.commitDeadline = T0 + 600;
        p.resolveDeadline = T0 + 1200;
        p.revealDeadline = T0 + 1800;
        p.freezeCutoff = ANCHOR_UPDATED + 24 hours; // a moment inside the historical freeze
    }

    function _create(FreezeGame.RoundParams memory p) internal returns (uint256 id) {
        vm.prank(relayer);
        id = game.createRound(p);
    }

    function _seal(uint256 id, address who, int32 bps, bytes32 salt) internal {
        bytes32 c = game.commitmentFor(id, who, bps, salt);
        vm.prank(who);
        game.seal(id, c);
    }

    // ---------------------------------------------------------------- full lifecycle (replay)

    function test_fullReplayLifecycle_realNvdaWeekend() public {
        uint256 id = _create(_replayParams());
        _seal(id, alice, 200, "a"); // +2.00%
        _seal(id, bob, -150, "b"); // -1.50%
        _seal(id, carol, 400, "c"); // carol never reveals

        vm.warp(T0 + 601);
        vm.prank(relayer);
        game.resolve(id, _thaw(), keccak256("thaw-evidence"));

        (, FreezeGame.RoundState memory s) = game.getRound(id);
        assertEq(uint8(s.status), uint8(FreezeGame.Status.Resolved));
        assertEq(s.actualBps, 217); // (13699588251 - 13407948788) * 10000 / 13407948788 = 217.5 -> 217

        vm.prank(alice);
        game.reveal(id, 200, "a"); // auto-scored: error 17
        vm.prank(bob);
        game.reveal(id, -150, "b"); // error 367

        FreezeGame.Entry memory ea = game.getEntry(id, alice);
        FreezeGame.Entry memory eb = game.getEntry(id, bob);
        FreezeGame.Entry memory ec = game.getEntry(id, carol);
        assertEq(ea.points, 983);
        assertEq(eb.points, 633);
        assertTrue(ea.scored && eb.scored);
        assertFalse(ec.revealed); // unrevealed: sealed but never scored
        // Historical replays never touch the live player record.
        (uint32 sealedA, uint32 revealedA, uint32 scoredA, uint32 bullA, uint64 totalA) = game.stats(alice);
        assertEq(sealedA + revealedA + scoredA + bullA, 0);
        assertEq(totalA, 0);

        (, s) = game.getRound(id);
        assertEq(s.commits, 3);
        assertEq(s.reveals, 2);
    }

    function test_revealBeforeResolve_thenAnyoneScores() public {
        uint256 id = _create(_replayParams());
        _seal(id, alice, 217, "a");
        vm.warp(T0 + 601);
        vm.prank(alice);
        game.reveal(id, 217, "a");
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.WrongStatus.selector, FreezeGame.Status.Open));
        game.score(id, alice);
        vm.prank(relayer);
        game.resolve(id, _thaw(), keccak256("thaw"));
        vm.prank(bob); // anyone
        game.score(id, alice);
        assertEq(game.getEntry(id, alice).points, 1000);
        vm.expectRevert(FreezeGame.AlreadyScored.selector);
        game.score(id, alice);
    }

    // ---------------------------------------------------------------- resolution integrity

    function test_relayerCannotCherryPickLaterRound() public {
        uint256 id = _create(_replayParams());
        vm.warp(T0 + 601);
        FreezeGame.FeedPoint memory later = _thaw();
        later.roundId = THAW_ID + 1;
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.NotFirstPostFreezeRound.selector, THAW_ID, THAW_ID + 1));
        game.resolve(id, later, keccak256("x"));
    }

    function test_thawBeforeCutoffCancels() public {
        FreezeGame.RoundParams memory p = _replayParams();
        p.freezeCutoff = THAW_UPDATED; // thaw published at the cutoff -> not strictly after
        uint256 id = _create(p);
        _seal(id, alice, 100, "a");
        vm.warp(T0 + 601);
        vm.prank(relayer);
        game.resolve(id, _thaw(), keccak256("thaw"));
        (, FreezeGame.RoundState memory s) = game.getRound(id);
        assertEq(uint8(s.status), uint8(FreezeGame.Status.Cancelled));
        assertEq(uint8(s.cancelReason), uint8(FreezeGame.CancelReason.ThawedBeforeCommitClose));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.WrongStatus.selector, FreezeGame.Status.Cancelled));
        game.reveal(id, 100, "a");
    }

    function test_onlyRelayerResolves_andNotBeforeCommitClose() public {
        uint256 id = _create(_replayParams());
        vm.prank(relayer);
        vm.expectRevert(FreezeGame.ResolveNotOpen.selector);
        game.resolve(id, _thaw(), keccak256("t"));
        vm.warp(T0 + 601);
        vm.prank(alice);
        vm.expectRevert(FreezeGame.NotRelayer.selector);
        game.resolve(id, _thaw(), keccak256("t"));
    }

    function test_thawMustBeAfterAnchor_andPositive() public {
        uint256 id = _create(_replayParams());
        vm.warp(T0 + 601);
        FreezeGame.FeedPoint memory t = _thaw();
        t.updatedAt = ANCHOR_UPDATED;
        vm.prank(relayer);
        vm.expectRevert(FreezeGame.ThawNotAfterAnchor.selector);
        game.resolve(id, t, keccak256("t"));
        t = _thaw();
        t.answer = 0;
        vm.prank(relayer);
        vm.expectRevert(FreezeGame.BadAnswer.selector);
        game.resolve(id, t, keccak256("t"));
    }

    function test_expireWithoutEvidence_byAnyone() public {
        uint256 id = _create(_replayParams());
        vm.warp(T0 + 1200);
        vm.expectRevert(FreezeGame.NotExpired.selector);
        game.expire(id);
        vm.warp(T0 + 1201);
        vm.prank(carol);
        game.expire(id);
        (, FreezeGame.RoundState memory s) = game.getRound(id);
        assertEq(uint8(s.cancelReason), uint8(FreezeGame.CancelReason.NoResolutionEvidence));
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.WrongStatus.selector, FreezeGame.Status.Cancelled));
        game.resolve(id, _thaw(), keccak256("t"));
    }

    function _liveParams() internal view returns (FreezeGame.RoundParams memory p) {
        p = _replayParams();
        p.replay = false;
        p.freezeCutoff = p.commitDeadline;
    }

    function test_liveRoundCountsStats_andThawFromThePastBeforeCutoffCancels() public {
        uint256 id = _create(_liveParams());
        _seal(id, alice, 200, "a");
        vm.warp(T0 + 601);
        vm.prank(alice);
        game.reveal(id, 200, "a");
        (uint32 sealedA, uint32 revealedA,,,) = game.stats(alice);
        assertEq(sealedA, 1);
        assertEq(revealedA, 1);
        // The real thaw (Dec 7) is older than this live round's cutoff, so it must cancel, not score.
        vm.prank(relayer);
        game.resolve(id, _thaw(), keccak256("t"));
        (, FreezeGame.RoundState memory s) = game.getRound(id);
        assertEq(uint8(s.cancelReason), uint8(FreezeGame.CancelReason.ThawedBeforeCommitClose));
    }

    function test_oneLiveGamePerAnchor_replaysUnaffected() public {
        _create(_liveParams());
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.BadParams.selector, "anchorAlreadyUsed"));
        game.createRound(_liveParams());
        _create(_replayParams());
        _create(_replayParams());
        FreezeGame.RoundParams memory other = _liveParams();
        other.sourceFeed = address(0xBEEF); // a different feed with the same round id is a different freeze
        _create(other);
    }

    function test_replayMustBeHistorical() public {
        FreezeGame.RoundParams memory p = _replayParams();
        p.freezeCutoff = T0 + 1;
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.BadParams.selector, "replayNotHistorical"));
        game.createRound(p);
    }

    function test_replayRejectsFutureThaw_andInconsistentThaw() public {
        uint256 id = _create(_replayParams());
        vm.warp(T0 + 601);
        FreezeGame.FeedPoint memory t = _thaw();
        t.updatedAt = uint64(block.timestamp + 1);
        vm.prank(relayer);
        vm.expectRevert(FreezeGame.ThawFromFuture.selector);
        game.resolve(id, t, keccak256("t"));
        t = _thaw();
        t.startedAt = t.updatedAt + 1;
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.BadParams.selector, "thawTime"));
        game.resolve(id, t, keccak256("t"));
        t = _thaw();
        t.sourceBlock = SRC_BLOCK - 1;
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.BadParams.selector, "thawSourceBlock"));
        game.resolve(id, t, keccak256("t"));
    }

    function test_unrepresentableMoveRevertsThenExpires() public {
        FreezeGame.RoundParams memory p = _replayParams();
        p.anchor.answer = 1;
        uint256 id = _create(p);
        vm.warp(T0 + 601);
        FreezeGame.FeedPoint memory t = _thaw();
        t.answer = int256(1) << 127; // a ~1.7e38x move: cannot be expressed as int32 bps
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.BadParams.selector, "moveOutOfRange"));
        game.resolve(id, t, keccak256("t"));
        t.answer = (int256(1) << 128) + 1;
        vm.prank(relayer);
        vm.expectRevert(FreezeGame.BadAnswer.selector);
        game.resolve(id, t, keccak256("t"));
        vm.warp(T0 + 1201);
        game.expire(id);
    }

    // ---------------------------------------------------------------- commitments

    function test_commitClosesAtDeadline_noDuplicates() public {
        uint256 id = _create(_replayParams());
        _seal(id, alice, 1, "a");
        bytes32 c = game.commitmentFor(id, alice, 2, "z");
        vm.prank(alice);
        vm.expectRevert(FreezeGame.AlreadySealed.selector);
        game.seal(id, c);
        vm.prank(bob);
        vm.expectRevert(FreezeGame.EmptyCommitment.selector);
        game.seal(id, bytes32(0));
        vm.warp(T0 + 601);
        c = game.commitmentFor(id, bob, 2, "b");
        vm.prank(bob);
        vm.expectRevert(FreezeGame.CommitClosed.selector);
        game.seal(id, c);
    }

    function test_copiedCommitmentCannotBeRevealedByCopier() public {
        uint256 id = _create(_replayParams());
        bytes32 aliceC = game.commitmentFor(id, alice, 300, "secret");
        vm.prank(alice);
        game.seal(id, aliceC);
        vm.prank(bob);
        game.seal(id, aliceC); // bob copies alice's sealed hash from the mempool
        vm.warp(T0 + 601);
        vm.prank(bob);
        vm.expectRevert(FreezeGame.CommitmentMismatch.selector);
        game.reveal(id, 300, "secret"); // bound to player: bob cannot open alice's seal
    }

    function test_revealWindow_wrongSalt_outOfRange() public {
        uint256 id = _create(_replayParams());
        _seal(id, alice, 100, "a");
        vm.prank(alice);
        vm.expectRevert(FreezeGame.RevealNotOpen.selector);
        game.reveal(id, 100, "a");
        vm.warp(T0 + 601);
        vm.prank(alice);
        vm.expectRevert(FreezeGame.CommitmentMismatch.selector);
        game.reveal(id, 100, "wrong");
        vm.prank(alice);
        vm.expectRevert(FreezeGame.PredictionOutOfRange.selector);
        game.reveal(id, 5001, "a");
        vm.prank(bob);
        vm.expectRevert(FreezeGame.NotSealed.selector);
        game.reveal(id, 100, "a");
        vm.warp(T0 + 1801);
        vm.prank(alice);
        vm.expectRevert(FreezeGame.RevealClosed.selector);
        game.reveal(id, 100, "a");
    }

    function test_commitmentIsDomainSeparated() public {
        uint256 id = _create(_replayParams());
        uint256 id2 = _create(_replayParams());
        assertTrue(game.commitmentFor(id, alice, 100, "s") != game.commitmentFor(id2, alice, 100, "s"));
        assertTrue(game.commitmentFor(id, alice, 100, "s") != game.commitmentFor(id, bob, 100, "s"));
        FreezeGame other = new FreezeGame(relayer);
        // `other` has no round 1 params, but the commitment still differs by contract address
        assertTrue(game.commitmentFor(id, alice, 100, "s") != other.commitmentFor(id, alice, 100, "s"));
    }

    // ---------------------------------------------------------------- round parameters

    function test_liveRoundRequiresCutoffEqualsCommitDeadline() public {
        FreezeGame.RoundParams memory p = _replayParams();
        p.replay = false;
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.BadParams.selector, "liveCutoff"));
        game.createRound(p);
        p.freezeCutoff = p.commitDeadline;
        uint256 id = _create(p);
        (FreezeGame.RoundParams memory got,) = game.getRound(id);
        assertFalse(got.replay);
    }

    function test_liveRoundRejectsFutureThaw() public {
        FreezeGame.RoundParams memory p = _replayParams();
        p.replay = false;
        p.freezeCutoff = p.commitDeadline;
        uint256 id = _create(p);
        vm.warp(T0 + 601);
        FreezeGame.FeedPoint memory t = _thaw();
        t.updatedAt = uint64(block.timestamp + 1);
        vm.prank(relayer);
        vm.expectRevert(FreezeGame.ThawFromFuture.selector);
        game.resolve(id, t, keccak256("t"));
    }

    function test_badParamsRejected() public {
        FreezeGame.RoundParams memory p = _replayParams();
        p.commitDeadline = T0;
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.BadParams.selector, "commitDeadline"));
        game.createRound(p);
        p = _replayParams();
        p.resolveDeadline = p.revealDeadline + 1;
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.BadParams.selector, "resolveDeadline"));
        game.createRound(p);
        p = _replayParams();
        p.freezeCutoff = ANCHOR_UPDATED;
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(FreezeGame.BadParams.selector, "freezeCutoff"));
        game.createRound(p);
        vm.prank(alice);
        vm.expectRevert(FreezeGame.NotRelayer.selector);
        game.createRound(_replayParams());
    }

    // ---------------------------------------------------------------- scoring

    function test_pointsFor() public view {
        (uint32 e, uint16 p) = game.pointsFor(217, 217);
        assertEq(e, 0);
        assertEq(p, 1000);
        (e, p) = game.pointsFor(-500, 217);
        assertEq(e, 717);
        assertEq(p, 283);
        (e, p) = game.pointsFor(5000, -5000);
        assertEq(e, 10000);
        assertEq(p, 0);
    }

    function testFuzz_pointsMonotonic(int32 a, int32 b, int32 actual) public view {
        a = int32(bound(a, -5000, 5000));
        b = int32(bound(b, -5000, 5000));
        actual = int32(bound(actual, -10000, 10000));
        (uint32 ea, uint16 pa) = game.pointsFor(a, actual);
        (uint32 eb, uint16 pb) = game.pointsFor(b, actual);
        if (ea < eb) assertGe(pa, pb);
        assertLe(pa, 1000);
    }

    function test_actualBpsNegativeTruncatesTowardZero() public {
        FreezeGame.RoundParams memory p = _replayParams();
        uint256 id = _create(p);
        vm.warp(T0 + 601);
        FreezeGame.FeedPoint memory t = _thaw();
        t.answer = ANCHOR_ANSWER - 1; // tiny drop -> -0.000x bps -> 0
        vm.prank(relayer);
        game.resolve(id, t, keccak256("t"));
        (, FreezeGame.RoundState memory s) = game.getRound(id);
        assertEq(s.actualBps, 0);
    }
}
