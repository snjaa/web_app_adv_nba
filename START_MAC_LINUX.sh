#!/usr/bin/env sh
cd "$(dirname "$0")" || exit 1
printf '%s\n' 'COURTSIDE IQ http://localhost:3000'
node server.js
