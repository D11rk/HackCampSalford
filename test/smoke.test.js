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
  for (const p of ['/admin/dashboard', '/admin/users', '/admin/teams', '/admin/teams/1', '/admin/locations', '/admin/dips',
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

const postJson = (cookie, url, data) =>
  fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(data) }).then((r) => r.json());

test('a solo dip is allowed but flagged', async () => {
  const cookie = await login('user@example.com', 'User123!');
  const checkin = await postJson(cookie, '/user/locations/2/checkin', { lat: 51.5101, lng: -0.134 });
  assert.strictEqual(checkin.ok, true);
  assert.strictEqual(checkin.solo, true);
  const right = checkin.question.options.find((o) => o.text === 'Piano');
  const dip = await postJson(cookie, '/user/locations/2/answer', { answer_id: right.id });
  assert.strictEqual(dip.ok, true);
  assert.strictEqual(dip.solo, true);
});

test('a location without a puzzle is a plain dip', async () => {
  const cookie = await login('user@example.com', 'User123!');
  const checkin = await postJson(cookie, '/user/locations/3/checkin', { lat: 51.5068, lng: -0.1235 });
  assert.strictEqual(checkin.state, 'dip');
  const dip = await postJson(cookie, '/user/locations/3/answer', {});
  assert.strictEqual(dip.ok, true);
  assert.strictEqual(dip.puzzle, false);
  assert.ok(dip.points > 0);
});

test('20 m away is outside the default 15 m radius', async () => {
  const cookie = await login('user@example.com', 'User123!');
  const admin = await login('admin@example.com', 'Admin123!');
  await fetch(base + '/admin/locations', { ...form('name=Radius%20Test&latitude=51.6&longitude=-0.2&is_active=1'), headers: { ...form('').headers, cookie: admin } });
  const page = await (await fetch(base + '/admin/locations', { headers: { cookie: admin } })).text();
  const id = [...page.matchAll(/\/admin\/locations\/(\d+)\/edit/g)].pop()[1];
  const far = await postJson(cookie, `/user/locations/${id}/checkin`, { lat: 51.60018, lng: -0.2 });
  assert.strictEqual(far.state, 'too_far');
  const near = await postJson(cookie, `/user/locations/${id}/checkin`, { lat: 51.6001, lng: -0.2 });
  assert.strictEqual(near.ok, true);
});

test('a player without a team can choose one', async () => {
  const admin = await login('admin@example.com', 'Admin123!');
  await fetch(base + '/admin/users', {
    ...form('username=newbie&email=newbie%40example.com&password=Password1&role=user'),
    headers: { ...form('').headers, cookie: admin }
  });
  const cookie = await login('newbie@example.com', 'Password1');
  let page = await (await fetch(base + '/user/dashboard', { headers: { cookie } })).text();
  assert.match(page, /Which team are you competing with/);
  await fetch(base + '/user/team', { ...form('team_id=1'), headers: { ...form('').headers, cookie } });
  page = await (await fetch(base + '/user/dashboard', { headers: { cookie } })).text();
  assert.match(page, /Team Alpha/);
  assert.doesNotMatch(page, /Which team are you competing with/);
});

test('players can complete the event at their home base', async () => {
  const cookie = await login('user@example.com', 'User123!');
  const far = await postJson(cookie, '/user/finish', { lat: 51.52, lng: -0.12 });
  assert.strictEqual(far.ok, false);
  const done = await postJson(cookie, '/user/finish', { lat: 51.5074, lng: -0.1278 });
  assert.strictEqual(done.ok, true);
});

test('live location is only shared while the challenge runs', async () => {
  const admin = await login('admin@example.com', 'Admin123!');
  const user = await login('newbie@example.com', 'Password1');
  // Team Alpha already finished in an earlier test, so use the other team (switching is allowed before the start)
  await fetch(base + '/user/team', { ...form('team_id=2'), headers: { ...form('').headers, cookie: user } });
  // Timer not started: phone position is not stored
  let r = await postJson(user, '/user/location', { lat: 51.5075, lng: -0.128, accuracy: 8 });
  assert.strictEqual(r.sharing, false);

  await fetch(base + '/admin/event/start', { ...form('minutes=30'), headers: { ...form('').headers, cookie: admin } });
  r = await postJson(user, '/user/location', { lat: 51.5075, lng: -0.128, accuracy: 8 });
  assert.strictEqual(r.sharing, true);
  const live = await (await fetch(base + '/admin/api/live', { headers: { cookie: admin } })).json();
  assert.ok(live.players.some((p) => p.username === 'newbie' && p.accuracy_m === 8));

  // Stopping the challenge wipes positions
  await fetch(base + '/admin/event/stop', { ...form(''), headers: { ...form('').headers, cookie: admin } });
  const after = await (await fetch(base + '/admin/api/live', { headers: { cookie: admin } })).json();
  assert.strictEqual(after.players.length, 0);
});

test('players cannot read everyone\'s live positions', async () => {
  const user = await login('newbie@example.com', 'Password1');
  const res = await fetch(base + '/admin/api/live', { headers: { cookie: user }, redirect: 'manual' });
  assert.strictEqual(res.status, 403);
});

// A page can return 200 while its <script> is broken (map, pop-ups and timer all stop working).
// Parse every inline script on every page to catch that.
test('inline scripts on every page are valid JavaScript', async () => {
  const admin = await login('admin@example.com', 'Admin123!');
  const user = await login('newbie@example.com', 'Password1');
  const pages = [
    [null, '/'], [null, '/login'], [null, '/event-rules'], [user, '/user/dashboard'],
    ...['/admin/dashboard', '/admin/users', '/admin/teams', '/admin/teams/1', '/admin/locations', '/admin/locations/1/edit',
      '/admin/questions', '/admin/questions/new', '/admin/homebases', '/admin/dips', '/admin/rankings', '/admin/reports'].map((p) => [admin, p])
  ];
  for (const [cookie, p] of pages) {
    const html = await (await fetch(base + p, { headers: cookie ? { cookie } : {} })).text();
    const scripts = [...html.matchAll(/<script(?![^>]*(?:src=|application\/json))[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    scripts.forEach((s, i) => assert.doesNotThrow(() => new Function(s), `${p} script #${i}`));
  }
});
