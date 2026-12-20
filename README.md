# MeterSplit

**A login-free utility bill splitter for PGs and shared flats.**

Someone creates a *bill room*, enters the month's rent and utilities, and shares the link. Roommates open it, see exactly what they owe, and mark it paid. There are no accounts, no passwords and no JWTs. The room link is the only key.

**Stack:** MongoDB · Express · React (Vite) · Node.js

---

## Contents

1. [Features](#features)
2. [Prerequisites](#prerequisites)
3. [Getting started](#getting-started)
4. [Using the app](#using-the-app)
5. [How the split is calculated](#how-the-split-is-calculated)
6. [Data model](#data-model)
7. [API reference](#api-reference)
8. [Project structure](#project-structure)
9. [Design decisions](#design-decisions)
10. [Production build](#production-build)
11. [Troubleshooting](#troubleshooting)

---

## Features

- **No signup.** Create a room, get a 6-character code (e.g. `K7QM2X`) and a link such as `/room/K7QM2X`.
- **Four charges:** rent, electricity, gas and Wi-Fi.
- **Two electricity modes:** equal split, or per-person sub-meter readings.
- **Automatic proration.** Enter days stayed per roommate; a mid-month move-in or move-out is handled for you.
- **Exact amounts.** Money is calculated in paise, so the shares always add up to the bill with no rounding drift.
- **Payment tracking.** Each roommate toggles their own share between `Pending` and `Paid`, with an optional UPI reference.
- **Live room page.** Edits autosave, the split recalculates as you type, and other people's payment updates appear within seconds.
- **Monthly history.** Add a new month and it carries over the roommates, charges and last meter readings.
- **Group-chat summary.** One click copies a plain-text statement to paste into WhatsApp.

---

## Prerequisites

| Requirement | Version | Check with |
| --- | --- | --- |
| Node.js | 18 or newer | `node -v` |
| npm | comes with Node | `npm -v` |
| MongoDB | any recent version, local or hosted | see below |

### Getting a MongoDB

Pick whichever is easiest for you.

**Option A: MongoDB Atlas (no installation).**
Create a free cluster at [mongodb.com/atlas](https://www.mongodb.com/atlas), add a database user, allow your IP under *Network Access*, and copy the connection string. It looks like `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/metersplit`.

**Option B: Docker.**
```bash
docker run -d --name metersplit-mongo -p 27017:27017 mongo:7
```
The default connection string (`mongodb://127.0.0.1:27017/metersplit`) then works without changes.

**Option C: Local install.**
Install MongoDB Community Edition, start the `mongod` service, and use the default connection string.

---

## Getting started

### 1. Install dependencies

From the project root:

```bash
npm run install:all
```

This installs packages for the root (the dev runner), `server/` and `client/`.

### 2. Configure the database connection

```bash
cp server/.env.example server/.env
```

On Windows PowerShell use `copy server\.env.example server\.env`.

Open `server/.env` and set your values:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/metersplit
```

Replace `MONGO_URI` with your Atlas string if you chose Option A.

### 3. Start the app

```bash
npm run dev
```

This runs both processes together:

| Process | URL |
| --- | --- |
| API (Express) | http://localhost:5000 |
| Web app (Vite) | http://localhost:5173 |

Open **http://localhost:5173** in your browser. The Vite dev server proxies `/api` calls to the API, so there is nothing else to configure.

You should see `API listening on http://localhost:5000` in the terminal. If you see `MongoDB connection failed`, check `MONGO_URI` and that MongoDB is running.

### 4. Run the tests (optional)

```bash
npm test
```

Runs the split calculator's unit tests. They need no database.

### Running the two halves separately

```bash
npm run dev --prefix server    # API only
npm run dev --prefix client    # web app only
```

---

## Using the app

1. **Create a room.** On the home page enter a name (`Flat 402`), pick the month, and optionally list roommates separated by commas.
2. **Enter the charges.** Fill in rent, gas, Wi-Fi and the electricity bill. The statement on the right updates as you type; the header shows "All changes saved" once it has synced.
3. **Set days stayed.** Use the number box or slider for each roommate. Someone who moved in on the 12th of a 31-day month stayed 20 days.
4. **Optional: sub-meter electricity.** Switch the electricity mode to *Sub-meter readings*, enter the main meter's units for the month, then each roommate's previous and current readings.
5. **Share the link.** Press *Copy link* and send it to the flat. Anyone with the link sees the same room.
6. **Collect payments.** Roommates set their own row to *Paid* and can add a UPI reference. The progress bar shows how much has been collected.
7. **Next month.** Press *+ New month*. Roommates, charges and the last meter readings are carried over; adjust what changed.

The home page also remembers rooms you have opened on that device, and you can open any room by typing its code.

---

## How the split is calculated

| Charge | Rule |
| --- | --- |
| Rent, gas, Wi-Fi | Split by **days stayed**: `share = amount × your days ÷ total person-days` |
| Electricity (equal split) | Same as above, by days stayed |
| Electricity (sub-meter) | `rate = total bill ÷ main meter units`. Each person pays `own units × rate`. The remainder (hallway, shared appliances, rounding) is split by days stayed |

### Worked example

December has 31 days. Rent is ₹12,000. Aarav stayed 31 days and Meera stayed 20, so there are 51 person-days.

- Aarav's rent: 12,000 × 31 ÷ 51 = **₹7,294.12**
- Meera's rent: 12,000 × 20 ÷ 51 = **₹4,705.88**

Together that is exactly ₹12,000.00.

### Why person-days, not "days in the month"

Dividing by person-days means the landlord is always paid in full, even if the flat was partly empty. The people who were there cover the gap in proportion to how long they stayed.

### Exactness

All arithmetic is in integer paise. Leftover paise are given out using the largest-remainder method, so shares always sum to the bill. The logic is in `server/src/calc.js` and is tested in `server/test/calc.test.js`.

### Warnings

The statement flags inconsistent input rather than guessing: a current reading lower than the previous one, sub-meter units that exceed the main meter, or a month where nobody has any days stayed.

---

## Data model

Three collections' worth of data, with roommates embedded inside bills.

```
BillRoom
  roomCode   String, unique, 6 chars
  name       String

Bill                                   (one per room per month)
  room       ref → BillRoom
  month      "YYYY-MM"                 (unique together with room)
  rent, gas, wifi
  electricity { mode: equal|submeter, total, mainUnits }
  roommates  [ Roommate ]              (embedded sub-documents)

Roommate
  name, daysStayed
  meterPrev, meterCurr
  status     Pending | Paid
  upiRef     String (optional)
  paidAt     Date
```

---

## API reference

Base path: `/api`

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/rooms` | Create a room and its first bill. Body: `name`, `month`, `roommates[]` |
| `GET` | `/rooms/:code` | Room details and the list of its bills |
| `POST` | `/rooms/:code/bills` | Add a month. Body: `month`. Carries over charges, roommates and readings |
| `GET` | `/rooms/:code/bills/:id` | A bill plus its calculated split |
| `PUT` | `/rooms/:code/bills/:id` | Save charges and the roommate list. Payment state is ignored here |
| `PATCH` | `/rooms/:code/bills/:id/roommates/:rid/payment` | Body: `status` (`Pending`/`Paid`), optional `upiRef` |
| `GET` | `/health` | Liveness check |

Errors come back as `{ "error": "message" }` with an appropriate status code (400, 404, 409, 500).

---

## Project structure

```
meter-split/
├── package.json              root scripts (install:all, dev, test, build, start)
├── server/
│   ├── .env.example
│   ├── src/
│   │   ├── index.js          Express app and MongoDB connection
│   │   ├── calc.js           the split calculator (pure functions)
│   │   ├── models/
│   │   │   ├── BillRoom.js
│   │   │   └── Bill.js       includes the embedded roommate schema
│   │   └── routes/rooms.js   all endpoints and input sanitising
│   └── test/calc.test.js
└── client/
    ├── vite.config.js        dev proxy for /api
    └── src/
        ├── main.jsx, App.jsx
        ├── api.js            fetch wrapper
        ├── format.js         currency, month and clipboard helpers
        ├── styles.css
        ├── pages/            Home.jsx, Room.jsx
        └── components/       Charges.jsx, Roster.jsx, Statement.jsx
```

---

## Design decisions

- **The room code is the access control.** Codes are random, 6 characters, and avoid look-alike characters (no `0/O`, `1/I`). This is the deliberate trade-off of having no login: anyone with the link can edit that room, so share it only with your flatmates.
- **Payment status has its own endpoint.** Saving the charges never touches Paid/Pending, so one person editing rent cannot overwrite another person's payment.
- **The server owns the calculation.** The client sends raw inputs and displays what the server computes, so there is a single source of truth for the maths.
- **Autosave with a debounce.** Changes are sent 600 ms after you stop typing. Responses that arrive out of order are discarded.
- **Polling, not websockets.** The room page refreshes every 8 seconds, and pauses while you are editing, which keeps the stack minimal.
- **Input is sanitised on the server.** Numbers are clamped, names are trimmed and length-limited, days are capped at the month's length, and room size is limited to 20 people.

---

## Production build

```bash
npm run build      # builds the React app into client/dist
npm start          # Express serves the API and the built app on PORT (default 5000)
```

Then open http://localhost:5000. For hosting, set `MONGO_URI` and `PORT` as environment variables on your platform.

---

## Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| `MongoDB connection failed` on startup | MongoDB isn't running, or `MONGO_URI` is wrong. For Atlas, make sure your IP is allowed under *Network Access* and the password is URL-encoded |
| Page loads but creating a room fails | The API isn't running. Check the `api` output in the terminal, or open http://localhost:5000/api/health |
| `EADDRINUSE: address already in use :::5000` | Another program is using port 5000. Change `PORT` in `server/.env` and the proxy target in `client/vite.config.js` |
| `npm run dev` says `concurrently` not found | Run `npm run install:all` from the project root first |
| "No room with that code" | Codes are not case-sensitive, but check for typos. Rooms live in the database you are connected to |
| "Copy link" fails | Some browsers block clipboard access on plain `http` addresses other than `localhost`. Copy from the address bar instead |
| Changes seem to disappear | Wait for "All changes saved" before closing the tab. If it shows "Could not save", press *Retry* |