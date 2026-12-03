const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');

const base = 'http://localhost:3100';
let server;

before(async () => {
  server = spawn('node', ['server.js'], { env: { ...process.env, PORT: '3100' }, stdio: 'inherit' });
  for (let i = 0; i < 40; i++) {
    try { await fetch(base); return; } catch { await new Promise(r => setTimeout(r, 250)); }
  }
  throw new Error('Server did not start');
});

after(() => server.kill());

const form = (body) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body,
  redirect: 'manual'
});

test('home page loads', async () => {
  assert.strictEqual((await fetch(base + '/')).status, 200);
});

test('login page loads', async () => {
  assert.strictEqual((await fetch(base + '/login')).status, 200);
});

test('admin dashboard redirects when logged out', async () => {
  const res = await fetch(base + '/admin/dashboard', { redirect: 'manual' });
  assert.strictEqual(res.status, 302);
});

test('wrong password is rejected', async () => {
  const res = await fetch(base + '/login', form('email=admin@example.com&password=wrong'));
  assert.strictEqual(res.status, 401);
});

test('admin login goes to admin dashboard', async () => {
  const res = await fetch(base + '/login', form('email=admin@example.com&password=Admin123!'));
  assert.strictEqual(res.status, 302);
  assert.strictEqual(res.headers.get('location'), '/admin/dashboard');
});

test('player login goes to user dashboard', async () => {
  const res = await fetch(base + '/login', form('email=user@example.com&password=User123!'));
  assert.strictEqual(res.status, 302);
  assert.strictEqual(res.headers.get('location'), '/user/dashboard');
});
