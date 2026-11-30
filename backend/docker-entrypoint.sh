#!/bin/sh
# Wait for PostgreSQL, apply migrations, then start the given command.
set -e

attempt=1
max_attempts=15
until alembic upgrade head; do
  if [ "$attempt" -ge "$max_attempts" ]; then
    echo "Database is not reachable after $max_attempts attempts; giving up." >&2
    exit 1
  fi
  echo "Database not ready (attempt $attempt/$max_attempts); retrying in 2s..." >&2
  attempt=$((attempt + 1))
  sleep 2
done

exec "$@"
