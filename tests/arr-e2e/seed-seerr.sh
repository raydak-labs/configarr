#!/bin/sh
# Start Seerr and seed the admin user its API key acts as.
#
# Seerr answers /settings/* with 403 until its setup wizard has created user id 1, and
# configarr does not run the wizard. Seerr runs its migrations before it listens, so once
# /api/v1/status answers the `user` table is final; the admin row is then inserted once
# (`insert or ignore`) and the script keeps waiting on Seerr. On a kept volume the row
# already exists and nothing changes.
# This couples the e2e stack to Seerr's internal schema; see tests/arr-e2e/README.md.
set -eu

if [ "$#" -eq 0 ]; then set -- node dist/index.js; fi

"$@" &
app=$!
trap 'kill -TERM "$app" 2>/dev/null' TERM INT

# node:sqlite needs no extra package; the image ships no sqlite3 CLI.
node --no-warnings -e '
const { DatabaseSync } = require("node:sqlite");
const deadline = Date.now() + 120_000;
const listening = () => fetch("http://127.0.0.1:5055/api/v1/status").then((res) => res.ok, () => false);
const seed = () => {
  const db = new DatabaseSync("/app/config/db/db.sqlite3");
  try {
    db.exec("pragma busy_timeout = 5000");
    db.prepare("insert or ignore into user (id, email, username, permissions, userType, avatar) values (1, ?, ?, 2, 2, ?)").run(
      "admin@e2e.local",
      "admin",
      "",
    );
  } finally {
    db.close();
  }
};
const tick = async () => {
  if (await listening()) {
    seed();
    console.log("seed-seerr: admin user present");
    return;
  }
  if (Date.now() > deadline) {
    console.error("seed-seerr: timed out waiting for Seerr to listen");
    process.exit(1);
  }
  setTimeout(tick, 500);
};
tick();
' || kill -TERM "$app"

# `wait` returns early when the trap fires, so wait again until Seerr itself has exited.
set +e
while :; do
  wait "$app"
  code=$?
  kill -0 "$app" 2>/dev/null || exit "$code"
done
