import { Router } from 'express';
import crypto from 'node:crypto';
import BillRoom from '../models/BillRoom.js';
import Bill from '../models/Bill.js';
import { computeBill, daysInMonth } from '../calc.js';

const router = Router();

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const OID_RE = /^[a-f0-9]{24}$/i;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const httpError = (status, message) => Object.assign(new Error(message), { status });
const newCode = () => Array.from({ length: 6 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1e9, Math.max(0, n)) : 0;
};
const text = (v, max) => String(v ?? '').trim().slice(0, max);

async function findRoom(code) {
  const room = await BillRoom.findOne({ roomCode: String(code).toUpperCase() });
  if (!room) throw httpError(404, 'No room with that code');
  return room;
}

async function findBill(room, id) {
  const bill = OID_RE.test(id) ? await Bill.findOne({ _id: id, room: room._id }) : null;
  if (!bill) throw httpError(404, 'Bill not found');
  return bill;
}

const view = (bill) => {
  const plain = bill.toObject();
  return { bill: plain, computed: computeBill(plain) };
};

// Create a room (and its first bill)
router.post('/', wrap(async (req, res) => {
  const name = text(req.body.name, 60);
  if (!name) throw httpError(400, 'Give the room a name');
  const month = MONTH_RE.test(req.body.month) ? req.body.month : new Date().toISOString().slice(0, 7);

  let room = null;
  for (let i = 0; i < 6 && !room; i++) {
    try {
      room = await BillRoom.create({ roomCode: newCode(), name });
    } catch (err) {
      if (err.code !== 11000) throw err; // only retry on duplicate code
    }
  }
  if (!room) throw httpError(500, 'Could not generate a room code, please try again');

  const names = (Array.isArray(req.body.roommates) ? req.body.roommates : [])
    .map((n) => text(n, 40)).filter(Boolean).slice(0, 20);
  const days = daysInMonth(month);
  await Bill.create({ room: room._id, month, roommates: names.map((n) => ({ name: n, daysStayed: days })) });

  res.status(201).json({ roomCode: room.roomCode });
}));

// Room + list of its bills
router.get('/:code', wrap(async (req, res) => {
  const room = await findRoom(req.params.code);
  const bills = await Bill.find({ room: room._id }).sort({ month: -1 }).select('month');
  res.json({
    room: { roomCode: room.roomCode, name: room.name },
    bills: bills.map((b) => ({ _id: b._id, month: b.month })),
  });
}));

// New month's bill, carrying over rent/gas/wifi, roommates and last meter readings
router.post('/:code/bills', wrap(async (req, res) => {
  const room = await findRoom(req.params.code);
  const month = req.body.month;
  if (!MONTH_RE.test(month)) throw httpError(400, 'Pick a valid month');
  if (await Bill.exists({ room: room._id, month })) throw httpError(409, 'There is already a bill for that month');

  const last = await Bill.findOne({ room: room._id }).sort({ month: -1 });
  const days = daysInMonth(month);
  const bill = await Bill.create({
    room: room._id,
    month,
    rent: last?.rent ?? 0,
    gas: last?.gas ?? 0,
    wifi: last?.wifi ?? 0,
    electricity: { mode: last?.electricity?.mode ?? 'equal', total: 0, mainUnits: 0 },
    roommates: (last?.roommates ?? []).map((r) => ({
      name: r.name,
      daysStayed: days,
      meterPrev: r.meterCurr,
      meterCurr: r.meterCurr,
    })),
  });
  res.status(201).json(view(bill));
}));

router.get('/:code/bills/:id', wrap(async (req, res) => {
  const room = await findRoom(req.params.code);
  res.json(view(await findBill(room, req.params.id)));
}));

// Edit charges and the roommate list. Payment state is never taken from the
// client here; it only changes through the payment endpoint below.
router.put('/:code/bills/:id', wrap(async (req, res) => {
  const room = await findRoom(req.params.code);
  const bill = await findBill(room, req.params.id);
  const b = req.body || {};
  const totalDays = daysInMonth(bill.month);

  bill.rent = num(b.rent);
  bill.gas = num(b.gas);
  bill.wifi = num(b.wifi);
  const e = b.electricity || {};
  bill.electricity = {
    mode: e.mode === 'submeter' ? 'submeter' : 'equal',
    total: num(e.total),
    mainUnits: num(e.mainUnits),
  };

  const existing = new Map(bill.roommates.map((r) => [String(r._id), r]));
  const seen = new Set();
  bill.roommates = (Array.isArray(b.roommates) ? b.roommates : []).slice(0, 20).map((r) => {
    const id = String(r?._id ?? '');
    const prev = existing.get(id);
    const item = {
      name: text(r?.name, 40) || 'Roommate',
      daysStayed: Math.min(totalDays, Math.round(num(r?.daysStayed))),
      meterPrev: num(r?.meterPrev),
      meterCurr: num(r?.meterCurr),
    };
    if (prev) Object.assign(item, { status: prev.status, upiRef: prev.upiRef, paidAt: prev.paidAt });
    if (OID_RE.test(id) && !seen.has(id)) {
      item._id = id;
      seen.add(id);
    }
    return item;
  });

  await bill.save();
  res.json(view(bill));
}));

// Roommates flip their own Pending/Paid state, with an optional UPI reference
router.patch('/:code/bills/:id/roommates/:rid/payment', wrap(async (req, res) => {
  const room = await findRoom(req.params.code);
  const bill = await findBill(room, req.params.id);
  const person = OID_RE.test(req.params.rid) ? bill.roommates.id(req.params.rid) : null;
  if (!person) throw httpError(404, 'Roommate not found');

  const status = req.body.status === 'Paid' ? 'Paid' : 'Pending';
  if (status !== person.status) person.paidAt = status === 'Paid' ? new Date() : null;
  person.status = status;
  person.upiRef = status === 'Paid' ? text(req.body.upiRef, 40) : '';

  await bill.save();
  res.json(view(bill));
}));

export default router;
