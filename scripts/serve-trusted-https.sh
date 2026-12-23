#!/usr/bin/env bash
set -euo pipefail

# Starts B Wellness Coach over HTTPS ONLY with a user-provided CA-trusted certificate
# and private key (e.g., from a trusted local CA or corporate/reverse-proxy cert).
# This script intentionally refuses to generate self-signed certificates or bypass
# browser TLS security warnings.

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

CERT_FILE="${TLS_CERT:-}"
KEY_FILE="${TLS_KEY:-}"
PORT="${PORT:-8443}"
HOST="${HOST:-0.0.0.0}"

if [ -z "$CERT_FILE" ] || [ -z "$KEY_FILE" ]; then
  echo "Error: Provide CA-trusted certificate paths via TLS_CERT and TLS_KEY." >&2
  echo "Example: TLS_CERT=/path/to/fullchain.pem TLS_KEY=/path/to/privkey.pem bash scripts/serve-trusted-https.sh" >&2
  echo "For zero-warning local testing without TLS certs, run: node server.mjs (http://localhost:8443)" >&2
  exit 1
fi

if [ ! -f "$CERT_FILE" ] || [ ! -f "$KEY_FILE" ]; then
  echo "Error: TLS_CERT or TLS_KEY file does not exist." >&2
  exit 1
fi

export HOST
exec node "$ROOT_DIR/server.mjs" --port "$PORT" --tls-cert "$CERT_FILE" --tls-key "$KEY_FILE"
