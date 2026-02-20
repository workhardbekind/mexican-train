#!/bin/sh
set -e

# When the ./data volume is mounted from the host it arrives owned by root.
# Fix ownership so appuser can read/write the SQLite database, then drop
# privileges and hand off to the real command.
chown -R appuser:nodejs /app/data

exec su-exec appuser "$@"
