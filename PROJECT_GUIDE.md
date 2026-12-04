# Dip Radius: Simple Guide

This guide explains our website in plain English. You don't need to know how to code to read it.

---

## 1. What is Dip Radius?

Dip Radius is a website for an outdoor team challenge.

- The **organiser** (admin) uses a laptop to set up the challenge and watch it happen.
- The **players** use their phones to walk to places on a map, check in there ("dip"), and answer puzzles.

The team with the most points wins.

---

## 2. How a challenge works, step by step

1. The **organiser** creates the teams.
2. The organiser puts **locations** on the map (the places players must visit).
3. The organiser adds **puzzles** to some locations (multiple-choice questions).
4. The organiser sets a **Home Base** (start) and a **Finish** point for each team.
5. **Players** log in on their phones and **choose their team**.
6. The organiser presses **Start challenge** and the countdown timer begins.
7. Players walk to a location. When they are **within 15 metres**, they press **"I'm here"**.
   - If the location has a puzzle, they answer it.
   - If it has no puzzle, they just press **Dip**.
8. Points are added to the team's score.
9. When they're done, players go back to their **Home Base or Finish** and press **Complete event**.
10. The organiser checks the **Rankings** to see who won.

---

## 3. What the organiser can do (on a laptop)

| Page | What you do there |
|---|---|
| **Admin dashboard** | See the totals, start or stop the timer, and watch everyone on a live map |
| **Users** | Add players and organisers, reset passwords |
| **Teams** | Create teams and add people to them |
| **Locations** | Add the places players must visit by clicking the map, or by standing there and pressing "Use my current location" |
| **Puzzles** | Write questions with up to 4 answers for a location |
| **Homebases** | Set where each team starts and finishes |
| **Dip log** | See who dipped where and when, and whether they were alone |
| **Rankings** | The leaderboard |
| **Reports** | Download results as a spreadsheet (opens in Excel) |

---

## 4. What players can do (on a phone)

- **Choose their team** the first time they log in.
- See a **map** with:
  - a **blue dot** showing where they are,
  - **numbered red pins** for the places to visit,
  - their **teammates** shown as coloured circles with initials.
- See **how far** they are from the next location.
- **Dip** at a location and answer its puzzle.
- See their **points, rank and time left**.
- **Complete the event** at the end.

---

## 5. Important rules built into the website

| Rule | What it means |
|---|---|
| **15 metre rule** | You can only dip when you're within 15 m of the location |
| **Two people should be there** | Dipping alone is still allowed, but it's marked as a **solo dip** and the organiser can give a penalty |
| **One try per team** | Each team gets one answer per location, so no guessing again and again |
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
- **Passwords** are stored scrambled, so nobody can read them.
- **Automatic tests:** 20 checks run every time we upload code to GitHub, to make sure nothing has broken.

---

## 7. Where things are in the project folder

| Folder or file | What's inside |
|---|---|
| `views/` | The **pages** you see (`admin/` = organiser pages, `user/` = player page) |
| `public/` | **Styling** (colours and layout) and the **map** code |
| `routes/` | The **brain**: what happens when you click a button |
| `lib/helpers.js` | The **game rules** (15 m, points and so on) live here, so they're easy to change |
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

**Test logins:**

| Who | Email | Password |
|---|---|---|
| Organiser | admin@example.com | Admin123! |
| Player | user@example.com | User123! |

---

## 9. What's working and what's still to do

**Working ✅**
- Everything the client asked for: teams, the course, home base and finish, the dip log, puzzles, the timer, team choice, the 15 m dip and completing the event
- Live map, rankings, reports and the phone-friendly layout

**Still to do ⏳**
- **Put the website online with https.** Phones will only share their location with a secure (https) website.
- **Test outside with real phones.** Phone GPS can be 5–20 m off, so the 15 m rule needs a real try.
- **Read the client's stage pack** and check it against our rules.
- **Penalties for solo dips** are decided by the organiser, not given automatically.
