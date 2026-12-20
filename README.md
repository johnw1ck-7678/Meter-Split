# MeterSplit

**Split a flat's monthly bills by who was actually there. No login, no JWT, just a shareable link.**

![Node](https://img.shields.io/badge/Node-18%2B-339933?logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![React](https://img.shields.io/badge/React-Vite-61DAFB?logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)

Someone creates a **bill room**, enters the month's rent and utilities, and shares the link (`/room/K7QM2X`). Roommates open it, see exactly what they owe, and mark it paid.

**The problem:** in PGs and shared flats, people move in mid-month, some rooms have their own electricity sub-meter, and payments get chased over WhatsApp. MeterSplit calculates each person's exact share and tracks who has paid.

![Demo](docs/screenshots/demo.gif)

---

## Screenshots

<img width="1905" height="944" alt="Screenshot 2026-12-20 171518" src="https://github.com/user-attachments/assets/ef55d6bb-9c0c-45c2-82e3-d8941b0c9de7" />

<img width="1919" height="944" alt="Screenshot 2026-12-20 171352" src="https://github.com/user-attachments/assets/ca0bf0cc-50d9-4ae9-83be-d8327af93d15" />

---

## Features

- **Login-free rooms.** A random 6-character code and a shareable link are the only access.
- **Rent, electricity, gas and Wi-Fi** in one bill per month.
- **Days-stayed proration.** Mid-month move-ins and move-outs are handled automatically.
- **Two electricity modes.** Equal split, or per-person sub-meter readings.
- **Exact to the paisa.** Shares always add up to the bill.
- **Payment tracking.** Each person toggles `Pending` / `Paid` with an optional UPI reference.
- **Live room page.** Edits autosave, the split updates as you type, and others' payments appear within seconds.
- **Monthly history.** A new month carries over roommates, charges and last meter readings.
- **Group-chat summary.** One click copies a plain-text statement for WhatsApp.

---

## Tech stack and architecture

| Layer | Technology |
| --- | --- |
| Database | MongoDB, Mongoose |
| Backend | Node.js, Express |
| Frontend | React 18, React Router, Vite, plain CSS |
| Tests | Node built-in test runner |

```
React (Vite)  ──/api (JSON)──►  Express API  ──Mongoose──►  MongoDB
Home / Room pages               routes/rooms.js              billrooms
autosave + polling              calc.js (the maths)          bills (roommates embedded)
```

The client sends raw inputs and renders what the server calculates, so the maths has a single source of truth in `server/src/calc.js`.

---

## Run it

**Requirements:** Node 18+ and a MongoDB (a free [Atlas](https://www.mongodb.com/atlas) cluster, or `docker run -d -p 27017:27017 mongo:7`).

```bash
git clone <YOUR-REPO-URL>
cd meter-split
npm run install:all                      # root, server and client dependencies
cp server/.env.example server/.env       # set MONGO_URI if not using local MongoDB
npm run dev                              # API :5000, web app :5173
```

Open **http://localhost:5173**. Run the tests with `npm test`.

<details>
<summary><b>Production build</b></summary>

```bash
npm run build    # builds the React app into client/dist
npm start        # Express serves the API and the built app on port 5000
```
</details>

---

## How the split works

| Charge | Rule |
| --- | --- |
| Rent, gas, Wi-Fi | `amount × your days ÷ total person-days` |
| Electricity, equal | Same, by days stayed |
| Electricity, sub-meter | `rate = total ÷ main meter units`. You pay `own units × rate`. The remainder (common areas) is split by days |

**Example:** December has 31 days, rent is ₹12,000. Aarav stayed 31 days, Meera 20 (51 person-days).
Aarav pays **₹7,294.12**, Meera pays **₹4,705.88**, which is exactly ₹12,000.00.

Splitting by person-days means the landlord is always paid in full even when the flat is partly empty. All arithmetic is in integer paise, and leftover paise are handed out by largest remainder.

---

<details>
<summary><b>API reference</b></summary>

Base path `/api`. Errors return `{ "error": "message" }` with status 400, 404, 409 or 500.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/rooms` | Create a room and its first bill |
| `GET` | `/rooms/:code` | Room details and list of bills |
| `POST` | `/rooms/:code/bills` | Add a month (carries over data) |
| `GET` | `/rooms/:code/bills/:id` | A bill plus its calculated split |
| `PUT` | `/rooms/:code/bills/:id` | Save charges and roommates (payment state ignored) |
| `PATCH` | `/rooms/:code/bills/:id/roommates/:rid/payment` | Set `Pending` / `Paid` and optional `upiRef` |
| `GET` | `/health` | Liveness check |
</details>

<details>
<summary><b>Data model</b></summary>

```
BillRoom   roomCode (unique, 6 chars), name
Bill       room (ref), month "YYYY-MM" (unique per room), rent, gas, wifi,
           electricity { mode: equal|submeter, total, mainUnits },
           roommates [ { name, daysStayed, meterPrev, meterCurr,
                         status: Pending|Paid, upiRef, paidAt } ]
```
Roommates are embedded because they are always read and written together with their bill.
</details>

<details>
<summary><b>Project structure</b></summary>

```
server/  src/index.js  src/calc.js  src/models/  src/routes/rooms.js  test/calc.test.js
client/  src/pages/ (Home, Room)  src/components/ (Charges, Roster, Statement)  src/styles.css
docs/screenshots/
```
</details>

<details>
<summary><b>Design decisions</b></summary>

- **The room code is the access control.** Random, 6 characters, no look-alike characters (`0/O`, `1/I`). This is the deliberate trade-off of having no login.
- **Payments have their own endpoint.** Saving charges can never overwrite someone's Paid status.
- **Autosave with a 600 ms debounce.** Out-of-order responses are discarded.
- **Polling every 8 seconds, not websockets.** It pauses while you are editing, which keeps the stack minimal.
- **Server-side sanitising.** Numbers are clamped, names are trimmed, days are capped at the month length, and rooms are limited to 20 people.
</details>

---

## Testing

`npm test` runs the calculator's unit tests (proration, rounding, equal and sub-meter electricity, empty-month edge case). No database is needed.

<details>
<summary><b>Manual test checklist</b></summary>

Tick each item after running it against a real MongoDB.

- [ ] Create a room; open its link in a second browser and see the same data
- [ ] Edit charges; the statement updates and "All changes saved" appears
- [ ] Change days stayed with both the number box and the slider
- [ ] Sub-meter mode shows own units and the shared remainder
- [ ] A current reading lower than the previous one shows a warning
- [ ] Mark Paid with a UPI reference, refresh, and the state is kept
- [ ] Mark Paid in one browser and it appears in the other within about 8 seconds
- [ ] Add a new month and roommates, charges and readings carry over
- [ ] Adding a month that already exists shows an error
- [ ] An unknown room code shows a "couldn't open that room" page
- [ ] Stopping the API while editing shows "Could not save" and *Retry*
</details>

**Bugs found and fixed:** [FILL IN: bugs you actually found while testing, and how you fixed them]

---

## Known limitations

- **No authentication by design.** Anyone with a room link can edit that room.
- **Polling, not real-time.** Changes from others appear within about 8 seconds.
- **Last write wins** if two people edit charges at the same moment. Payment toggles are unaffected.
- **Whole days only,** no half days.
- **No deletion** of bills or rooms from the UI.
- **Only the calculator has automated tests.** The rest is covered by the manual checklist.

---

## AI development experience (Code0)

I used the Code0 VS Code extension during development. Each entry covers what I asked, how it helped, what I verified myself, and the outcome.

> Replace every `[FILL IN]` with what you actually did. Keep each entry honest and specific. Three to five entries are expected.

<details>
<summary><b>1. [FILL IN: task title, e.g. "Understanding the split calculator"]</b></summary>

- **Asked Code0:** [FILL IN]
- **How it helped:** [FILL IN]
- **Verified independently:** [FILL IN: e.g. worked the example by hand, ran the tests, read the diff]
- **Outcome:** [FILL IN]
</details>

<details>
<summary><b>2. [FILL IN: task title]</b></summary>

- **Asked Code0:** [FILL IN]
- **How it helped:** [FILL IN]
- **Verified independently:** [FILL IN]
- **Outcome:** [FILL IN]
</details>

<details>
<summary><b>3. [FILL IN: task title]</b></summary>

- **Asked Code0:** [FILL IN]
- **How it helped:** [FILL IN]
- **Verified independently:** [FILL IN]
- **Outcome:** [FILL IN]
</details>

---

<details>
<summary><b>Troubleshooting</b></summary>

| Symptom | Fix |
| --- | --- |
| `MongoDB connection failed` | MongoDB isn't running or `MONGO_URI` is wrong. For Atlas, allow your IP and URL-encode the password |
| Creating a room fails | The API isn't running. Check http://localhost:5000/api/health |
| `EADDRINUSE :5000` | Change `PORT` in `server/.env` and the proxy target in `client/vite.config.js` |
| `concurrently` not found | Run `npm run install:all` from the project root |
| "Copy link" fails | Clipboard needs HTTPS or localhost. Copy from the address bar instead |
</details>
