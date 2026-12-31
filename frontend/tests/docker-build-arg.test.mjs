import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const dockerfile = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
const workflow = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
const api = readFileSync(new URL('../src/services/api.jsx', import.meta.url), 'utf8');

test('the production build argument reaches the Vite API URL before the build', () => {
  assert.match(workflow, /VITE_AUTH_SERVICE_BACKEND_URL=\$\{\{ env\.VITE_AUTH_SERVICE_BACKEND_URL \}\}/);
  assert.match(api, /import\.meta\.env\.VITE_BACKEND_URL\b/);
  assert.match(dockerfile, /^ARG VITE_AUTH_SERVICE_BACKEND_URL$/m);
  assert.match(dockerfile, /^ENV VITE_BACKEND_URL=\$\{VITE_AUTH_SERVICE_BACKEND_URL\}$/m);
  assert.ok(dockerfile.indexOf('ENV VITE_BACKEND_URL=') < dockerfile.indexOf('RUN npm run lint && npm run build'));
});
