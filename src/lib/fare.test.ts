import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { calculateFare, type FareInput } from './fare';
const base: FareInput = {baseFare: 10000, vehicleBps: 12000, surgeBps: 15000, distanceFee: 500,
  peakFee: 100, adjustment: 0, addOns: [400], taxBps: 1800, discount: 1000, minFare: 0, maxFare: 100000};
test('calculates and snapshots the complete fare', () => assert.equal(calculateFare(base).final_total, 21240));
test('clamps discount to subtotal', () => assert.equal(calculateFare({...base, discount: 100000}).final_total, 0));
test('applies caps after tax', () => assert.equal(calculateFare({...base, maxFare: 20000}).cap_adjustment, -1240));
test('rejects invalid values', () => assert.throws(() => calculateFare({...base, taxBps: -1})));
