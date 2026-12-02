# Dipping App

## Setup
1. Install Node.js (v18+)
2. `npm install`
3. `npm start`  (or `npm run dev` to auto-restart on changes)
4. Open http://localhost:3000

## Test accounts (created automatically on first run)
- Admin: `admin` / `Admin123!`
- User:  `testuser` / `User123!`

## Project structure
- `server.js`          - app entry point
- `db/schema.sql`      - all tables
- `db/database.js`     - opens DB, runs schema, seeds data (use: `const db = require('../db/database')`)
- `routes/`            - add new routes here
- `middleware/auth.js` - `requireLogin`, `requireRole('admin' | 'user')`
- `views/partials/`    - shared header/footer (use `<%- include('../partials/header') %>`)
- `public/css/style.css` - red/white theme variables at the top

## Resetting the database
Stop the server, delete `db/dipping.db`, start again (it reseeds).
The DB file is git-ignored, so each teammate has their own local copy.
