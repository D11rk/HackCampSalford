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

// Fresh random logins for every test run (no real passwords are kept in the code)
const ADMIN_PW = 'Adm' + require('node:crypto').randomBytes(8).toString('hex');
const PLAYER_PW = 'Ply' + require('node:crypto').randomBytes(8).toString('hex');

before(async () => {
  server = spawn('node', ['server.js'], {
    env: { ...process.env, PORT: '3100', DB_FILE: path.join(tmpDir, 'test.db'), ADMIN_PASSWORD: ADMIN_PW, DEMO_PLAYER_PASSWORD: PLAYER_PW, SKIP_TEAM_SEED: '1' },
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
  const res = await fetch(base + '/login', form('email=admin@example.com&password=' + ADMIN_PW));
  assert.strictEqual(res.status, 302);
  assert.strictEqual(res.headers.get('location'), '/admin/dashboard');
});

test('player login goes to user dashboard', async () => {
  const res = await fetch(base + '/login', form('email=user@example.com&password=' + PLAYER_PW));
  assert.strictEqual(res.status, 302);
  assert.strictEqual(res.headers.get('location'), '/user/dashboard');
});

// Log in and return the session cookie
async function login(email, password) {
  const res = await fetch(base + '/login', form(`email=${encodeURIComponent(email)}&password=${encodeURIComponent(password)}`));
  return res.headers.get('set-cookie').split(';')[0];
}

test('every admin page loads for an admin', async () => {
  const cookie = await login('admin@example.com', ADMIN_PW);
  for (const p of ['/admin/dashboard', '/admin/users', '/admin/teams', '/admin/teams/1', '/admin/locations', '/admin/dips',
    '/admin/questions', '/admin/questions/new', '/admin/homebases', '/admin/rankings', '/admin/reports',
    '/admin/teams/1/progress']) {
    const res = await fetch(base + p, { headers: { cookie } });
    assert.strictEqual(res.status, 200, p);
  }
});

test('players cannot open admin pages', async () => {
  const cookie = await login('user@example.com', PLAYER_PW);
  const res = await fetch(base + '/admin/teams', { headers: { cookie }, redirect: 'manual' });
  assert.strictEqual(res.status, 403);
});

test('admin can create a team', async () => {
  const cookie = await login('admin@example.com', ADMIN_PW);
  const res = await fetch(base + '/admin/teams', { ...form('name=Team%20Test'), headers: { ...form('').headers, cookie } });
  assert.strictEqual(res.status, 200);
  assert.match(await res.text(), /Team Test/);
});

test('player check-in is refused when too far away', async () => {
  const cookie = await login('user@example.com', PLAYER_PW);
  const res = await fetch(base + '/user/locations/1/checkin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify({ lat: 52, lng: 0 })
  });
  const body = await res.json();
  assert.strictEqual(body.state, 'too_far');
});

test('register and forgot-password pages are gone', async () => {
  assert.strictEqual((await fetch(base + '/register')).status, 404);
  assert.strictEqual((await fetch(base + '/forgot-password')).status, 404);
});

test('player can check in and answer, without being told if it was right', async () => {
  const cookie = await login('user@example.com', PLAYER_PW);
  const post = (url, data) =>
    fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(data) }).then((r) => r.json());
  const checkin = await post('/user/locations/1/checkin', { lat: 51.5081, lng: -0.1281 });
  assert.strictEqual(checkin.ok, true);
  assert.ok(!JSON.stringify(checkin).includes('is_correct'), 'correct answer must not be sent to the browser');
  const right = checkin.question.options.find((o) => o.text === '4');
  const answer = await post('/user/locations/1/answer', { answer_id: right.id });
  assert.strictEqual(answer.ok, true);
  assert.strictEqual(answer.completed, true);
  assert.ok(!('correct' in answer) && !('points' in answer), 'right/wrong and points stay hidden from players');
});

test('report downloads as CSV', async () => {
  const cookie = await login('admin@example.com', ADMIN_PW);
  const res = await fetch(base + '/admin/reports/results?format=csv', { headers: { cookie } });
  assert.strictEqual(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/csv/);
  assert.match(await res.text(), /^rank,team/);
});

const NEWBIE_PW = 'MyOwnPass9';

const postJson = (cookie, url, data) =>
  fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(data) }).then((r) => r.json());

test('a solo dip is allowed but flagged', async () => {
  const cookie = await login('user@example.com', PLAYER_PW);
  const checkin = await postJson(cookie, '/user/locations/2/checkin', { lat: 51.5101, lng: -0.134 });
  assert.strictEqual(checkin.ok, true);
  assert.strictEqual(checkin.solo, true);
  const right = checkin.question.options.find((o) => o.text === 'Piano');
  const dip = await postJson(cookie, '/user/locations/2/answer', { answer_id: right.id });
  assert.strictEqual(dip.ok, true);
  assert.strictEqual(dip.solo, true);
});

test('a location without a puzzle is a plain dip', async () => {
  const cookie = await login('user@example.com', PLAYER_PW);
  const checkin = await postJson(cookie, '/user/locations/3/checkin', { lat: 51.5068, lng: -0.1235 });
  assert.strictEqual(checkin.state, 'dip');
  const dip = await postJson(cookie, '/user/locations/3/answer', {});
  assert.strictEqual(dip.ok, true);
  assert.strictEqual(dip.puzzle, false);
  assert.strictEqual(dip.completed, true);
});

test('scramble, order and code puzzles can be answered and never leak the answer', async () => {
  const cookie = await login('user@example.com', PLAYER_PW);
  const scramble = await postJson(cookie, '/user/locations/4/checkin', { lat: 51.5055, lng: -0.13 });
  assert.strictEqual(scramble.question.kind, 'scramble');
  assert.strictEqual(scramble.question.letters.length, 6);
  assert.notStrictEqual(scramble.question.letters.join(''), 'THAMES');
  assert.ok(!JSON.stringify(scramble).includes('THAMES'));
  let r = await postJson(cookie, '/user/locations/4/answer', { answer_text: 'THA' });
  assert.strictEqual(r.ok, false); // must use all the letters
  r = await postJson(cookie, '/user/locations/4/answer', { answer_text: 'THAMES' });
  assert.strictEqual(r.completed, true);

  const order = await postJson(cookie, '/user/locations/5/checkin', { lat: 51.5045, lng: -0.125 });
  assert.strictEqual(order.question.kind, 'order');
  assert.strictEqual(order.question.items.length, 4);
  const ids = order.question.items.map((i) => i.id).sort((a, b) => a - b).join(',');
  r = await postJson(cookie, '/user/locations/5/answer', { answer_order: ids });
  assert.strictEqual(r.completed, true);

  const code = await postJson(cookie, '/user/locations/6/checkin', { lat: 51.509, lng: -0.122 });
  assert.strictEqual(code.question.kind, 'code');
  assert.strictEqual(code.question.digits, 4);
  assert.ok(!JSON.stringify(code).includes('1666'));
  r = await postJson(cookie, '/user/locations/6/answer', { answer_text: '1666' });
  assert.strictEqual(r.completed, true);
});

test('the server marks every puzzle type right or wrong (for the organiser only)', () => {
  // Load the puzzle checker against its own throwaway database
  process.env.DB_FILE = path.join(tmpDir, 'unit.db');
  const { checkAnswer } = require('../lib/puzzles');
  const db = require('../db/database');
  const q = (n) => db.prepare("SELECT q.* FROM questions q JOIN dip_locations l ON l.id = q.dip_location_id WHERE l.name = ?").get('Sample Location ' + n);
  const answers = (id) => db.prepare('SELECT id, answer_text, is_correct FROM answers WHERE question_id = ? ORDER BY id').all(id);

  const choice = q(1);
  const right = answers(choice.id).find((a) => a.is_correct);
  const wrong = answers(choice.id).find((a) => !a.is_correct);
  assert.strictEqual(checkAnswer(choice, { answer_id: right.id }).correct, true);
  assert.strictEqual(checkAnswer(choice, { answer_id: wrong.id }).correct, false);

  assert.strictEqual(checkAnswer(q(4), { answer_text: 'thames' }).correct, true);
  assert.strictEqual(checkAnswer(q(4), { answer_text: 'SHAMET' }).correct, false);

  const items = answers(q(5).id).map((a) => a.id);
  assert.strictEqual(checkAnswer(q(5), { answer_order: items.join(',') }).correct, true);
  assert.strictEqual(checkAnswer(q(5), { answer_order: [...items].reverse().join(',') }).correct, false);
  assert.ok(checkAnswer(q(5), { answer_order: items.slice(1).join(',') }).error);

  assert.strictEqual(checkAnswer(q(6), { answer_text: '1666' }).correct, true);
  assert.strictEqual(checkAnswer(q(6), { answer_text: '1667' }).correct, false);
  assert.ok(checkAnswer(q(6), { answer_text: '16' }).error);
});

test('a location can only have one puzzle, and can get one while it is being added', async () => {
  const admin = await login('admin@example.com', ADMIN_PW);
  const headers = { ...form('').headers, cookie: admin };
  const dup = await fetch(base + '/admin/questions', {
    ...form('dip_location_id=1&kind=text&question_text=Again%3F&points=5&correct_answer=yes'), headers
  });
  assert.match(await dup.text(), /already has a puzzle/);

  await fetch(base + '/admin/locations', {
    ...form('name=Lock%20Spot&latitude=51.61&longitude=-0.21&is_active=1&add_puzzle=1&kind=code&question_text=Open%20the%20lock&points=5&code=4321'),
    headers
  });
  const list = await (await fetch(base + '/admin/questions', { headers: { cookie: admin } })).text();
  assert.match(list, /Open the lock/);
});

// Read the website's own database (to find ids)
const siteDb = () => new (require('node:sqlite').DatabaseSync)(path.join(tmpDir, 'test.db'));

test('questions can wait in the bank and be picked when making a location', async () => {
  const admin = await login('admin@example.com', ADMIN_PW);
  const headers = { ...form('').headers, cookie: admin };
  await fetch(base + '/admin/questions', { ...form('dip_location_id=&kind=text&question_text=Bank%20riddle&points=5&correct_answer=echo'), headers });
  const list = await (await fetch(base + '/admin/questions', { headers: { cookie: admin } })).text();
  assert.match(list, /In the bank/);
  const qid = siteDb().prepare("SELECT id, dip_location_id FROM questions WHERE question_text = 'Bank riddle'").get();
  assert.strictEqual(qid.dip_location_id, null);

  // The Add location form offers it, and picking it gives the new location that question
  assert.match(await (await fetch(base + '/admin/locations', { headers: { cookie: admin } })).text(), /Bank riddle/);
  await fetch(base + '/admin/locations', { ...form('name=Bank%20Spot&latitude=51.62&longitude=-0.22&is_active=1&question_id=' + qid.id), headers });
  const used = siteDb().prepare('SELECT l.name FROM questions q JOIN dip_locations l ON l.id = q.dip_location_id WHERE q.id = ?').get(qid.id);
  assert.strictEqual(used.name, 'Bank Spot');

  // A question can only be used at one location
  const again = await fetch(base + '/admin/locations', { ...form('name=Other%20Spot&latitude=51.63&longitude=-0.23&is_active=1&question_id=' + qid.id), headers });
  assert.match(await again.text(), /already used at another location/);
});

test('20 m away is outside the default 15 m radius', async () => {
  const cookie = await login('user@example.com', PLAYER_PW);
  const admin = await login('admin@example.com', ADMIN_PW);
  await fetch(base + '/admin/locations', { ...form('name=Radius%20Test&latitude=51.6&longitude=-0.2&is_active=1'), headers: { ...form('').headers, cookie: admin } });
  const page = await (await fetch(base + '/admin/locations', { headers: { cookie: admin } })).text();
  const id = [...page.matchAll(/\/admin\/locations\/(\d+)\/edit/g)].pop()[1];
  const far = await postJson(cookie, `/user/locations/${id}/checkin`, { lat: 51.60018, lng: -0.2 });
  assert.strictEqual(far.state, 'too_far');
  const near = await postJson(cookie, `/user/locations/${id}/checkin`, { lat: 51.6001, lng: -0.2 });
  assert.strictEqual(near.ok, true);
});

test('only the organiser can put a player in a team', async () => {
  const admin = await login('admin@example.com', ADMIN_PW);
  await fetch(base + '/admin/users', {
    ...form('username=newbie&email=newbie%40example.com&password=Password1&role=user'),
    headers: { ...form('').headers, cookie: admin }
  });
  // Password1 was a temporary password from the admin: the player must choose their own first
  const first = await fetch(base + '/login', form('email=newbie%40example.com&password=Password1'));
  assert.strictEqual(first.headers.get('location'), '/account/password');
  const cookie = first.headers.get('set-cookie').split(';')[0];
  const blocked = await fetch(base + '/user/dashboard', { headers: { cookie }, redirect: 'manual' });
  assert.strictEqual(blocked.headers.get('location'), '/account/password');
  const bad = await fetch(base + '/account/password', { ...form('current=wrong&password=MyOwnPass9&confirm=MyOwnPass9'), headers: { ...form('').headers, cookie } });
  assert.match(await bad.text(), /alert/);
  const changed = await fetch(base + '/account/password', {
    ...form('current=Password1&password=' + NEWBIE_PW + '&confirm=' + NEWBIE_PW), headers: { ...form('').headers, cookie }
  });
  assert.strictEqual(changed.status, 302);
  assert.strictEqual((await fetch(base + '/login', form('email=newbie%40example.com&password=Password1'))).status, 401);
  // After that, players can still change their own password whenever they like
  assert.strictEqual((await fetch(base + '/account/password', { headers: { cookie } })).status, 200);
  const changeTo = (from, to) => fetch(base + '/account/password', {
    ...form('current=' + from + '&password=' + to + '&confirm=' + to), headers: { ...form('').headers, cookie }
  });
  const again = await changeTo(NEWBIE_PW, 'Another123');
  assert.match(await again.text(), /Your password has been changed/);
  assert.strictEqual((await fetch(base + '/login', form('email=newbie%40example.com&password=Another123'))).status, 302);
  assert.strictEqual((await changeTo('wrong-one', 'Third4567')).status, 400); // must know the current one
  await changeTo('Another123', NEWBIE_PW); // back to the password the later tests use
  const adminCookie = await login('admin@example.com', ADMIN_PW);
  assert.strictEqual((await fetch(base + '/account/password', { headers: { cookie: adminCookie } })).status, 200);

  let page = await (await fetch(base + '/user/dashboard', { headers: { cookie } })).text();
  assert.match(page, /not in a team yet/);
  assert.doesNotMatch(page, /action="\/user\/team"/);
  // Players can't pick or switch teams themselves
  const tried = await fetch(base + '/user/team', { ...form('team_id=1'), headers: { ...form('').headers, cookie }, redirect: 'manual' });
  assert.strictEqual(tried.status, 404);
  const newbieId = siteDb().prepare("SELECT id FROM users WHERE email = 'newbie@example.com'").get().id;
  await fetch(base + '/admin/teams/1/members', { ...form('user_id=' + newbieId), headers: { ...form('').headers, cookie: adminCookie } });
  page = await (await fetch(base + '/user/dashboard', { headers: { cookie } })).text();
  assert.match(page, /Team Alpha/);
  assert.match(page, /Ask the organiser to move you/);
  assert.doesNotMatch(page, /not in a team yet|Wrong team\?/);
});

test('a team only sees its own locations and must do all of them before finishing', async () => {
  const cookie = await login('user@example.com', PLAYER_PW);
  const admin = await login('admin@example.com', ADMIN_PW);
  const blocked = await postJson(cookie, '/user/finish', { lat: 51.5074, lng: -0.1278 });
  assert.strictEqual(blocked.ok, false);
  assert.match(blocked.message, /still has [0-9]+ dipping location/);
  let page = await (await fetch(base + '/user/dashboard', { headers: { cookie } })).text();
  assert.match(page, /Unlocks when your team has done all/);

  // Give every location Team Alpha (team 1) hasn't dipped to Team Test (team 2) only
  const db = siteDb();
  const left = db.prepare('SELECT * FROM dip_locations l WHERE NOT EXISTS (SELECT 1 FROM dips d WHERE d.dip_location_id = l.id AND d.team_id = 1)').all();
  assert.ok(left.length > 0);
  for (const l of left) {
    const q = db.prepare('SELECT id FROM questions WHERE dip_location_id = ?').get(l.id);
    const body = `name=${encodeURIComponent(l.name)}&latitude=${l.latitude}&longitude=${l.longitude}&radius_m=${l.radius_m}&is_active=1&team_ids=2&question_id=${q ? q.id : ''}`;
    const r = await fetch(base + '/admin/locations/' + l.id, { ...form(body), headers: { ...form('').headers, cookie: admin } });
    assert.strictEqual(r.status, 200);
  }
  assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM location_teams WHERE team_id = 2').get().c, left.length);

  // Team Alpha no longer sees or can dip them
  page = await (await fetch(base + '/user/dashboard', { headers: { cookie } })).text();
  assert.doesNotMatch(page, new RegExp(left[0].name));
  const hidden = await fetch(base + `/user/locations/${left[0].id}/checkin`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify({ lat: left[0].latitude, lng: left[0].longitude })
  });
  assert.strictEqual(hidden.status, 404);
  assert.match(page, /All locations done/);

  // All of its own locations are done, so now it can finish at its home base
  const far = await postJson(cookie, '/user/finish', { lat: 51.52, lng: -0.12 });
  assert.strictEqual(far.ok, false);
  const done = await postJson(cookie, '/user/finish', { lat: 51.5074, lng: -0.1278 });
  assert.strictEqual(done.ok, true);

  // The player is told the event is complete, and so is the organiser (Team Alpha is the only team with players)
  page = await (await fetch(base + '/user/dashboard', { headers: { cookie } })).text();
  assert.match(page, /Event completed! Team Alpha finished at/);
  assert.match(page, /the whole event is complete/);
  assert.match(page, /Your team completed the event here at/);
  assert.doesNotMatch(page, /When every location is done, return to/);
  const dash = await (await fetch(base + '/admin/dashboard', { headers: { cookie: admin } })).text();
  assert.match(dash, /Event completed: every team has finished \(1 of 1\)/);
  assert.match(dash, /All teams finished/);
});

test('live location is only shared while the challenge runs', async () => {
  const admin = await login('admin@example.com', ADMIN_PW);
  const user = await login('newbie@example.com', NEWBIE_PW);
  // Team Alpha already finished in an earlier test, so the organiser moves this player to the other team
  const newbieId = siteDb().prepare("SELECT id FROM users WHERE email = 'newbie@example.com'").get().id;
  await fetch(base + '/admin/teams/2/members', { ...form('user_id=' + newbieId), headers: { ...form('').headers, cookie: admin } });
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
  const user = await login('newbie@example.com', NEWBIE_PW);
  const res = await fetch(base + '/admin/api/live', { headers: { cookie: user }, redirect: 'manual' });
  assert.strictEqual(res.status, 403);
});

test('when the challenge ends, results are saved as a past match and progress resets', async () => {
  const admin = await login('admin@example.com', ADMIN_PW);
  const get = async (p) => (await fetch(base + p, { headers: { cookie: admin } })).text();
  // The challenge was stopped in an earlier test, so Team Alpha's dips are now a past match
  const teams = await get('/admin/teams');
  assert.match(teams, /progress has been reset to 0/);
  assert.doesNotMatch(teams, /[1-9]\d* \/ \d+ dips/);

  // Rankings default to the past match just after it ends, and the details page shows the answers
  const rankings = await get('/admin/rankings');
  assert.match(rankings, /past match/);
  assert.match(rankings, /Team Alpha/);
  const matchId = rankings.match(/option value="(\d+)" selected/)[1];
  const details = await get('/admin/teams/1/progress?match=' + matchId);
  assert.match(details, /Sample Location 1/);
  assert.match(details, /how many sides does a square have/);
  assert.match(details, /Correct/);
  assert.match(details, /Finished/);

  // Players see that the event has ended, with their team's saved result
  const player = await login('user@example.com', PLAYER_PW);
  const ended = await (await fetch(base + '/user/dashboard', { headers: { cookie: player } })).text();
  assert.match(ended, /The event has ended/);
  assert.match(ended, /Team Alpha completed the event at/);
  assert.match(await get('/admin/dashboard'), /The event has ended/);

  // The live view is empty, and the past match can still be downloaded
  assert.match(await get('/admin/teams/1/progress?match=live'), /No dips yet in the live match/);
  const csv = await get('/admin/reports/answers?format=csv&match=' + matchId);
  assert.match(csv, /THAMES/);
});

test('a fresh clone gets an admin and 4 teams x 3 players, and fresh-start makes new ones', () => {
  const { execFileSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(tmpDir, 'clone-'));
  const env = { ...process.env, DB_FILE: path.join(dir, 'dipping.db'), LOGINS_FILE: path.join(dir, 'logins.txt') };
  delete env.ADMIN_PASSWORD; delete env.DEMO_PLAYER_PASSWORD; delete env.SKIP_TEAM_SEED; delete env.NODE_ENV;
  const firstStart = "require('./db/database'); require('./lib/setup').ensurePeople()";
  execFileSync('node', ['-e', firstStart], { env, encoding: 'utf8' });
  const first = fs.readFileSync(env.LOGINS_FILE, 'utf8');
  assert.strictEqual((first.match(/password: /g) || []).length, 13); // admin + 12 players
  for (const t of ['Team Red', 'Team Blue', 'Team Green', 'Team Yellow']) assert.match(first, new RegExp(t));
  assert.match(first, /admin@example\.com/);

  const out = execFileSync('node', ['scripts/fresh-start.js'], { env, encoding: 'utf8' });
  assert.match(out, /Backup saved/);
  assert.ok(fs.readdirSync(dir).some((f) => f.startsWith('dipping.db-backup-')));
  const second = fs.readFileSync(env.LOGINS_FILE, 'utf8');
  assert.strictEqual((second.match(/password: /g) || []).length, 13);
  const pw = (txt) => txt.match(/admin@example\.com\s+password: (\S+)/)[1];
  assert.notStrictEqual(pw(first), pw(second), 'the admin gets a new password');
  // Locations and questions are kept
  const count = execFileSync('node', ['-e', "const db=require('./db/database');console.log(db.prepare('SELECT COUNT(*) c FROM dip_locations').get().c, db.prepare('SELECT COUNT(*) c FROM users').get().c)"], { env, encoding: 'utf8' }).trim();
  assert.strictEqual(count, '6 13');
});

// A page can return 200 while its <script> is broken (map, pop-ups and timer all stop working).
// Parse every inline script on every page to catch that.
test('inline scripts on every page are valid JavaScript', async () => {
  const admin = await login('admin@example.com', ADMIN_PW);
  const user = await login('newbie@example.com', NEWBIE_PW);
  const pages = [
    [null, '/'], [null, '/login'], [null, '/event-rules'], [user, '/user/dashboard'],
    ...['/admin/dashboard', '/admin/users', '/admin/teams', '/admin/teams/1', '/admin/teams/1/progress', '/admin/locations', '/admin/locations/1/edit',
      '/admin/questions', '/admin/questions/new', '/admin/homebases', '/admin/dips', '/admin/rankings', '/admin/reports'].map((p) => [admin, p])
  ];
  for (const [cookie, p] of pages) {
    const html = await (await fetch(base + p, { headers: cookie ? { cookie } : {} })).text();
    const scripts = [...html.matchAll(/<script(?![^>]*(?:src=|application\/json))[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    scripts.forEach((s, i) => assert.doesNotThrow(() => new Function(s), `${p} script #${i}`));
  }
});

test('seed:teams makes 4 teams of 3 players with temporary passwords, kept out of git', () => {
  const { execFileSync } = require('node:child_process');
  const file = path.join(tmpDir, 'player-logins.txt'); // never touch the real file
  const env = { ...process.env, DB_FILE: path.join(tmpDir, 'seed.db'), LOGINS_FILE: file };
  const out = execFileSync('node', ['scripts/seed-teams.js'], { env, encoding: 'utf8' });
  assert.match(out, /12 player logins written/);
  assert.match(fs.readFileSync(file, 'utf8'), /yellow3@dipradius.test/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', '.gitignore'), 'utf8'), /^logins.txt$/m);
  // Running it again changes nothing
  assert.match(execFileSync('node', ['scripts/seed-teams.js'], { env, encoding: 'utf8' }), /already exist/);
});

test('admin quick setup makes 4 teams x 3 players and shows the logins once', async () => {
  const admin = await login('admin@example.com', ADMIN_PW);
  const headers = { ...form('').headers, cookie: admin };
  const res = await fetch(base + '/admin/teams/quick-setup', { ...form(''), headers });
  assert.strictEqual(res.headers.get('cache-control'), 'no-store');
  const html = await res.text();
  const slips = [...html.matchAll(/Email: <code>([^<]+)<\/code><\/span>\s*<span>Temporary password: <code>([^<]+)<\/code>/g)];
  assert.strictEqual(slips.length, 12);
  for (const t of ['Team Red', 'Team Blue', 'Team Green', 'Team Yellow']) assert.match(html, new RegExp(t));

  // A player can log in with the shown password, and must choose their own first
  const [, email, pw] = slips[0];
  const first = await fetch(base + '/login', form('email=' + encodeURIComponent(email) + '&password=' + encodeURIComponent(pw)));
  assert.strictEqual(first.headers.get('location'), '/account/password');

  // Pressing it again changes nothing
  const again = await (await fetch(base + '/admin/teams/quick-setup', { ...form(''), headers })).text();
  assert.match(again, /already exist/);
  // Players can't use it
  const player = await login('user@example.com', PLAYER_PW);
  const blocked = await fetch(base + '/admin/teams/quick-setup', { ...form(''), headers: { ...form('').headers, cookie: player }, redirect: 'manual' });
  assert.strictEqual(blocked.status, 403);
});

test('reset match lets every team dip again', async () => {
  const admin = await login('admin@example.com', ADMIN_PW);
  const res = await fetch(base + '/admin/match/reset', { ...form(''), headers: { ...form('').headers, cookie: admin } });
  assert.strictEqual(res.headers.get('location'), '/admin/dashboard?new_match=1');
  const user = await login('user@example.com', PLAYER_PW);
  const again = await postJson(user, '/user/locations/1/checkin', { lat: 51.5081, lng: -0.1281 });
  assert.strictEqual(again.ok, true, 'location 1 can be dipped again after the reset');
  const page = await (await fetch(base + '/user/dashboard', { headers: { cookie: user } })).text();
  assert.doesNotMatch(page, /has completed the event/);
});

test('the live site (production) starts completely empty apart from the organiser', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dip-live-'));
  const live = 'http://localhost:3101';
  const proc = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: '3101', NODE_ENV: 'production', SESSION_SECRET: 'test-secret', DB_FILE: path.join(dir, 'live.db'),
      LOGINS_FILE: path.join(dir, 'logins.txt'), ADMIN_EMAIL: 'boss@example.com', ADMIN_PASSWORD: ADMIN_PW, DEMO_PLAYER_PASSWORD: '', SKIP_TEAM_SEED: '' },
    stdio: 'ignore'
  });
  try {
    for (let i = 0; i < 40; i++) {
      try { await fetch(live); break; } catch { await new Promise((r) => setTimeout(r, 250)); }
    }
    const db = new (require('node:sqlite').DatabaseSync)(path.join(dir, 'live.db'));
    for (const t of ['homebases', 'dip_locations', 'questions', 'teams']) {
      assert.strictEqual(db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c, 0, t + ' should be empty');
    }
    assert.deepStrictEqual(db.prepare('SELECT email, role FROM users').all().map((u) => ({ ...u })), [{ email: 'boss@example.com', role: 'admin' }]);
    assert.ok(!fs.existsSync(path.join(dir, 'logins.txt')), 'no passwords are written to a file online');

    // Every admin page works on the empty site
    const res = await fetch(live + '/login', form('email=boss%40example.com&password=' + encodeURIComponent(ADMIN_PW)));
    const cookie = res.headers.get('set-cookie').split(';')[0];
    for (const p of ['/admin/dashboard', '/admin/users', '/admin/teams', '/admin/locations', '/admin/dips', '/admin/questions',
      '/admin/questions/new', '/admin/homebases', '/admin/rankings', '/admin/reports']) {
      assert.strictEqual((await fetch(live + p, { headers: { cookie } })).status, 200, p);
    }
    // Quick setup still works with no homebase yet
    const setup = await fetch(live + '/admin/teams/quick-setup', { ...form(''), headers: { ...form('').headers, cookie } });
    assert.strictEqual(setup.status, 200);
    assert.strictEqual(db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'user'").get().c, 12);
    db.close();
  } finally {
    proc.kill();
  }
});
