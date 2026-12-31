import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8');

test('mobile navigation keeps visual order aligned with keyboard order', () => {
  assert.match(app, /className="portal-nav[^"]*"/);
  assert.match(app, /className="portal-brand[^"]*"/);
  assert.match(app, /className="portal-nav-links[^"]*"/);
  assert.match(app, /className="portal-nav-actions[^"]*"/);
  assert.ok(app.indexOf('portal-brand') < app.indexOf('portal-nav-links'));
  assert.ok(app.indexOf('portal-nav-links') < app.indexOf('portal-nav-actions'));
  assert.match(css, /\.portal-nav-links\s*\{[^}]*display:\s*flex/s);
  assert.doesNotMatch(css, /\.portal-nav(?:-links|-actions)?[^{}]*\{[^}]*\border\s*:/s);
});

test('permission switch uses supported translation utilities for both states', () => {
  const page = readFileSync(new URL('./pages/AppManagment.jsx', import.meta.url), 'utf8');
  assert.ok(!page.includes('transtone'), 'unsupported translation utility in app controls');
  assert.match(page, /on \? "translate-x-5" : "translate-x-1"/);
});
