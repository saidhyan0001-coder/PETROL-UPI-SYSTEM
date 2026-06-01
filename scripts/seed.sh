#!/usr/bin/env bash
set -e
if [ -z "$DATABASE_URL" ]; then
  echo "Please set DATABASE_URL environment variable"
  exit 1
fi
echo "Seeding database..."
psql "$DATABASE_URL" -f db/schema.sql
echo "Done."
