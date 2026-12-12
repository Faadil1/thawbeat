// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title The Freeze: sealed predictions of where a frozen tokenized-stock price feed will thaw.
/// @notice A stake-free commit-reveal game. No token, no funds, no transfers.
///
/// Trust model (disclosed, not hidden):
///  - The source price feed (Chainlink "Coinbase <TICKER>" total-return feed) lives on Base
///    mainnet. This contract runs on Base Sepolia and cannot read mainnet. A single relayer
///    (immutable, set at deployment) copies mainnet feed rounds into this contract.
///  - The relayer CAN lie about a round's numbers, and it CAN withhold settlement (the round then
///    expires). Given the anchor it published, it CANNOT choose which round settles a game:
///    resolution must be exactly the round after the frozen anchor round (anchor.roundId + 1).
///    It has no discretionary cancel, and it cannot open two live games on the same anchor.
///  - Historical replay rounds never touch player stats, so replays can't inflate any record.
///    Every relayed field (chain id, feed, round id, answer, decimals, timestamps, mainnet block)
///    is stored and emitted so anyone can check it with getRoundData on Base mainnet.
///  - This is not trustless cross-chain verification.
contract FreezeGame {
    // ------------------------------------------------------------------ types

    enum Status {
        None,
        Open,
        Resolved,
        Cancelled
    }

    enum CancelReason {
        None,
        /// The first post-anchor round was published at or before the freeze cutoff, so
        /// predictions sealed up to the commit deadline could have seen the thaw.
        ThawedBeforeCommitClose,
        /// No valid resolution evidence arrived before the resolve deadline.
        /// (Also covers a source-feed phase change, where anchor.roundId + 1 never exists.)
        NoResolutionEvidence
    }

    /// A single Chainlink round as read on the source chain.
    struct FeedPoint {
        uint80 roundId;
        int256 answer;
        uint64 startedAt;
        uint64 updatedAt;
        uint64 sourceBlock; // source-chain block at which the relayer read the round
    }

    /// Parameters fixed when a round is created. Never modified afterwards.
    struct RoundParams {
        uint64 sourceChainId;
        address sourceFeed;
        uint8 decimals;
        bytes16 symbol; // e.g. "NVDAc"
        bool replay; // true = historical replay of a past freeze, clearly not live
        FeedPoint anchor; // last round before the freeze
        bytes32 anchorEvidenceHash; // keccak256 of the relayer's raw evidence file
        uint64 commitDeadline; // last second (this chain) at which a prediction can be sealed
        uint64 revealDeadline; // last second at which a sealed prediction can be opened
        uint64 resolveDeadline; // last second at which the relayer can deliver the thaw
        uint64 freezeCutoff; // source-chain time; the thaw must be published strictly after it
    }

    struct RoundState {
        Status status;
        CancelReason cancelReason;
        int32 actualBps; // (thaw - anchor) / anchor in basis points, truncated toward zero
        uint32 commits;
        uint32 reveals;
        FeedPoint thaw;
        bytes32 thawEvidenceHash;
    }

    struct Entry {
        bytes32 commitment;
        int32 predictionBps;
        bool revealed;
        bool scored;
        uint16 points;
    }

    struct PlayerStats {
        uint32 sealedCount;
        uint32 revealed;
        uint32 scored;
        uint32 bullseyes;
        uint64 totalPoints;
    }

    // ------------------------------------------------------------- constants

    bytes32 public constant COMMIT_DOMAIN = keccak256("TheFreeze.Commit.v1");
    int32 public constant MAX_PREDICTION_BPS = 5000; // +/- 50%
    uint16 public constant MAX_POINTS = 1000; // exact guess
    uint32 public constant BULLSEYE_BPS = 25; // within 0.25%
    int256 public constant MAX_ANSWER = int256(1) << 128; // keeps bps arithmetic far from overflow

    // ----------------------------------------------------------------- state

    address public immutable relayer;
    uint256 public roundCount;

    mapping(uint256 => RoundParams) private _params;
    mapping(uint256 => RoundState) private _state;
    mapping(uint256 => mapping(address => Entry)) private _entries;
    /// Live (non-replay) player record. Replay rounds never write here.
    mapping(address => PlayerStats) public stats;
    /// keccak256(sourceChainId, sourceFeed, anchor.roundId) => live game id; one live game per freeze.
    mapping(bytes32 => uint256) public liveGameForAnchor;

    // ---------------------------------------------------------------- events

    event RoundCreated(
        uint256 indexed gameRoundId,
        bytes16 symbol,
        bool replay,
        uint64 sourceChainId,
        address sourceFeed,
        uint8 decimals,
        uint80 anchorRoundId,
        int256 anchorAnswer,
        uint64 anchorUpdatedAt,
        uint64 anchorSourceBlock,
        bytes32 anchorEvidenceHash,
        uint64 commitDeadline,
        uint64 revealDeadline,
        uint64 resolveDeadline,
        uint64 freezeCutoff
    );
    event Sealed(uint256 indexed gameRoundId, address indexed player, bytes32 commitment);
    event Revealed(uint256 indexed gameRoundId, address indexed player, int32 predictionBps);
    event Resolved(
        uint256 indexed gameRoundId,
        uint80 thawRoundId,
        int256 thawAnswer,
        uint64 thawStartedAt,
        uint64 thawUpdatedAt,
        uint64 thawSourceBlock,
        bytes32 thawEvidenceHash,
        int32 actualBps
    );
    event Cancelled(uint256 indexed gameRoundId, CancelReason reason);
    event Scored(uint256 indexed gameRoundId, address indexed player, int32 predictionBps, uint32 errorBps, uint16 points);

    // ---------------------------------------------------------------- errors

    error NotRelayer();
    error BadParams(string why);
    error UnknownRound();
    error WrongStatus(Status status);
    error CommitClosed();
    error AlreadySealed();
    error EmptyCommitment();
    error RevealNotOpen();
    error RevealClosed();
    error NotSealed();
    error AlreadyRevealed();
    error PredictionOutOfRange();
    error CommitmentMismatch();
    error ResolveNotOpen();
    error ResolveClosed();
    error NotFirstPostFreezeRound(uint80 expected, uint80 got);
    error ThawNotAfterAnchor();
    error ThawFromFuture();
    error BadAnswer();
    error NotRevealed();
    error AlreadyScored();
    error NotExpired();

    constructor(address relayer_) {
        if (relayer_ == address(0)) revert BadParams("relayer");
        relayer = relayer_;
    }

    modifier onlyRelayer() {
        if (msg.sender != relayer) revert NotRelayer();
        _;
    }

    // ------------------------------------------------------------ round setup

    function createRound(RoundParams calldata p) external onlyRelayer returns (uint256 id) {
        if (p.sourceChainId == 0) revert BadParams("sourceChainId");
        if (p.sourceFeed == address(0)) revert BadParams("sourceFeed");
        if (p.symbol == bytes16(0)) revert BadParams("symbol");
        if (p.anchor.answer <= 0 || p.anchor.answer > MAX_ANSWER) revert BadParams("anchorAnswer");
        if (p.anchor.sourceBlock == 0) revert BadParams("anchorSourceBlock");
        if (uint64(p.anchor.roundId) == 0 || uint64(p.anchor.roundId) == type(uint64).max) {
            revert BadParams("anchorRoundId");
        }
        if (p.anchor.updatedAt == 0 || p.anchor.updatedAt < p.anchor.startedAt) revert BadParams("anchorTime");
        if (p.anchorEvidenceHash == bytes32(0)) revert BadParams("anchorEvidence");
        if (p.commitDeadline <= block.timestamp) revert BadParams("commitDeadline");
        if (p.revealDeadline <= p.commitDeadline) revert BadParams("revealDeadline");
        if (p.resolveDeadline <= p.commitDeadline || p.resolveDeadline > p.revealDeadline) {
            revert BadParams("resolveDeadline");
        }
        if (p.freezeCutoff <= p.anchor.updatedAt) revert BadParams("freezeCutoff");
        if (!p.replay) {
            // Live rounds: the source and this chain share wall-clock time, so the freeze cutoff
            // IS the commit deadline. A thaw published before it cancels the round.
            if (p.freezeCutoff != p.commitDeadline) revert BadParams("liveCutoff");
            if (p.anchor.updatedAt > block.timestamp) revert BadParams("anchorFuture");
        } else {
            // Replays are history: the whole freeze window must already be in the past.
            if (p.freezeCutoff > block.timestamp) revert BadParams("replayNotHistorical");
        }

        id = ++roundCount;
        if (!p.replay) {
            bytes32 key = keccak256(abi.encode(p.sourceChainId, p.sourceFeed, p.anchor.roundId));
            if (liveGameForAnchor[key] != 0) revert BadParams("anchorAlreadyUsed");
            liveGameForAnchor[key] = id;
        }
        _params[id] = p;
        _state[id].status = Status.Open;

        emit RoundCreated(
            id,
            p.symbol,
            p.replay,
            p.sourceChainId,
            p.sourceFeed,
            p.decimals,
            p.anchor.roundId,
            p.anchor.answer,
            p.anchor.updatedAt,
            p.anchor.sourceBlock,
            p.anchorEvidenceHash,
            p.commitDeadline,
            p.revealDeadline,
            p.resolveDeadline,
            p.freezeCutoff
        );
    }

    // ------------------------------------------------------------ play

    /// @notice The exact commitment a player must seal. Bound to this chain, this contract,
    /// the game round and the player, so it cannot be replayed elsewhere or copied by others.
    function commitmentFor(uint256 id, address player, int32 predictionBps, bytes32 salt)
        public
        view
        returns (bytes32)
    {
        return keccak256(abi.encode(COMMIT_DOMAIN, block.chainid, address(this), id, player, predictionBps, salt));
    }

    function seal(uint256 id, bytes32 commitment) external {
        RoundParams storage p = _round(id);
        RoundState storage s = _state[id];
        if (s.status != Status.Open) revert WrongStatus(s.status);
        if (block.timestamp > p.commitDeadline) revert CommitClosed();
        if (commitment == bytes32(0)) revert EmptyCommitment();
        Entry storage e = _entries[id][msg.sender];
        if (e.commitment != bytes32(0)) revert AlreadySealed();
        e.commitment = commitment;
        s.commits += 1;
        if (!p.replay) stats[msg.sender].sealedCount += 1;
        emit Sealed(id, msg.sender, commitment);
    }

    function reveal(uint256 id, int32 predictionBps, bytes32 salt) external {
        RoundParams storage p = _round(id);
        RoundState storage s = _state[id];
        if (s.status == Status.Cancelled) revert WrongStatus(s.status);
        if (block.timestamp <= p.commitDeadline) revert RevealNotOpen();
        if (block.timestamp > p.revealDeadline) revert RevealClosed();
        Entry storage e = _entries[id][msg.sender];
        if (e.commitment == bytes32(0)) revert NotSealed();
        if (e.revealed) revert AlreadyRevealed();
        if (predictionBps > MAX_PREDICTION_BPS || predictionBps < -MAX_PREDICTION_BPS) revert PredictionOutOfRange();
        if (commitmentFor(id, msg.sender, predictionBps, salt) != e.commitment) revert CommitmentMismatch();
        e.revealed = true;
        e.predictionBps = predictionBps;
        s.reveals += 1;
        if (!p.replay) stats[msg.sender].revealed += 1;
        emit Revealed(id, msg.sender, predictionBps);
        if (s.status == Status.Resolved) _score(id, msg.sender);
    }

    /// @notice Anyone can trigger scoring of a revealed entry once the round is resolved.
    function score(uint256 id, address player) external {
        _round(id);
        if (_state[id].status != Status.Resolved) revert WrongStatus(_state[id].status);
        _score(id, player);
    }

    // ------------------------------------------------------------ resolution

    /// @notice Deliver the first post-freeze round. The round id is not a free choice:
    /// it must equal anchor.roundId + 1. If that round was published at or before the
    /// freeze cutoff, the game is cancelled instead of resolved.
    function resolve(uint256 id, FeedPoint calldata thaw, bytes32 thawEvidenceHash) external onlyRelayer {
        RoundParams storage p = _round(id);
        RoundState storage s = _state[id];
        if (s.status != Status.Open) revert WrongStatus(s.status);
        if (block.timestamp <= p.commitDeadline) revert ResolveNotOpen();
        if (block.timestamp > p.resolveDeadline) revert ResolveClosed();
        uint80 expected = p.anchor.roundId + 1;
        if (thaw.roundId != expected) revert NotFirstPostFreezeRound(expected, thaw.roundId);
        if (thaw.updatedAt <= p.anchor.updatedAt) revert ThawNotAfterAnchor();
        if (thaw.answer <= 0 || thaw.answer > MAX_ANSWER) revert BadAnswer();
        if (thaw.startedAt > thaw.updatedAt) revert BadParams("thawTime");
        if (thaw.sourceBlock < p.anchor.sourceBlock) revert BadParams("thawSourceBlock");
        if (thawEvidenceHash == bytes32(0)) revert BadParams("thawEvidence");
        if (thaw.updatedAt > block.timestamp) revert ThawFromFuture();

        s.thaw = thaw;
        s.thawEvidenceHash = thawEvidenceHash;

        if (thaw.updatedAt <= p.freezeCutoff) {
            s.status = Status.Cancelled;
            s.cancelReason = CancelReason.ThawedBeforeCommitClose;
            emit Cancelled(id, CancelReason.ThawedBeforeCommitClose);
            return;
        }

        // Both answers are in (0, 2^128], so this cannot overflow int256.
        int256 move = ((thaw.answer - p.anchor.answer) * 10_000) / p.anchor.answer; // truncates toward zero
        if (move > type(int32).max || move < type(int32).min) revert BadParams("moveOutOfRange");
        int32 actual = int32(move);
        s.actualBps = actual;
        s.status = Status.Resolved;
        emit Resolved(
            id, thaw.roundId, thaw.answer, thaw.startedAt, thaw.updatedAt, thaw.sourceBlock, thawEvidenceHash, actual
        );
    }

    /// @notice Anyone can cancel a round whose resolution evidence never arrived in time.
    function expire(uint256 id) external {
        RoundParams storage p = _round(id);
        RoundState storage s = _state[id];
        if (s.status != Status.Open) revert WrongStatus(s.status);
        if (block.timestamp <= p.resolveDeadline) revert NotExpired();
        s.status = Status.Cancelled;
        s.cancelReason = CancelReason.NoResolutionEvidence;
        emit Cancelled(id, CancelReason.NoResolutionEvidence);
    }

    // ------------------------------------------------------------ views

    function getRound(uint256 id) external view returns (RoundParams memory, RoundState memory) {
        _round(id);
        return (_params[id], _state[id]);
    }

    function getEntry(uint256 id, address player) external view returns (Entry memory) {
        return _entries[id][player];
    }

    /// @notice Deterministic score: 1000 points for an exact call, minus one point per basis
    /// point of error, floored at zero (any miss of 10% or more scores zero).
    function pointsFor(int32 predictionBps, int32 actualBps) public pure returns (uint32 errorBps, uint16 points) {
        int256 diff = int256(predictionBps) - int256(actualBps);
        errorBps = uint32(uint256(diff < 0 ? -diff : diff));
        points = errorBps >= MAX_POINTS ? 0 : uint16(MAX_POINTS - errorBps);
    }

    // ------------------------------------------------------------ internal

    function _round(uint256 id) private view returns (RoundParams storage p) {
        if (id == 0 || id > roundCount) revert UnknownRound();
        return _params[id];
    }

    function _score(uint256 id, address player) private {
        Entry storage e = _entries[id][player];
        if (!e.revealed) revert NotRevealed();
        if (e.scored) revert AlreadyScored();
        (uint32 err, uint16 pts) = pointsFor(e.predictionBps, _state[id].actualBps);
        e.scored = true;
        e.points = pts;
        emit Scored(id, player, e.predictionBps, err, pts);
        if (_params[id].replay) return;
        PlayerStats storage st = stats[player];
        st.scored += 1;
        st.totalPoints += pts;
        if (err <= BULLSEYE_BPS) st.bullseyes += 1;
    }
}
