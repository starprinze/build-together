#!/usr/bin/env bash
# Builds a throwaway LOCAL Postgres database from the repository migrations and runs the
# SQL tests in scripts/test/db/tests against it. It refuses to run against a remote host,
# so it can never touch the live Sportlified backend.
#
# Requires a local PostgreSQL server (version 15 or newer) and a superuser connection.
# Example:  PGHOST=/tmp PGPORT=54329 PGUSER=postgres scripts/test/run-db-tests.sh
set -euo pipefail

HOST="${PGHOST:-localhost}"
case "$HOST" in
  localhost|127.0.0.1|::1|/*) ;;
  *) echo "Refusing to run: PGHOST must be a local server (got '$HOST')." >&2; exit 2 ;;
esac

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DB="${TEST_DB:-sportlified_dbtest}"
PSQL=(psql -X -q -v ON_ERROR_STOP=1)

dropdb --if-exists "$DB"
createdb "$DB"
trap 'dropdb --if-exists "$DB" >/dev/null 2>&1 || true' EXIT

"${PSQL[@]}" -d "$DB" -f "$ROOT/scripts/test/db/00_supabase_stubs.sql" >/dev/null
for f in "$ROOT"/supabase/migrations/*.sql "$ROOT"/drizzle/migrations/*.sql; do
  "${PSQL[@]}" -d "$DB" -f "$f" >/dev/null
done
echo "Applied all migrations to $DB"

status=0
for t in "$ROOT"/scripts/test/db/tests/*.sql; do
  echo "== $(basename "$t")"
  out="$("${PSQL[@]}" -d "$DB" -f "$t" 2>&1)" || status=1
  printf '%s\n' "$out" | grep -E "NOTICE:  (ok|FAILED)|ERROR|TEST FAILED" | sed 's/^psql:[^ ]* //' || true
  if printf '%s\n' "$out" | grep -qE "FAILED|ERROR"; then status=1; fi
done
[ "$status" -eq 0 ] && echo "ALL DB TESTS PASSED" || echo "DB TESTS FAILED"
exit $status
