#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

if [[ ! -x client/node_modules/.bin/vite ]]; then
    npm ci --prefix client
fi

npm run build --prefix client
dotnet run --project server -- --init-db
exec dotnet run --no-build --project server -- "$@"
