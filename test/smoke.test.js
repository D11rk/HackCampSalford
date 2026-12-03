const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const base = 'http://localhost:3100';
let server;

// Tests use their own throwaway database so they never touch db/dipping.db
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dip-test-'));

before(async () => {
  server = spawn('node', ['server.js'], {
    env: { ...process.env, PORT: '3100', DB_FILE: path.join(tmpDir, 'test.db') },
    stdio: 'inherit'
  });
  for (let i = 0; i < 40; i++) {
    try { await fetch(base); return; } catch { await new Promise(r => setTimeout(r, 250)); }
  }
  throw new Error('Server did not start');
});

after(() => {
  server.kill();
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
});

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

// Log in and return the session cookie
async function login(email, password) {
  const res = await fetch(base + '/login', form(`email=${encodeURIComponent(email)}&password=${encodeURIComponent(password)}`));
  return res.headers.get('set-cookie').split(';')[0];
}

test('every admin page loads for an admin', async () => {
  const cookie = await login('admin@example.com', 'Admin123!');
  for (const p of ['/admin/dashboard', '/admin/users', '/admin/teams', '/admin/teams/1', '/admin/locations',
    '/admin/questions', '/admin/questions/new', '/admin/homebases', '/admin/rankings', '/admin/reports']) {
    const res = await fetch(base + p, { headers: { cookie } });
    assert.strictEqual(res.status, 200, p);
  }
});

test('players cannot open admin pages', async () => {
  const cookie = await login('user@example.com', 'User123!');
  const res = await fetch(base + '/admin/teams', { headers: { cookie }, redirect: 'manual' });
  assert.strictEqual(res.status, 403);
});

test('admin can create a team', async () => {
  const cookie = await login('admin@example.com', 'Admin123!');
  const res = await fetch(base + '/admin/teams', { ...form('name=Team%20Test'), headers: { ...form('').headers, cookie } });
  assert.strictEqual(res.status, 200);
  assert.match(await res.text(), /Team Test/);
});

test('player check-in is refused when too far away', async () => {
  const cookie = await login('user@example.com', 'User123!');
  const res = await fetch(base + '/user/locations/1/checkin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify({ lat: 52, lng: 0 })
  });
  const body = await res.json();
  assert.strictEqual(body.state, 'too_far');
});

test('player can check in, answer and score', async () => {
  const cookie = await login('user@example.com', 'User123!');
  const post = (url, data) =>
    fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(data) }).then((r) => r.json());
  const checkin = await post('/user/locations/1/checkin', { lat: 51.5081, lng: -0.1281 });
  assert.strictEqual(checkin.ok, true);
  assert.ok(!JSON.stringify(checkin).includes('is_correct'), 'correct answer must not be sent to the browser');
  const right = checkin.question.options.find((o) => o.text === '4');
  const answer = await post('/user/locations/1/answer', { answer_id: right.id });
  assert.strictEqual(answer.correct, true);
  assert.strictEqual(answer.points, 10);
});

test('report downloads as CSV', async () => {
  const cookie = await login('admin@example.com', 'Admin123!');
  const res = await fetch(base + '/admin/reports/results?format=csv', { headers: { cookie } });
  assert.strictEqual(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/csv/);
  assert.match(await res.text(), /^rank,team/);
});
