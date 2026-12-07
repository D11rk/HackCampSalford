# Dipping App

## Setup
1. Install Node.js (v22+, needed for the built-in `node:sqlite` database)
2. `npm install`
3. `npm start`  (or `npm run dev` to auto-restart on changes)
4. Open http://localhost:3000

## Logins (no passwords are kept on GitHub)
On first run on your laptop the app creates `admin@example.com` and a demo player `user@example.com`
with **random passwords**. They're printed in the terminal and saved in `db/local-logins.txt`
(git-ignored). To choose them yourself, set `ADMIN_PASSWORD` / `DEMO_PLAYER_PASSWORD` before the first run.
Older copies that still use the old public demo passwords get new random ones automatically on start
(also written to `db/local-logins.txt`).

There is no public sign-up. Admins create accounts with a temporary password; the person must set
their own at `/account/password` on first log-in. After that, **only an admin can change a player's
password** (Admin > Users). Admins can change their own from the header link.

## 4 teams x 3 players
On the admin dashboard, **Create teams & players** makes Team Red, Blue, Green and Yellow with 3 players
each and shows their temporary passwords **once** on a printable page (they're not stored in plain text).
Works the same on the live site. From a terminal, `npm run seed:teams` does the same: it creates Team Red, Blue, Green and Yellow with 3 players each
(`red1@dipradius.test` ... `yellow3@dipradius.test`) and random temporary passwords.
The logins go into `player-logins.txt`, which is **git-ignored** - hand them out, then delete it.
Running it again changes nothing; `npm run seed:teams -- --reset` issues new temporary passwords.

## Pages
**Admin** (`/admin/...`, admins only)
- Dashboard - stats, challenge timer (start/stop), latest dips, live map, "Reset match" (clears all
  dips, finish times and the timer so every team can play again; teams/locations/puzzles are kept)
- Users - add players/admins, assign teams, reset passwords (temporary, must be changed), delete
- Teams - create teams, edit a team (members, homebase, finish point), reset progress
- Locations - add dip locations by clicking the map, set check-in radius, activate/deactivate,
  optionally add the puzzle in the same form; the map keeps its view after saving
- Puzzles - one per location, 5 types (`lib/puzzles.js`): multiple choice (2-10 options),
  typed answer, word scramble, put in order, code lock. "Add puzzle" opens a pop-up form
- Homebases - create homebases/finish points and assign them to teams (or to every team)
- Dip log - every dip: when, who, where, result, team members present, solo flag
- Rankings - live leaderboard (with solo dip count)
- Reports - download dip log, team results, puzzle answers, activity log (CSV or JSON)

**Player** (`/user/dashboard`)
- First visit: choose which team you're competing with (can switch until the challenge timer starts)
- One page: team stats, team map, team members, homebase, list of locations
- Walking inside a location's radius (15 m default) opens a blocking pop-up automatically: the
  puzzle, or a plain "Dip" button if there's no puzzle. It can't be closed until answered
- Players are never told if an answer was right, and don't see points or rank; done locations get a ✓
- After the last location the page tells the team to head back to Home Base / Finish
- Solo dips are allowed but flagged (see Dip log / Rankings) so the organiser can penalise them
- "Complete event" works at the team's Home Base or Finish location

## Game rules in code
Change these in `lib/helpers.js` (`RULES`):
- `expectedMembersPresent` (2) - fewer than this at a dip = flagged as solo (never blocked)
- `checkinWindowMinutes` (10) - how long a check-in (entering the radius) counts towards members present
- `defaultRadiusM` (15) - default dip radius for new locations (client brief)
- `plainDipPoints` (10) - points for a location with no puzzle
- `finishRadiusM` (100) - how close to the Home Base/Finish a team must be to complete

Maps use Leaflet + OpenStreetMap (loaded from a CDN, no API key).

## Live location
- Every map shows **you** as a pulsing blue dot; the pale circle around it is the GPS accuracy.
  The ◎ button on the map jumps to you and follows you until you drag the map.
- The player map also shows how far you are from your next location ("You're at ..." when inside the radius).
- While the **challenge timer is running**, each player's phone sends its position every 15 s.
  The admin dashboard shows every player live (coloured by team) plus a "Live players" list;
  players see their teammates. Positions are deleted when the timer is stopped/reset,
  when a team completes the event, or when a player logs out.
- Location and homebase forms have a **Use my current location** button, so the organiser can
  walk the course and drop locations where they stand.
- The admin's own position is only shown on the admin's screen; it is never stored.

### Testing GPS on a real phone
Browsers only give a page your location over **https** (or on `localhost`). Opening
`http://<your-laptop-ip>:3000` on a phone will NOT work - the page will say location is blocked.
Use an HTTPS tunnel to your laptop, or deploy the app to a host that gives you https (see below).
Then on the phone: allow location when asked (if you denied it, re-enable it in the browser's site settings).
GPS is most accurate outdoors; indoors it can be 20-50 m off.

## Deploying (so it works on phones)
Phones need **https** for GPS. Any Node host that gives you an https address works
(e.g. Render, Railway, Fly.io, or a VPS behind Caddy/nginx).
1. Push to GitHub (`player-logins.txt` and `db/dipping.db` are git-ignored, so they stay on your laptop).
2. On the host: build command `npm install`, start command `npm start`, Node **22.13 or newer**
   (`.node-version` asks for 24).
3. Set these environment variables on the host:
   - `NODE_ENV=production`
   - `SESSION_SECRET` = any long random text (the app refuses to start without it)
   - `ADMIN_EMAIL` and `ADMIN_PASSWORD` = the organiser login for the live site
     (the app refuses to create a new database without them; the demo player is not created online)
   - `DB_FILE` = a path on a **persistent disk**, e.g. `/var/data/dipping.db`. Without a disk,
     free hosts wipe the database on every restart/deploy.
4. Log in as the admin and press **Create teams & players** on the dashboard (print the logins),
   or add people in Admin > Users.
5. Open the https address on a phone and allow location.

Logins are kept in the database (`sessions` table), so people stay logged in across restarts and deploys.
Run one copy of the app (one instance), because SQLite is a single file.

### Railway, step by step (about $5/month on the Hobby plan)
1. railway.com > sign in with GitHub > **New Project > Deploy from GitHub repo** > pick this repo.
2. Right-click the service > **Attach volume**, mount path `/data`.
3. **Variables**: `NODE_ENV=production`, `SESSION_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DB_FILE=/data/dipping.db`.
4. **Settings > Networking > Generate Domain** gives the public https link.
5. Every `git push` to `main` redeploys automatically; the database on the volume is kept.

## Project structure
- `server.js`          - app entry point
- `db/schema.sql`      - all tables
- `db/database.js`     - opens DB, runs schema, seeds data (use: `const db = require('../db/database')`)
- `routes/`            - `admin.js` (users), `admin-game.js` (teams, locations, puzzles, homebases),
                         `admin-results.js` (rankings, reports), `player.js` (player dashboard + check-in API)
- `lib/helpers.js`     - rules, distance maths, challenge timer, activity log, rankings
- `lib/puzzles.js`     - the 5 puzzle types (save, show to players, check answers)
- `lib/team-seed.js`   - 4 teams x 3 players (dashboard button and `npm run seed:teams`)
- `lib/session-store.js` - keeps logins in SQLite
- `scripts/seed-teams.js` - `npm run seed:teams`
- `public/js/maps.js`  - shared map helper
- `middleware/auth.js` - `requireLogin`, `requireRole('admin' | 'user')`
- `views/partials/`    - shared header/footer (use `<%- include('../partials/header') %>`)
- `public/css/style.css` - red/white theme variables at the top

## Resetting the database
Stop the server, delete `db/dipping.db`, start again (it reseeds).
The DB file is git-ignored, so each teammate has their own local copy.
New columns/tables are added automatically to an existing DB on start, so you don't have to reset it.
`npm test` uses a throwaway database and never touches `db/dipping.db`.
