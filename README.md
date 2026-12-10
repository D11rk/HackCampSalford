# Dip Radius

**Status: finished and live ✅**

**Live website: [https://hackcampsalford-production.up.railway.app](https://hackcampsalford-production.up.railway.app)**

Dip Radius is a GPS team challenge for phones. Teams walk to dipping locations on a map, "dip" when they're
within the location's radius, answer a question or puzzle there, and race back to their homebase to finish.
The organiser sets up the course, follows every team live on a map and sees the rankings.

- Hosted on **Railway** (Node.js + Express + SQLite on a persistent volume), with https so phone GPS works
- Log in with the account the organiser gave you; players choose their own password at the first log-in
- Organisers: see "Railway, step by step" below for how the live site is set up

## Features
- **Players (phone):** live map with their position and teammates, automatic dip pop-up inside a location's radius,
  5 question and puzzle types, progress ticks, "head back to homebase" reminder, Complete event at the homebase,
  and a clear "event completed" message
- **Organiser (admin):** teams and players (4 x 3 quick setup), dipping locations for all or specific teams,
  a question bank, homebases and finish points, challenge timer, live map of every player, dip log,
  rankings, team progress details, past matches and CSV/JSON reports
- **Rules:** only the organiser puts players in teams; a team must dip all of its own locations before it can
  finish; solo dips are allowed but flagged; players never see points or right/wrong answers

## Setup (after cloning)
1. Install Node.js (v22.13 or newer, needed for the built-in `node:sqlite` database)
2. `npm install`
3. `npm start`  (or `npm run dev` to auto-restart on changes)
4. Open http://localhost:3000
5. Open **`logins.txt`** in the project folder: it has every login for your copy.

## Logins (no passwords are kept on GitHub)
The database and the passwords are **not** on GitHub. The first `npm start` on each laptop creates:
- the organiser, `admin@example.com`, with a random password
- 4 teams (Red, Blue, Green, Yellow) x 3 players, `red1@dipradius.test` ... `yellow3@dipradius.test`,
  with temporary passwords (each player picks their own password at first log-in)

and writes all of them to `logins.txt`, which is **git-ignored** (never uploaded).
Everyone can change their own password any time with **Change password** in the header.

**Start again with new people:** stop the website and run `npm run fresh-start`. It backs up the database
(`db/dipping.db-backup-<date>`), deletes every user, team, dip, past match and report, keeps your locations,
questions and homebases, creates a new admin + 12 players, and writes the new logins to `logins.txt`.

## 4 teams x 3 players on the live site
Online only the organiser is created (from `ADMIN_EMAIL` / `ADMIN_PASSWORD`). On the admin dashboard,
**Create teams & players** makes the 4 teams x 3 players and shows their temporary passwords **once** on a printable page.
From a terminal, `npm run seed:teams` does the same and adds the logins to `logins.txt`;
`npm run seed:teams -- --reset` issues new temporary passwords.

## Pages
**Admin** (`/admin/...`, admins only)
- Dashboard - stats, challenge timer (start/stop), latest dips, live map, "Reset match" (saves the
  live results as a past match, then resets progress and the timer; teams/locations/questions are kept)
- Users - add players/admins, assign teams, reset passwords (temporary, must be changed), delete.
  Everyone can change their own password any time at `/account/password` (header link)
- Teams - create teams, edit a team (members, homebase, finish point), reset progress.
  **Details** opens the team's progress page: time taken, dips completed, every question with the
  answer given, the correct answer and right/wrong (admin only)
- Locations - add dip locations by clicking the map, set check-in radius, activate/deactivate,
  tick which teams dip there (none ticked = every team), pick its question from the question bank
  (or write a new one in the same form); the map keeps its view after saving
- Questions - the question bank. Write questions first and pick one for each location later
  (each question is used at one location; unused ones wait in the bank). Questions (riddles included):
  multiple choice (2-10 options) or typed answer. Optional hands-on puzzles: word scramble, put in order,
  code lock (`lib/puzzles.js`). "Add question" opens a pop-up form
- Homebases - create homebases/finish points and assign them to teams (or to every team)
- Dip log - every dip: when, who, where, result, team members present, solo flag
- Rankings - leaderboard (with solo dip count) for the live match or any past match
- Reports - download dip log, team results, answers, activity log (CSV or JSON), per match

**Matches:** when a challenge ends (timer runs out or Stop is pressed) its results are copied into
`matches` / `match_teams` / `match_dips` (`lib/matches.js`) and the live dips are cleared, so
every team's progress goes back to 0. Rankings, Dip log, Reports and team Details have a
"Showing" picker for past matches; just after a challenge ends they show the latest past match.

**Player** (`/user/dashboard`)
- Players can't choose or switch teams: the organiser puts them in teams (Admin > Teams)
- One page: team stats, team map, team members, homebase, list of locations
- Walking inside a location's radius (15 m default) opens a blocking pop-up automatically: the
  puzzle, or a plain "Dip" button if there's no puzzle. It can't be closed until answered
- Players are never told if an answer was right, and don't see points or rank; done locations get a ✓
- Each team only sees and dips its own locations
- After the last location the page tells the team to head back to Home Base / Finish (and the phone buzzes)
- Solo dips are allowed but flagged (see Dip log / Rankings) so the organiser can penalise them
- "Complete event" only unlocks once the team has done all of its locations, and works at its Home Base or Finish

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



### Railway, step by step (about $5/month on the Hobby plan)
1. railway.com > sign in with GitHub > **New Project > Deploy from GitHub repo** > pick this repo.
2. Right-click the service > **Attach volume**, mount path `/data`.
3. **Variables**: `NODE_ENV=production`, `SESSION_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DB_FILE=/data/dipping.db`.
4. **Settings > Networking > Generate Domain** gives the public https link.
5. Every `git push` to `main` redeploys automatically; the database on the volume is kept.
6. Open the link and log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`. The live site starts **empty**: only the
   organiser exists, with no sample locations, homebases, questions or teams. Then:
   - Admin dashboard > **Create teams & players** (4 teams x 3 players; their temporary passwords are shown once - print them)
   - **Homebases**: add your homebases and assign them to teams
   - **Questions**: write the question bank
   - **Locations**: add each location, tick its teams and pick its question

(On a laptop, a new database still gets a sample homebase and 6 sample locations to try things out.)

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
Stop the server and run `npm run fresh-start` for new people (keeps locations), or delete `db/dipping.db`
and start again for a completely new database with sample locations.
The DB file is git-ignored, so each teammate has their own local copy.
New columns/tables are added automatically to an existing DB on start, so you don't have to reset it.
`npm test` uses a throwaway database and never touches `db/dipping.db`.
