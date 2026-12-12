#!/usr/bin/env bash
# Local rehearsal of the full replay lifecycle on anvil (chain id 84532, no real network).
# Uses anvil's publicly known dev accounts only. Exits non-zero on any failure.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=$(mktemp -d)
anvil --chain-id 84532 --port 8546 --silent & ANVIL=$!
trap 'kill $ANVIL 2>/dev/null; rm -rf "$WORK"' EXIT
for i in $(seq 1 50); do cast chain-id --rpc-url http://127.0.0.1:8546 >/dev/null 2>&1 && break; sleep 0.2; done
export SEPOLIA_RPC_URL=http://127.0.0.1:8546
DEV0=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80   # anvil dev account 0 (public)
DEV1=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d   # anvil dev account 1 (public)
cast wallet import relayer --private-key $DEV0 --keystore-dir "$WORK" --unsafe-password local >/dev/null
echo local > "$WORK/pw"
export ETH_KEYSTORE="$WORK/relayer" ETH_PASSWORD="$WORK/pw"
cd "$ROOT/contracts"
GAME=$(forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL --keystore "$ETH_KEYSTORE" --password local --broadcast 2>&1 | awk '/FreezeGame/{print $2}' | tail -1)
export FREEZE_GAME=$GAME; echo "deployed $GAME"
NOW=$(cast block latest -f timestamp --rpc-url $SEPOLIA_RPC_URL)
CD=$((NOW+60)); RS=$((NOW+120)); RV=$((NOW+180))
CUT=$(( $(python3 -c "import json;print(json.load(open('$ROOT/evidence/replay/nvda-2026-12-04-anchor.json'))['anchorRound']['updatedAt'])") + 86400 ))
cd "$ROOT"
python3 -I relay/relay.py create evidence/replay/nvda-2026-12-04-anchor.json --replay --freeze-cutoff $CUT \
  --commit-deadline $CD --reveal-deadline $RV --resolve-deadline $RS --send
PLAYER=$(cast wallet address $DEV1)
SALT=0x$(openssl rand -hex 32)
C=$(cast call $GAME 'commitmentFor(uint256,address,int32,bytes32)(bytes32)' 1 $PLAYER 200 $SALT --rpc-url $SEPOLIA_RPC_URL)
cast send $GAME 'seal(uint256,bytes32)' 1 $C --private-key $DEV1 --rpc-url $SEPOLIA_RPC_URL >/dev/null; echo "sealed $C"
cast rpc evm_increaseTime 61 --rpc-url $SEPOLIA_RPC_URL >/dev/null; cast rpc evm_mine --rpc-url $SEPOLIA_RPC_URL >/dev/null
python3 -I relay/relay.py resolve 1 evidence/replay/nvda-2026-12-04-thaw.json --send
cast send $GAME 'reveal(uint256,int32,bytes32)' 1 200 $SALT --private-key $DEV1 --rpc-url $SEPOLIA_RPC_URL >/dev/null
ENTRY=$(cast call $GAME 'getEntry(uint256,address)((bytes32,int32,bool,bool,uint16))' 1 $PLAYER --rpc-url $SEPOLIA_RPC_URL)
echo "entry $ENTRY"
echo "$ENTRY" | grep -q ', 200, true, true, 983)' && echo "E2E PASS: actual +217bps, guess +200bps, 983 points"
