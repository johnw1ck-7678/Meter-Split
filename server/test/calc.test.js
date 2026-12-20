import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBill, daysInMonth, distribute } from '../src/calc.js';

const person = (name, days, prev = 0, curr = 0) => ({
  _id: name, name, daysStayed: days, meterPrev: prev, meterCurr: curr,
});
const bill = (over) => ({
  month: '2026-12', rent: 0, gas: 0, wifi: 0,
  electricity: { mode: 'equal', total: 0, mainUnits: 0 },
  roommates: [], ...over,
});

test('days in month, including leap years', () => {
  assert.equal(daysInMonth('2026-12'), 31);
  assert.equal(daysInMonth('2026-02'), 28);
  assert.equal(daysInMonth('2028-02'), 29);
});

test('distribute never loses a paisa', () => {
  const parts = distribute(10000, [1, 1, 1]);
  assert.equal(parts.reduce((a, b) => a + b, 0), 10000);
});

test('rent is prorated by days stayed', () => {
  const r = computeBill(bill({ rent: 3000, roommates: [person('A', 30), person('B', 15)] }));
  assert.equal(r.shares[0].rent, 2000);
  assert.equal(r.shares[1].rent, 1000);
});

test('equal electricity split follows days stayed', () => {
  const r = computeBill(bill({
    electricity: { mode: 'equal', total: 900, mainUnits: 0 },
    roommates: [person('A', 31), person('B', 31), person('C', 31)],
  }));
  assert.deepEqual(r.shares.map((s) => s.electricity), [300, 300, 300]);
});

test('sub-meter: own units at main rate, remainder shared by days', () => {
  const r = computeBill(bill({
    electricity: { mode: 'submeter', total: 1000, mainUnits: 100 },
    roommates: [person('A', 30, 100, 130), person('B', 30, 50, 70)],
  }));
  // rate = 10/unit. A own 300, B own 200, common 500 -> 250 each
  assert.equal(r.shares[0].electricity, 550);
  assert.equal(r.shares[1].electricity, 450);
});

test('grand total equals the sum of all charges', () => {
  const r = computeBill(bill({
    rent: 12345.67, gas: 333.33, wifi: 799,
    electricity: { mode: 'equal', total: 2111.11, mainUnits: 0 },
    roommates: [person('A', 31), person('B', 17), person('C', 9)],
  }));
  assert.equal(r.totals.grand, Math.round((12345.67 + 333.33 + 799 + 2111.11) * 100) / 100);
});

test('no days stayed produces a warning, not a crash', () => {
  const r = computeBill(bill({ rent: 100, roommates: [person('A', 0)] }));
  assert.ok(r.warnings.length > 0);
  assert.equal(r.shares[0].total, 0);
});
