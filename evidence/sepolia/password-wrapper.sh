#!/usr/bin/env bash
# Wrapper for ~/src/the-freeze/scripts/sepolia.sh (unchanged). Base Sepolia test wallet only.
# Password: typed hidden from the terminal, held only in a 0600 file inside a private /dev/shm dir,
# removed on exit, failure or interruption. Never printed, logged or passed on a command line.
set +x; set +v
set -euo pipefail
umask 077

REPO="$HOME/src/the-freeze"
ACCOUNT=freeze-relayer
EXPECT_SIGNER=0x6B07B966647A32e90deDa848f474f185135Cc052
RPC=https://sepolia.base.org
LOG=/tmp/claude-1000/s/995628276750/scratchpad/freeze-sepolia-run.log   # step output only; no password

SECRET_DIR=""
cleanup() {
  if [ -n "$SECRET_DIR" ] && [ -d "$SECRET_DIR" ]; then
    [ -f "$SECRET_DIR/pw" ] && { command -v shred >/dev/null && shred -u "$SECRET_DIR/pw" 2>/dev/null || rm -f "$SECRET_DIR/pw"; }
    rm -rf "$SECRET_DIR"
  fi
  unset ETH_PASSWORD PW || true
}
trap cleanup EXIT
trap 'echo; echo "STOP: interrupted" >&2; exit 130' INT TERM HUP

die() { echo "STOP: $*" >&2; exit 1; }
lc() { printf '%s' "$1" | tr 'A-F' 'a-f'; }

[ -t 0 ] || die "run this from an interactive terminal"
[ -d /dev/shm ] || die "/dev/shm not available"
[ "$(cast chain-id --rpc-url "$RPC")" = 84532 ] || die "RPC is not Base Sepolia (84532)"

SECRET_DIR=$(mktemp -d /dev/shm/freeze.XXXXXXXX)
chmod 700 "$SECRET_DIR"
IFS= read -rs -p "Keystore password for $ACCOUNT (hidden): " PW </dev/tty; echo
printf '%s' "$PW" > "$SECRET_DIR/pw"      # printf is a bash builtin: no argv exposure
unset PW
chmod 600 "$SECRET_DIR/pw"
[ "$(stat -c %a "$SECRET_DIR/pw")" = 600 ] || die "password file mode is not 600"

SIGNER=$(cast wallet address --account "$ACCOUNT" --password-file "$SECRET_DIR/pw") || die "could not unlock keystore"
[ "$(lc "$SIGNER")" = "$(lc "$EXPECT_SIGNER")" ] || die "signer $SIGNER != expected $EXPECT_SIGNER"
echo "OK chain 84532 · signer $SIGNER"

export ETH_KEYSTORE_ACCOUNT="$ACCOUNT" ETH_PASSWORD="$SECRET_DIR/pw" SEPOLIA_RPC_URL="$RPC"
cd "$REPO"
: > "$LOG"
for step in preflight deploy live replay-demo; do
  [ "$(cast chain-id --rpc-url "$RPC")" = 84532 ] || die "chain changed before $step"
  echo "=== $step ===" | tee -a "$LOG"
  scripts/sepolia.sh "$step" 2>&1 | tee -a "$LOG"
  [ "${PIPESTATUS[0]}" = 0 ] || die "$step failed (see $LOG)"
done
echo "=== all four steps completed; deployments/base-sepolia.env written ===" | tee -a "$LOG"
