# Dipping App

## Setup
1. Install Node.js (v22+, needed for the built-in `node:sqlite` database)
2. `npm install`
3. `npm start`  (or `npm run dev` to auto-restart on changes)
4. Open http://localhost:3000

## Test accounts (created automatically on first run)
Log in with the email address:
- Admin: `admin@example.com` / `Admin123!`
- User:  `user@example.com` / `User123!`

## Pages
**Admin** (`/admin/...`, admins only)
- Dashboard - stats, challenge timer (start/stop), latest dips, map of every location
- Users - add players/admins, assign teams, reset passwords, delete
- Teams - create teams, edit a team (members, homebase, finish point), reset progress
- Locations - add dip locations by clicking the map, set check-in radius, activate/deactivate
- Puzzles - questions/puzzles per location, multiple choice (up to 4 options) or a typed answer
- Homebases - create homebases/finish points and assign them to teams (or to every team)
- Dip log - every dip: when, who, where, result, team members present, solo flag
- Rankings - live leaderboard (with solo dip count)
- Reports - download dip log, team results, puzzle answers, activity log (CSV or JSON)

**Player** (`/user/dashboard`)
- First visit: choose which team you're competing with (can switch until the challenge timer starts)
- One page: team stats, team map, team members, homebase, list of locations
- Tapping a location opens the pop-up: "I'm here" checks GPS (15 m default), then either a
  multiple-choice puzzle or, if the location has no puzzle, a plain "Dip" button
- Solo dips are allowed but flagged (see Dip log / Rankings) so the organiser can penalise them
- "Complete event" works at the team's Home Base or Finish location

## Game rules in code
Change these in `lib/helpers.js` (`RULES`):
- `expectedMembersPresent` (2) - fewer than this at a dip = flagged as solo (never blocked)
- `checkinWindowMinutes` (10) - how long an "I'm here" counts towards members present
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
Use an HTTPS tunnel to your laptop, or deploy the app to a host that gives you https.
Then on the phone: allow location when asked (if you denied it, re-enable it in the browser's site settings).
GPS is most accurate outdoors; indoors it can be 20-50 m off.

## Project structure
- `server.js`          - app entry point
- `db/schema.sql`      - all tables
- `db/database.js`     - opens DB, runs schema, seeds data (use: `const db = require('../db/database')`)
- `routes/`            - `admin.js` (users), `admin-game.js` (teams, locations, puzzles, homebases),
                         `admin-results.js` (rankings, reports), `player.js` (player dashboard + check-in API)
- `lib/helpers.js`     - rules, distance maths, challenge timer, activity log, rankings
- `public/js/maps.js`  - shared map helper
- `middleware/auth.js` - `requireLogin`, `requireRole('admin' | 'user')`
- `views/partials/`    - shared header/footer (use `<%- include('../partials/header') %>`)
- `public/css/style.css` - red/white theme variables at the top

## Resetting the database
Stop the server, delete `db/dipping.db`, start again (it reseeds).
The DB file is git-ignored, so each teammate has their own local copy.
New columns/tables are added automatically to an existing DB on start, so you don't have to reset it.
`npm test` uses a throwaway database and never touches `db/dipping.db`.
