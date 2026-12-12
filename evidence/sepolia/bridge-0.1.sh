#!/usr/bin/env bash
# Bridge exactly 0.1 test ETH: Ethereum Sepolia -> Base Sepolia via the official L1StandardBridge.
# Refuses to sign unless every reviewed parameter matches. Password is typed interactively by cast.
set -euo pipefail
RPC=https://ethereum-sepolia-rpc.publicnode.com
EXPECT_CHAIN=11155111
EXPECT_FROM=0x6B07B966647A32e90deDa848f474f185135Cc052
BRIDGE=0xfd0Bf71F60660E2f608ed56e1659C450eB113120
VALUE_WEI=100000000000000000   # 0.1 ETH exactly
MIN_GAS=200000
GAS_LIMIT=800000

die(){ echo "STOP: $*" >&2; exit 1; }
lc(){ echo "$1" | tr 'A-F' 'a-f'; }

[ "$(cast chain-id --rpc-url "$RPC")" = "$EXPECT_CHAIN" ] || die "chain id is not $EXPECT_CHAIN"
[ "$(lc "$(cast call "$BRIDGE" 'otherBridge()(address)' --rpc-url "$RPC")")" = "0x4200000000000000000000000000000000000010" ] || die "bridge pairing mismatch"
[ "$(cast call "$BRIDGE" 'paused()(bool)' --rpc-url "$RPC")" = "false" ] || die "bridge paused"

echo "Unlock keystore to confirm its address (password prompt 1 of 2):"
ADDR=$(cast wallet address --account freeze-relayer)
[ "$(lc "$ADDR")" = "$(lc "$EXPECT_FROM")" ] || die "keystore address $ADDR != $EXPECT_FROM"
echo "OK  chain $EXPECT_CHAIN | from $ADDR | to $BRIDGE | value $VALUE_WEI wei (0.1 ETH) | depositETH($MIN_GAS, 0x)"

echo "Signing (password prompt 2 of 2):"
cast send "$BRIDGE" 'depositETH(uint32,bytes)' "$MIN_GAS" 0x \
  --value "$VALUE_WEI" --gas-limit "$GAS_LIMIT" \
  --chain "$EXPECT_CHAIN" --rpc-url "$RPC" \
  --account freeze-relayer
