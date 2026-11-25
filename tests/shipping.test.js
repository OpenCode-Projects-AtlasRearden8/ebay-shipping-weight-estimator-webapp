import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DIM_PRESETS,
  LB_PER_KG,
  calculateContents,
  calculateParcel,
  customDivisorFromImperial,
  customDivisorToImperial,
  fromInches,
  fromPounds,
  roundUpTo,
  toInches,
  toPounds,
  validateParcel,
} from '../src/shipping.js';

const closeTo = (actual, expected, tolerance = 1e-9) => {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `Expected ${actual} to be within ${tolerance} of ${expected}`,
  );
};

const validInput = () => ({
  items: [
    { name: 'Camera', weight: 2, unit: 'lb', quantity: 1 },
  ],
  dimensions: { length: 12, width: 10, height: 8, unit: 'in' },
  boxWeight: { value: 0.75, unit: 'lb' },
  suppliesWeight: { value: 4, unit: 'oz' },
  bufferPercent: 10,
  divisor: 166,
  roundingIncrement: 1,
  applyDimWeight: true,
});

test('converts between supported weight units', () => {
  assert.equal(toPounds(16, 'oz'), 1);
  assert.equal(toPounds(1, 'lb'), 1);
  closeTo(toPounds(1000, 'g'), LB_PER_KG);
  assert.equal(toPounds(1, 'kg'), LB_PER_KG);
  assert.equal(fromPounds(1, 'oz'), 16);
  assert.equal(fromPounds(1, 'lb'), 1);
  closeTo(fromPounds(1, 'g'), 1000 / LB_PER_KG);
  closeTo(fromPounds(1, 'kg'), 1 / LB_PER_KG);
});

test('converts between inches and centimeters', () => {
  closeTo(toInches(2.54, 'cm'), 1);
  closeTo(fromInches(1, 'cm'), 2.54);
  closeTo(toInches(1, 'in'), 1);
  closeTo(fromInches(1, 'in'), 1);
});

test('rejects unsupported units', () => {
  assert.throws(() => toPounds(1, 'stone'), RangeError);
  assert.throws(() => toInches(1, 'feet'), RangeError);
  assert.throws(() => fromPounds(1, 'stone'), RangeError);
});

test('rounds up to an increment without floating point overshoot', () => {
  assert.equal(roundUpTo(3, 1), 3);
  assert.equal(roundUpTo(3.000000001, 1), 3);
  assert.equal(roundUpTo(3.01, 1), 4);
  assert.equal(roundUpTo(2.2, 0.5), 2.5);
  assert.equal(roundUpTo(0.51, 0.5), 1);
  assert.equal(roundUpTo(0, 1), 0);
  assert.throws(() => roundUpTo(1, 0), RangeError);
  assert.throws(() => roundUpTo(1, -1), RangeError);
});

test('sums mixed-unit contents and quantities', () => {
  const contents = calculateContents([
    { weight: 8, unit: 'oz', quantity: 2 },
    { weight: 1.5, unit: 'lb', quantity: 1 },
    { weight: 500, unit: 'g', quantity: 1 },
  ]);

  closeTo(contents.weightLb, 1 + 1.5 + 0.5 * LB_PER_KG);
  assert.equal(contents.quantity, 4);
});

test('calculates the actual parcel weight with packaging and buffer', () => {
  const result = calculateParcel(validInput());

  closeTo(result.contentsWeightLb, 2);
  closeTo(result.boxWeightLb, 0.75);
  closeTo(result.suppliesWeightLb, 0.25);
  closeTo(result.bufferWeightLb, 0.2);
  closeTo(result.actualWeightLb, 3.2);
  closeTo(result.boxVolumeIn3, 960);
  closeTo(result.boxVolumeFt3, 960 / 1728);
});

test('calculates dimensional weight and uses the greater billable weight', () => {
  const result = calculateParcel(validInput());

  closeTo(result.dimensionalWeightLb, 960 / 166);
  closeTo(result.billableBaseWeightLb, 960 / 166);
  assert.equal(result.billableWeightLb, 6);
  assert.equal(result.driver, 'dimensional');
  assert.equal(result.dimensionalDrives, true);
});

test('uses actual weight when it is greater than dimensional weight', () => {
  const input = validInput();
  input.items = [{ weight: 50, unit: 'lb', quantity: 1 }];
  input.boxWeight = { value: 2, unit: 'lb' };
  input.suppliesWeight = { value: 1, unit: 'lb' };

  const result = calculateParcel(input);

  closeTo(result.actualWeightLb, 58);
  assert.equal(result.driver, 'actual');
  assert.equal(result.billableWeightLb, 58);
});

test('can ignore dimensional weight while still reporting it', () => {
  const input = validInput();
  input.applyDimWeight = false;

  const result = calculateParcel(input);

  assert.equal(result.dimEnabled, false);
  assert.equal(result.driver, 'actual');
  closeTo(result.dimensionalWeightLb, 960 / 166);
  assert.equal(result.billableWeightLb, 4);
});

test('metric inputs produce the same canonical result as imperial inputs', () => {
  const metricInput = {
    items: [{ name: 'Kit', weight: 1, unit: 'kg', quantity: 1 }],
    dimensions: { length: 30, width: 20, height: 10, unit: 'cm' },
    boxWeight: { value: 0.5, unit: 'kg' },
    suppliesWeight: { value: 100, unit: 'g' },
    bufferPercent: 8,
    divisor: DIM_PRESETS.usps.divisorIn3PerLb,
    roundingIncrement: 1,
    applyDimWeight: true,
  };

  const imperialInput = {
    items: [
      { name: 'Kit', weight: LB_PER_KG, unit: 'lb', quantity: 1 },
    ],
    dimensions: {
      length: 30 / 2.54,
      width: 20 / 2.54,
      height: 10 / 2.54,
      unit: 'in',
    },
    boxWeight: { value: 0.5 * LB_PER_KG, unit: 'lb' },
    suppliesWeight: { value: 0.1 * LB_PER_KG, unit: 'lb' },
    bufferPercent: 8,
    divisor: DIM_PRESETS.usps.divisorIn3PerLb,
    roundingIncrement: 1,
    applyDimWeight: true,
  };

  const metric = calculateParcel(metricInput);
  const imperial = calculateParcel(imperialInput);

  closeTo(metric.contentsWeightLb, imperial.contentsWeightLb);
  closeTo(metric.actualWeightLb, imperial.actualWeightLb);
  closeTo(metric.dimensionalWeightLb, imperial.dimensionalWeightLb);
  assert.equal(metric.billableWeightLb, imperial.billableWeightLb);
});

test('converts custom divisors between imperial and metric', () => {
  const metric = customDivisorFromImperial(166, 'metric');
  closeTo(metric, 166 * 2.54 ** 3 * LB_PER_KG, 1e-9);
  const imperial = customDivisorToImperial(metric, 'metric');
  closeTo(imperial, 166, 1e-9);
  assert.equal(customDivisorToImperial(139, 'imperial'), 139);
});

test('returns no errors for a valid parcel', () => {
  assert.deepEqual(validateParcel(validInput()), []);
});

test('validates crowded parcel inputs', () => {
  const errors = validateParcel({
    items: [
      { name: '', weight: 0, unit: 'lb', quantity: 0 },
      { name: 'Odd', weight: 2, unit: 'stone', quantity: 1.5 },
    ],
    dimensions: { length: 0, width: -2, height: 8, unit: 'feet' },
    boxWeight: { value: -1, unit: 'lb' },
    suppliesWeight: { value: 2, unit: 'stone' },
    bufferPercent: 51,
    divisor: 0,
    roundingIncrement: 0,
  });

  assert.ok(errors.length >= 8);
  assert.ok(errors.some((message) => message.includes('Item 1')));
  assert.ok(errors.some((message) => message.includes('dimension unit')));
  assert.ok(errors.some((message) => message.includes('Packing buffer')));
  assert.ok(errors.some((message) => message.includes('divisor')));
});

test('requires at least one item', () => {
  const input = validInput();
  input.items = [];
  const errors = validateParcel(input);
  assert.ok(errors.some((message) => message.includes('at least one item')));
});
