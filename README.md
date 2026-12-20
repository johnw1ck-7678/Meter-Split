# MeterSplit

Split a flat's monthly bills (rent, electricity, gas, Wi-Fi) by who was actually there.
No accounts, no login, no JWT. Someone creates a **bill room**, shares the link
(`/room/ABC123`), and everyone opens it directly.

Stack: MongoDB, Express, React (Vite), Node.

## Run it

You need Node 18+ and a MongoDB instance (local, or an Atlas connection string).

```bash
npm run install:all                      # root, server and client dependencies
cp server/.env.example server/.env       # edit MONGO_URI if needed
npm run dev                              # API on :5000, web app on :5173
```

Open http://localhost:5173.

Other scripts: `npm test` (calculator tests, no database needed), `npm run build`
(then `npm start` serves the built app and the API together from port 5000).

## How the split works

| Charge | Rule |
| --- | --- |
| Rent, gas, Wi-Fi | Split by **days stayed**. Each share is `amount x days / total person-days`. |
| Electricity, equal | Same, by days stayed. |
| Electricity, sub-meter | Rate = total bill / main meter units. Each person pays `own units x rate`. The rest (common areas, rounding) is split by days stayed. |

Because shares are based on person-days, the bill is always fully collected even when
the flat is partly empty. All money is computed in paise and leftovers are handed out by
largest remainder, so shares always add up to the bill exactly. The logic lives in
`server/src/calc.js` and is covered by `server/test/calc.test.js`.

## Data model (MongoDB)

- **BillRoom**: `roomCode` (unique, 6 characters), `name`
- **Bill**: `room` (ref), `month` (`YYYY-MM`, unique per room), `rent`, `gas`, `wifi`,
  `electricity { mode, total, mainUnits }`, and embedded **roommates**
- **Roommate** (embedded sub-document): `name`, `daysStayed`, `meterPrev`, `meterCurr`,
  `status` (`Pending` | `Paid`), `upiRef`, `paidAt`

## API

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/rooms` | Create room and first bill. Body: `name`, `month`, `roommates[]` |
| GET | `/api/rooms/:code` | Room info and list of its bills |
| POST | `/api/rooms/:code/bills` | Add a month (carries over charges, roommates and last readings) |
| GET | `/api/rooms/:code/bills/:id` | Bill plus the calculated split |
| PUT | `/api/rooms/:code/bills/:id` | Save charges and roommates (payment state is ignored here) |
| PATCH | `/api/rooms/:code/bills/:id/roommates/:rid/payment` | Set `Pending`/`Paid` and optional `upiRef` |

## Behaviour worth knowing

- The room page autosaves 600 ms after you stop typing and polls every 8 seconds, so
  payment changes from other roommates appear without a refresh (polling pauses while
  you are editing).
- Payment state has its own endpoint, so one person saving charges can never overwrite
  another person's Paid toggle.
- Access control is the room code itself. Anyone with the link can edit that room, which
  is the intended trade-off of having no login. Codes are random and avoid look-alike
  characters.

## Layout

```
server/  src/index.js  src/calc.js  src/models/  src/routes/rooms.js  test/
client/  src/pages/Home.jsx  src/pages/Room.jsx  src/components/  src/styles.css
```
