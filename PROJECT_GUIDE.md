# Dip Radius: Simple Guide

This guide explains our website in plain English. You don't need to know how to code to read it.

---

## 1. What is Dip Radius?

Dip Radius is a website for an outdoor team challenge.

- The **organiser** (admin) uses a laptop to set up the challenge and watch it happen.
- The **players** use their phones to walk to places on a map, check in there ("dip"), and answer a question.

The team with the most points wins. Only the organiser sees points and rankings; players don't, and they aren't told whether an answer was right.

---

## 2. How a challenge works, step by step

1. The **organiser** creates the teams.
2. The organiser puts **locations** on the map (the places players must visit).
3. The organiser adds a **puzzle** to some locations. There are 5 types (see below). This can be done in the same form as adding the location, or with the small **Add puzzle** pop-up.
4. The organiser sets a **Home Base** (start) and a **Finish** point for each team.
5. **Players** log in on their phones with the temporary password the organiser gave them. They **choose their own password**. The organiser has already put them in their team.
6. The organiser presses **Start challenge** and the countdown timer begins.
7. Players walk to a location. When they are **within 15 metres**, the challenge **pops up by itself** and covers the screen until they answer it. There's no button to press.
   - If the location has a puzzle, they solve it.
   - If it has no puzzle, they just press **Dip**.
8. Right or wrong, the location gets a **green tick ✓** on the map. Points go on the team's score, but only the organiser can see them.
9. After the last location, the phone tells the team to **go back to Home Base**. There they press **Complete event**. This button only unlocks once the team has done **all** of its locations.
10. The organiser checks the **Rankings** to see who won.
11. For the next game, the organiser presses **Reset match** on the dashboard. Every team can then dip every location again.

---

## 3. What the organiser can do (on a laptop)

| Page | What you do there |
|---|---|
| **Dashboard** | See the totals, start or stop the timer, watch everyone on a live map, and **Reset match** for a new game |
| **Users** | Add players and organisers with a temporary password (they must change it when they first log in), and reset passwords. Players can change their own password any time; if someone forgets it, the organiser can set a new temporary one. |
| **Teams** | Create teams and add people to them. **Details** shows a team's progress: how long they took, how many dips, and every question with their answer and whether it was right. When a challenge ends, progress goes back to 0 (the results are saved, see below). |
| **Locations** | Add the places players must visit by clicking the map, or by standing there and pressing "Use my current location". Tick which teams dip there (tick none and every team does), and pick its question from the question bank, or write a new one in the same form. The map stays where you left it. |
| **Questions** | The question bank. Write questions here, then pick one for each location. Each question is used at one location; the others wait in the bank. Choose from the types below. |
| **Homebases** | Set where each team starts and finishes |
| **Dip log** | See who dipped where and when, and whether they were alone |
| **Rankings** | The leaderboard, for this match or any past one |
| **Reports** | Download results as a spreadsheet (opens in Excel), for this match or any past one |

**Past matches:** when a challenge ends, the website saves that match's results and resets every team to 0, ready for the next game. To see old results, use the **Showing** box at the top of Rankings, Dip log, Reports or a team's Details.

**Question and puzzle types** (riddles count as questions; puzzles are optional extras):

| Type | What the player does |
|---|---|
| **Multiple choice** (question) | Taps one answer. The organiser chooses how many answers there are (2 to 10). |
| **Type the answer** (question) | Types a word or number. Capital letters don't matter. Good for riddles. |
| **Word scramble** (puzzle) | Taps jumbled letters in the right order to spell a word |
| **Put in order** (puzzle) | Moves items up and down until they're in the right order |
| **Code lock** (puzzle) | Turns the number wheels of a padlock to the right code |

---

## 4. What players can do (on a phone)

- See their team. Only the organiser can put players in teams or move them (Admin > Teams).
- See a **map** with:
  - a **blue dot** showing where they are,
  - **numbered red pins** for the places to visit (they turn into **green ticks ✓** when done),
  - their **teammates** shown as coloured circles with initials.
- See **how far** they are from the next location.
- Walk into a location's circle and the **puzzle pops up** by itself.
- See **how many locations are done** and the **time left**.
- Get a **"head back to Home Base"** reminder after the last location, then **Complete the event** there.
- **Choose their own password** the first time they log in, and **change it any time** with the "Change password" link at the top.

---

## 5. Important rules built into the website

| Rule | What it means |
|---|---|
| **15 metre rule** | You can only dip when you're within 15 m of the location |
| **Two people should be there** | Dipping alone is still allowed, but it's marked as a **solo dip** and the organiser can give a penalty |
| **One try per team** | Each team gets one answer per location, so no guessing again and again. Players aren't told if they were right. |
| **One puzzle per location** | Each location has one puzzle or none (a plain dip) |
| **Live location** | While the challenge is running, players' locations are shared with their team and the organiser. Sharing stops when the challenge ends. |

---

## 6. What we used to build it

Think of the website like a restaurant:

| Part | Restaurant version | What we used |
|---|---|---|
| **Frontend** (what you see) | The dining room and the menu | Web pages made with **HTML**, **CSS** for colours and layout, and **JavaScript** for buttons and pop-ups. The maps come from **Leaflet** and **OpenStreetMap**, which are free. |
| **Backend** (the brain) | The kitchen | **Node.js** with **Express**. It checks logins, applies the rules and works out the scores. |
| **Database** (the memory) | The storeroom | **SQLite**. It saves all the users, teams, locations, puzzles, dips and scores in one file. |

**Extra tools:**
- **GPS:** the phone's own location feature, built into every browser.
- **Passwords** are stored scrambled, so nobody can read them. New accounts get a temporary password that must be changed at first log-in. (There is no sign-up page; the organiser creates every account.)
- **Automatic tests:** 28 checks run every time we upload code to GitHub, to make sure nothing has broken.

---

## 7. Where things are in the project folder

| Folder or file | What's inside |
|---|---|
| `views/` | The **pages** you see (`admin/` = organiser pages, `user/` = player page) |
| `public/` | **Styling** (colours and layout) and the **map** code |
| `routes/` | The **brain**: what happens when you click a button |
| `lib/helpers.js` | The **game rules** (15 m, points and so on) live here, so they're easy to change |
| `lib/puzzles.js` | The **question and puzzle types**: how they're saved, shown to players and checked |
| `lib/matches.js` | **Past matches**: saving results when a challenge ends |
| `db/` | The **database** (where everything is saved) |
| `test/` | The **automatic checks** |
| `README.md` | Setup instructions for developers |

---

## 8. How to run it on your laptop

1. Install **Node.js** from nodejs.org.
2. Open the project folder in a terminal.
3. Type `npm install` and press Enter. You only need to do this once.
4. Type `npm start` and press Enter.
5. Open **http://localhost:3000** in your browser.
6. Open the file **`logins.txt`** in the project folder. It has every login for your copy.

**Logins:** no passwords are on GitHub. The first time you start the website on your laptop, it creates the organiser (`admin@example.com`) and **4 teams (Red, Blue, Green, Yellow) with 3 players each**, all with random passwords, and saves them in `logins.txt`. That file is never uploaded to GitHub, so each teammate's laptop gets its own logins. Players choose their own password the first time they log in, and anyone can change theirs later with **Change password** in the header.

**Start again:** stop the website and type `npm run fresh-start`. It saves a backup, removes every user, team, dip and past match, keeps the locations and questions, and makes brand-new logins in `logins.txt`.

**On the live site:** it starts completely empty: only the organiser is created, with no sample locations, homebases or questions, so you add the real course. On the admin dashboard, press **Create teams & players** to make the 4 teams; their temporary passwords are shown once, on a page you can print.

---

## 9. Status: finished and live

The website is **finished and online** at **https://hackcampsalford-production.up.railway.app**. It runs on Railway with https, so phone GPS works, and the database is kept safe on Railway between updates.

**Working ✅**
- Everything the client asked for: teams, the course, home base and finish, the dip log, puzzles, the timer, teams set by the organiser, the 15 m dip and completing the event
- Live map, rankings, reports and the phone-friendly layout
- Players set their own password, the automatic puzzle pop-up, ticks on the map, hidden results, the back-to-Home-Base reminder
- 5 puzzle types, a question bank to pick from, and Reset match for a new game
- Locations for all teams or only some teams; a team must do all of its locations before it can finish
- A clear "event completed" message for players and the organiser
- **Online with https** on Railway, starting empty so the organiser adds the real course

**Good to know ℹ️**
- **Phone GPS** can be 5–20 m off, so do a short test walk with real phones before the event.
- **Penalties for solo dips** are decided by the organiser, not given automatically.
- **Event day:** don't push changes to GitHub during the event, because every push to `main` restarts the live site.
