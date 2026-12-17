#!/usr/bin/env bash
# Playwright checks; CI runs this on every PR after npm ci and browser install.
set -euo pipefail
cd "$(dirname "$0")/.."
npm test
