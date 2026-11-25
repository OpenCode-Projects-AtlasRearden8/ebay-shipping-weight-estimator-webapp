import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatBoxDimensions,
  formatItemCount,
  formatNumber,
  formatVolume,
  formatWeight,
  formatWeightDisplay,
} from '../src/format.js';

test('formats imperial weights for people', () => {
  assert.equal(formatWeight(0, 'imperial'), '0 oz');
  assert.equal(formatWeight(0.5, 'imperial'), '8 oz');
  assert.equal(formatWeight(1, 'imperial'), '1 lb');
  assert.equal(formatWeight(1.25, 'imperial'), '1 lb 4 oz');
  assert.equal(formatWeight(1.999, 'imperial'), '2 lb');
});

test('formats metric weights for people', () => {
  assert.equal(formatWeight(0, 'metric'), '0 g');
  assert.equal(formatWeight(0.5, 'metric'), '227 g');
  assert.equal(formatWeight(2.2046226218487757, 'metric'), '1 kg');
  assert.equal(formatWeight(3, 'metric'), '1.36 kg');
});

test('formats the large billable display', () => {
  assert.deepEqual(formatWeightDisplay(6, 'imperial'), {
    main: '6',
    unit: 'lb',
  });
  assert.deepEqual(formatWeightDisplay(1.25, 'imperial'), {
    main: '1',
    unit: 'lb 4 oz',
  });
  assert.deepEqual(formatWeightDisplay(0.5, 'imperial'), {
    main: '8',
    unit: 'oz',
  });
  assert.deepEqual(formatWeightDisplay(1.36, 'metric'), {
    main: '0.62',
    unit: 'kg',
  });
});

test('formats dimensions, volumes, and counts', () => {
  const dimensions = { length: 12, width: 10, height: 8 };
  assert.equal(formatBoxDimensions(dimensions, 'in'), '12 × 10 × 8 in');
  assert.equal(
    formatBoxDimensions(dimensions, 'cm'),
    '30.48 × 25.4 × 20.32 cm',
  );
  assert.equal(formatVolume(1728, 'imperial'), '1,728 in³ · 1 ft³');
  assert.equal(formatVolume(1000, 'metric'), '16,387 cm³ · 16.39 L');
  assert.equal(formatItemCount(0), '0 items');
  assert.equal(formatItemCount(1), '1 item');
  assert.equal(formatItemCount(2), '2 items');
  assert.equal(formatNumber(1234.567, 1), '1,234.6');
});
