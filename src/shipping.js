export const OZ_PER_LB = 16;
export const GRAMS_PER_KG = 1000;
export const LB_PER_KG = 2.2046226218487757;
export const CM_PER_IN = 2.54;
export const IN3_PER_FT3 = 1728;
export const CM3_PER_LITER = 1000;

const WEIGHT_TO_LB = Object.freeze({
  oz: 1 / OZ_PER_LB,
  lb: 1,
  g: LB_PER_KG / GRAMS_PER_KG,
  kg: LB_PER_KG,
});

const DIMENSION_TO_IN = Object.freeze({
  in: 1,
  cm: 1 / CM_PER_IN,
});

export const WEIGHT_UNITS = Object.freeze(Object.keys(WEIGHT_TO_LB));
export const DIMENSION_UNITS = Object.freeze(Object.keys(DIMENSION_TO_IN));

export const DIM_PRESETS = Object.freeze({
  usps: Object.freeze({
    label: 'USPS',
    divisorIn3PerLb: 166,
    imperial: 166,
    metric: 6000,
  }),
  ups: Object.freeze({
    label: 'UPS / FedEx',
    divisorIn3PerLb: 139,
    imperial: 139,
    metric: 5000,
  }),
});

export function isWeightUnit(unit) {
  return Object.hasOwn(WEIGHT_TO_LB, unit);
}

export function isDimensionUnit(unit) {
  return Object.hasOwn(DIMENSION_TO_IN, unit);
}

export function toPounds(value, unit) {
  if (!isWeightUnit(unit)) {
    throw new RangeError(`Unsupported weight unit: ${unit}`);
  }
  return Number(value) * WEIGHT_TO_LB[unit];
}

export function fromPounds(value, unit) {
  if (!isWeightUnit(unit)) {
    throw new RangeError(`Unsupported weight unit: ${unit}`);
  }
  return Number(value) / WEIGHT_TO_LB[unit];
}

export function convertWeight(value, fromUnit, toUnit) {
  return fromPounds(toPounds(value, fromUnit), toUnit);
}

export function toInches(value, unit) {
  if (!isDimensionUnit(unit)) {
    throw new RangeError(`Unsupported dimension unit: ${unit}`);
  }
  return Number(value) * DIMENSION_TO_IN[unit];
}

export function fromInches(value, unit) {
  if (!isDimensionUnit(unit)) {
    throw new RangeError(`Unsupported dimension unit: ${unit}`);
  }
  return Number(value) / DIMENSION_TO_IN[unit];
}

export function convertDimension(value, fromUnit, toUnit) {
  return fromInches(toInches(value, fromUnit), toUnit);
}

export function customDivisorToImperial(value, system = 'imperial') {
  const numeric = Number(value);
  if (system === 'metric') {
    return numeric / (CM_PER_IN ** 3 * LB_PER_KG);
  }
  return numeric;
}

export function customDivisorFromImperial(value, system = 'imperial') {
  const numeric = Number(value);
  if (system === 'metric') {
    return numeric * CM_PER_IN ** 3 * LB_PER_KG;
  }
  return numeric;
}

export function roundUpTo(value, increment) {
  if (!Number.isFinite(value) || !Number.isFinite(increment) || increment <= 0) {
    throw new RangeError('A positive numeric increment is required.');
  }
  if (value <= 0) return 0;
  const steps = Math.ceil(value / increment - 1e-9);
  return Math.round(steps * increment * 1e9) / 1e9;
}

export function calculateContents(items = []) {
  let weightLb = 0;
  let quantity = 0;

  for (const item of items) {
    const itemQuantity = Number(item.quantity ?? 1);
    weightLb += toPounds(item.weight, item.unit) * itemQuantity;
    quantity += itemQuantity;
  }

  return { weightLb, quantity };
}

export function calculateParcel(input) {
  const {
    items = [],
    dimensions = {},
    boxWeight = { value: 0, unit: 'lb' },
    suppliesWeight = { value: 0, unit: 'lb' },
    bufferPercent = 0,
    divisor = 166,
    roundingIncrement = 1,
    applyDimWeight = true,
  } = input;

  const contents = calculateContents(items);
  const lengthIn = toInches(dimensions.length, dimensions.unit);
  const widthIn = toInches(dimensions.width, dimensions.unit);
  const heightIn = toInches(dimensions.height, dimensions.unit);

  const boxVolumeIn3 = lengthIn * widthIn * heightIn;
  const boxVolumeFt3 = boxVolumeIn3 / IN3_PER_FT3;
  const boxVolumeCm3 = boxVolumeIn3 * CM_PER_IN ** 3;
  const boxVolumeLiters = boxVolumeCm3 / CM3_PER_LITER;

  const dimensionalWeightLb = divisor > 0 ? boxVolumeIn3 / divisor : 0;
  const boxWeightLb = toPounds(boxWeight.value, boxWeight.unit);
  const suppliesWeightLb = toPounds(suppliesWeight.value, suppliesWeight.unit);
  const bufferWeightLb = contents.weightLb * (Number(bufferPercent) / 100);
  const actualWeightLb =
    contents.weightLb + boxWeightLb + suppliesWeightLb + bufferWeightLb;

  const dimEnabled = applyDimWeight !== false;
  const billableBaseWeightLb = dimEnabled
    ? Math.max(actualWeightLb, dimensionalWeightLb)
    : actualWeightLb;
  const billableWeightLb = roundUpTo(billableBaseWeightLb, roundingIncrement);
  const dimensionalDrives =
    dimEnabled && dimensionalWeightLb > actualWeightLb;

  return {
    contentsWeightLb: contents.weightLb,
    contentsQuantity: contents.quantity,
    boxWeightLb,
    suppliesWeightLb,
    bufferWeightLb,
    actualWeightLb,
    dimensionalWeightLb,
    billableBaseWeightLb,
    billableWeightLb,
    roundingIncrementLb: Number(roundingIncrement),
    dimEnabled,
    dimensionalDrives,
    driver: dimensionalDrives ? 'dimensional' : 'actual',
    boxVolumeIn3,
    boxVolumeFt3,
    boxVolumeCm3,
    boxVolumeLiters,
  };
}

export function validateParcel(input) {
  const errors = [];
  const items = Array.isArray(input?.items) ? input.items : [];

  if (items.length === 0) {
    errors.push('Add at least one item to the box.');
  }

  items.forEach((item, index) => {
    const itemLabel = item.name?.trim() || `Item ${index + 1}`;
    const weight = Number(item.weight);
    const quantity = Number(item.quantity ?? 1);

    if (!isWeightUnit(item.unit)) {
      errors.push(`${itemLabel} has an unsupported weight unit.`);
    } else if (!Number.isFinite(weight) || weight <= 0) {
      errors.push(`${itemLabel} needs a weight greater than 0.`);
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      errors.push(`${itemLabel} quantity must be a whole number of 1 or more.`);
    }
  });

  const dimensions = input?.dimensions ?? {};
  const dimensionChecks = [
    ['length', 'Length'],
    ['width', 'Width'],
    ['height', 'Height'],
  ];

  if (!isDimensionUnit(dimensions.unit)) {
    errors.push('Choose a supported box dimension unit.');
  } else {
    for (const [key, label] of dimensionChecks) {
      const value = Number(dimensions[key]);
      if (!Number.isFinite(value) || value <= 0) {
        errors.push(`${label} must be greater than 0.`);
      }
    }
  }

  for (const [key, label] of [
    ['boxWeight', 'Box weight'],
    ['suppliesWeight', 'Packing supplies weight'],
  ]) {
    const weight = input?.[key] ?? { value: 0, unit: 'lb' };
    const value = Number(weight.value);
    if (!isWeightUnit(weight.unit)) {
      errors.push(`${label} has an unsupported weight unit.`);
    } else if (!Number.isFinite(value) || value < 0) {
      errors.push(`${label} must be 0 or more.`);
    }
  }

  const bufferPercent = Number(input?.bufferPercent);
  if (!Number.isFinite(bufferPercent) || bufferPercent < 0 || bufferPercent > 50) {
    errors.push('Packing buffer must be between 0 and 50%.');
  }

  const divisor = Number(input?.divisor);
  if (!Number.isFinite(divisor) || divisor <= 0) {
    errors.push('Dimensional weight divisor must be greater than 0.');
  }

  const roundingIncrement = Number(input?.roundingIncrement);
  if (!Number.isFinite(roundingIncrement) || roundingIncrement <= 0) {
    errors.push('Rounding increment must be greater than 0.');
  }

  return errors;
}
