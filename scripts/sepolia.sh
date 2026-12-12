#!/usr/bin/env bash
# Base Sepolia runbook for The Freeze. Test ETH only. Every step prints what it will send and
# stops on anything unexpected. Needs an owner-created Foundry keystore; never touches raw keys.
#
#   export ETH_KEYSTORE_ACCOUNT=freeze-relayer      # created by the owner: cast wallet import freeze-relayer --interactive
#   export ETH_PASSWORD=/path/to/password-file      # owner-readable file; never printed
#   scripts/sepolia.sh preflight                    # read-only checks
#   scripts/sepolia.sh deploy                       # deploy FreezeGame (writes deployments/base-sepolia.env)
#   scripts/sepolia.sh live                         # create the live NVDA round from evidence/live/nvda-anchor-2514.json
#   scripts/sepolia.sh replay-demo                  # create + settle the labelled historical replay round (builder demo seal)
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd); cd "$ROOT"
export SEPOLIA_RPC_URL=${SEPOLIA_RPC_URL:-https://sepolia.base.org}
DEP=${DEP:-deployments/base-sepolia.env}; mkdir -p "$(dirname "$DEP")"
LIVE_ANCHOR=evidence/live/nvda-anchor-2514.json
REPLAY_ANCHOR=evidence/replay/nvda-2026-12-04-anchor.json
REPLAY_THAW=evidence/replay/nvda-2026-12-04-thaw.json
# Live round schedule (UTC). Sealing must close by Sun 18:00 ET = 2026-12-13 23:00 UTC (relay enforces it).
LIVE_COMMIT=1797202740    # 2026-12-13 22:59:00 UTC (Sun 17:59 ET); also the freeze cutoff
LIVE_RESOLVE=1797289200   # 2026-12-14 23:00:00 UTC: a day of margin after the expected Mon 01:00 UTC thaw
LIVE_REVEAL=1797382800    # 2026-12-16 01:00:00 UTC

die() { echo "STOP: $*" >&2; exit 1; }
[ -n "${ETH_KEYSTORE_ACCOUNT:-}${ETH_KEYSTORE:-}" ] || die "set ETH_KEYSTORE_ACCOUNT (owner-created keystore)"
[ -f "${ETH_PASSWORD:-/nonexistent}" ] || die "set ETH_PASSWORD to the password FILE path"
KS_ARGS=(); [ -n "${ETH_KEYSTORE_ACCOUNT:-}" ] && KS_ARGS=(--account "$ETH_KEYSTORE_ACCOUNT") || KS_ARGS=(--keystore "$ETH_KEYSTORE")
CHAIN=$(cast chain-id --rpc-url "$SEPOLIA_RPC_URL"); [ "$CHAIN" = 84532 ] || die "RPC chain id $CHAIN is not Base Sepolia (84532)"
ME=$(cast wallet address "${KS_ARGS[@]}" --password-file "$ETH_PASSWORD")
BAL=$(cast balance "$ME" --rpc-url "$SEPOLIA_RPC_URL")
echo "chain 84532 (Base Sepolia) · signer $ME · balance $(cast from-wei "$BAL") test ETH"
[ "$BAL" != 0 ] || die "signer has no Base Sepolia test ETH"
NOW=$(cast block latest -f timestamp --rpc-url "$SEPOLIA_RPC_URL")
load() { [ -f "$DEP" ] || die "no $DEP: run deploy first"; . "$DEP"; export FREEZE_GAME; }
confirm_receipt() { local st; st=$(cast receipt "$1" status --rpc-url "$SEPOLIA_RPC_URL"); [[ "$st" == 1* || "$st" == true || "$st" == *success* ]] || die "tx $1 status $st"; }

case "${1:-}" in
preflight)
  echo "now $NOW ($(date -u -d @$NOW))"; [ "$NOW" -lt "$LIVE_COMMIT" ] || die "live commit deadline already passed"
  python3 -I relay/relay.py status NVDAc | python3 -I -c "import json,sys;d=json.load(sys.stdin);print('mainnet NVDA:',d['state'],'latest round',d['latestRound']['roundId'],'next exists',d['nextRoundExists'])"
  echo "anchor evidence keccak256 $(python3 -I -c "import sys;sys.path.insert(0,'relay');import relay;print(relay.evidence_hash('$LIVE_ANCHOR'))")"; echo "preflight ok" ;;
deploy)
  [ ! -f "$DEP" ] || die "$DEP exists; refusing to deploy twice"
  cd contracts
  OUT=$(forge script script/Deploy.s.sol --rpc-url "$SEPOLIA_RPC_URL" "${KS_ARGS[@]}" --password-file "$ETH_PASSWORD" --sender "$ME" --broadcast 2>&1) || { echo "$OUT" | tail -20; die "deploy failed"; }
  cd ..
  GAME=$(echo "$OUT" | awk '/FreezeGame/{print $2}' | tail -1)
  TX=$(python3 -I -c "import json;d=json.load(open('contracts/broadcast/Deploy.s.sol/84532/run-latest.json'));print(d['transactions'][0]['hash'])")
  BLK=$(cast receipt "$TX" blockNumber --rpc-url "$SEPOLIA_RPC_URL")
  [ "$(cast call "$GAME" 'relayer()(address)' --rpc-url "$SEPOLIA_RPC_URL")" = "$ME" ] || die "relayer mismatch"
  printf 'FREEZE_GAME=%s\nDEPLOY_TX=%s\nDEPLOY_BLOCK=%s\nRELAYER=%s\n' "$GAME" "$TX" "$BLK" "$ME" > "$DEP"
  cat "$DEP" ;;
live)
  load; [ "$NOW" -lt "$LIVE_COMMIT" ] || die "live commit deadline passed"
  python3 -I relay/relay.py create "$LIVE_ANCHOR" --commit-deadline $LIVE_COMMIT --resolve-deadline $LIVE_RESOLVE --reveal-deadline $LIVE_REVEAL
  python3 -I relay/relay.py create "$LIVE_ANCHOR" --commit-deadline $LIVE_COMMIT --resolve-deadline $LIVE_RESOLVE --reveal-deadline $LIVE_REVEAL --send | tee /dev/stderr | awk '/sent tx/{print "LIVE_CREATE_TX="$3}' >> "$DEP"
  echo "LIVE_ROUND=$(cast call "$FREEZE_GAME" 'roundCount()(uint256)' --rpc-url "$SEPOLIA_RPC_URL")" >> "$DEP"; cat "$DEP" ;;
replay-demo)
  load
  CUT=$(( $(python3 -I -c "import json;print(json.load(open('$REPLAY_ANCHOR'))['anchorRound']['updatedAt'])") + 86400 ))
  CD=$((NOW+180)); RS=$((NOW+3600)); RV=$((NOW+30*86400))
  python3 -I relay/relay.py create "$REPLAY_ANCHOR" --replay --freeze-cutoff $CUT --commit-deadline $CD --resolve-deadline $RS --reveal-deadline $RV --send | tee /dev/stderr | awk '/sent tx/{print "REPLAY_CREATE_TX="$3}' >> "$DEP"
  ID=$(cast call "$FREEZE_GAME" 'roundCount()(uint256)' --rpc-url "$SEPOLIA_RPC_URL"); echo "REPLAY_ROUND=$ID" >> "$DEP"
  # Builder-owned demonstration seal (+2.00%) from the relayer wallet; labelled as a demo wallet in the UI.
  SALT=0x$(openssl rand -hex 32); BPS=200
  C=$(cast call "$FREEZE_GAME" 'commitmentFor(uint256,address,int32,bytes32)(bytes32)' "$ID" "$ME" $BPS "$SALT" --rpc-url "$SEPOLIA_RPC_URL")
  printf '{"round":%s,"player":"%s","bps":%s,"salt":"%s"}\n' "$ID" "$ME" $BPS "$SALT" > "$(dirname "$DEP")/replay-demo-seal.local.json"  # gitignored
  TX=$(cast send "$FREEZE_GAME" 'seal(uint256,bytes32)' "$ID" "$C" "${KS_ARGS[@]}" --password-file "$ETH_PASSWORD" --rpc-url "$SEPOLIA_RPC_URL" --json | python3 -I -c "import json,sys;print(json.load(sys.stdin)['transactionHash'])")
  confirm_receipt "$TX"; echo "REPLAY_DEMO_SEAL_TX=$TX" >> "$DEP"
  echo "waiting for the commit deadline ($CD)…"
  while [ "$(cast block latest -f timestamp --rpc-url "$SEPOLIA_RPC_URL")" -le "$CD" ]; do sleep 10; done
  python3 -I relay/relay.py resolve "$ID" "$REPLAY_THAW" --send | tee /dev/stderr | awk '/sent tx/{print "REPLAY_RESOLVE_TX="$3}' >> "$DEP"
  TX=$(cast send "$FREEZE_GAME" 'reveal(uint256,int32,bytes32)' "$ID" $BPS "$SALT" "${KS_ARGS[@]}" --password-file "$ETH_PASSWORD" --rpc-url "$SEPOLIA_RPC_URL" --json | python3 -I -c "import json,sys;print(json.load(sys.stdin)['transactionHash'])")
  confirm_receipt "$TX"; echo "REPLAY_DEMO_REVEAL_TX=$TX" >> "$DEP"
  echo "entry: $(cast call "$FREEZE_GAME" 'getEntry(uint256,address)((bytes32,int32,bool,bool,uint16))' "$ID" "$ME" --rpc-url "$SEPOLIA_RPC_URL")"; cat "$DEP" ;;
*) die "usage: $0 preflight|deploy|live|replay-demo" ;;
esac
