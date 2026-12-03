# Dipping App

## Setup
1. Install Node.js (v18+)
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
- Rankings - live leaderboard
- Reports - download dip log, team results, puzzle answers, activity log (CSV or JSON)

**Player** (`/user/dashboard`)
- One page: team stats, team map, team members, homebase, list of locations
- Tapping a location opens the question pop-up: check in with GPS, then answer
- "Finish" button checks the team in at its finish point

## Game rules in code
Change these in `lib/helpers.js` (`RULES`):
- `minMembersPresent` (2) - team members who must check in before a question unlocks
- `checkinWindowMinutes` (10) - how long a check-in counts
- `finishRadiusM` (100) - how close to the finish point a team must be

Maps use Leaflet + OpenStreetMap (loaded from a CDN, no API key).
Location check-in needs HTTPS on phones (browsers only share GPS over https or localhost).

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
