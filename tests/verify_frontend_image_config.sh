#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
image="vaults-frontend-build-config-test"
api_url="https://vaults-build-config-test.invalid"

docker build \
  --network host \
  --build-arg "VITE_AUTH_SERVICE_BACKEND_URL=${api_url}" \
  --tag "${image}" \
  "${repo_root}/frontend"

docker run --rm --entrypoint sh "${image}" \
  -c 'grep -R -F -q "$1" /usr/share/nginx/html/assets' \
  sh "${api_url}"
