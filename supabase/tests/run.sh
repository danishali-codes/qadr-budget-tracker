#!/usr/bin/env bash
# Runs the household RLS checks against a throwaway local Postgres database.
# Uses the standard PGHOST / PGPORT / PGUSER variables, for example:
#   PGHOST=localhost PGUSER=postgres supabase/tests/run.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mig="$here/../migrations"
db="qadr_rls_test_$$"
log="$(mktemp)"
psql -d postgres -q -c "create database $db" >/dev/null
trap 'psql -d postgres -q -c "drop database if exists $db" >/dev/null' EXIT
run() { psql -d "$db" -q -v ON_ERROR_STOP=1 -f "$1" >/dev/null 2>"$log" || { cat "$log"; exit 1; }; }
run "$here/supabase_stub.sql"
for f in "$mig"/2026120*.sql; do run "$f"; done
run "$here/household_roles.seed.sql"
for f in "$mig"/2026121*.sql; do run "$f"; done
psql -d "$db" -q -v ON_ERROR_STOP=1 -f "$here/household_roles.test.sql" 2>&1 | grep -E "ok:|FAILED|ERROR|PASSED"
