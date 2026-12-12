#!/usr/bin/env bash
# Local anvil stand-in for Base Sepolia (chain id 84532) used only for browser tests. Public anvil dev keys only.
set -euo pipefail
ROOT=~/src/the-freeze; B=$(dirname "$0"); W=$B/work; rm -rf $W; mkdir -p $W
anvil --chain-id 84532 --port 8547 --silent > $W/anvil.log 2>&1 & echo $! > $W/anvil.pid
for i in $(seq 1 50); do cast chain-id --rpc-url http://127.0.0.1:8547 >/dev/null 2>&1 && break; sleep 0.2; done
export SEPOLIA_RPC_URL=http://127.0.0.1:8547
DEV0=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
DEV1=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
cast wallet import relayer --private-key $DEV0 --keystore-dir $W --unsafe-password local >/dev/null; echo local > $W/pw
export ETH_KEYSTORE=$W/relayer ETH_PASSWORD=$W/pw
cd $ROOT/contracts
GAME=$(forge script script/Deploy.s.sol --rpc-url $SEPOLIA_RPC_URL --keystore $ETH_KEYSTORE --password local --broadcast 2>&1 | awk '/FreezeGame/{print $2}' | tail -1)
export FREEZE_GAME=$GAME; echo "GAME=$GAME" > $W/env
cd $ROOT
NOW=$(cast block latest -f timestamp --rpc-url $SEPOLIA_RPC_URL)
# round 1: live NVDA round from the real anchor evidence; sealing open for 1 hour
python3 -I relay/relay.py create evidence/live/nvda-anchor-2514.json --commit-deadline $((NOW+3600)) --resolve-deadline $((NOW+7200)) --reveal-deadline $((NOW+10800)) --send
# round 2: labelled historical replay, sealed by dev1, resolved, revealed
CUT=$(( $(python3 -c "import json;print(json.load(open('evidence/replay/nvda-2026-12-04-anchor.json'))['anchorRound']['updatedAt'])") + 86400 ))
python3 -I relay/relay.py create evidence/replay/nvda-2026-12-04-anchor.json --replay --freeze-cutoff $CUT --commit-deadline $((NOW+30)) --resolve-deadline $((NOW+60)) --reveal-deadline $((NOW+90000)) --send
P1=$(cast wallet address $DEV1); SALT=0x$(openssl rand -hex 32)
C=$(cast call $GAME 'commitmentFor(uint256,address,int32,bytes32)(bytes32)' 2 $P1 200 $SALT --rpc-url $SEPOLIA_RPC_URL)
cast send $GAME 'seal(uint256,bytes32)' 2 $C --private-key $DEV1 --rpc-url $SEPOLIA_RPC_URL >/dev/null
cast rpc evm_increaseTime 31 --rpc-url $SEPOLIA_RPC_URL >/dev/null; cast rpc evm_mine --rpc-url $SEPOLIA_RPC_URL >/dev/null
python3 -I relay/relay.py resolve 2 evidence/replay/nvda-2026-12-04-thaw.json --send
cast send $GAME 'reveal(uint256,int32,bytes32)' 2 200 $SALT --private-key $DEV1 --rpc-url $SEPOLIA_RPC_URL >/dev/null
echo "DEMO=$P1" >> $W/env; cat $W/env
cast call $GAME 'getRound(uint256)' 1 --rpc-url $SEPOLIA_RPC_URL >/dev/null && echo "round1 ok"
