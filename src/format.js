import {
  CM3_PER_LITER,
  CM_PER_IN,
  IN3_PER_FT3,
  LB_PER_KG,
  fromInches,
} from './shipping.js';

const numberFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

export function formatNumber(value, maxFractionDigits = 2) {
  if (!Number.isFinite(value)) return '—';
  const rounded = Number(value.toFixed(maxFractionDigits));
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: maxFractionDigits,
  }).format(rounded);
}

export function formatWeight(lb, system = 'imperial') {
  if (!Number.isFinite(lb)) return '—';

  if (system === 'metric') {
    const kg = lb / LB_PER_KG;
    if (Math.abs(kg) < 0.0005) return '0 g';
    if (kg < 1) return `${formatNumber(kg * 1000, 0)} g`;
    return `${formatNumber(kg, 2)} kg`;
  }

  const ounces = lb * 16;
  if (Math.abs(ounces) < 0.005) return '0 oz';
  if (lb < 1) return `${formatNumber(ounces, 1)} oz`;

  const wholePounds = Math.floor(lb + 1e-9);
  const remainderOunces = (lb - wholePounds) * 16;

  if (remainderOunces >= 15.95) {
    return `${formatNumber(wholePounds + 1, 0)} lb`;
  }
  if (remainderOunces < 0.05) {
    return `${formatNumber(wholePounds, 0)} lb`;
  }
  return `${formatNumber(wholePounds, 0)} lb ${formatNumber(remainderOunces, 1)} oz`;
}

export function formatWeightDisplay(lb, system = 'imperial') {
  if (!Number.isFinite(lb)) return { main: '—', unit: '' };

  if (system === 'metric') {
    const kg = lb / LB_PER_KG;
    if (kg < 0.1) {
      return { main: formatNumber(kg * 1000, 0), unit: 'g' };
    }
    return { main: formatNumber(kg, 2), unit: 'kg' };
  }

  if (lb < 1) {
    return { main: formatNumber(lb * 16, 1), unit: 'oz' };
  }

  const wholePounds = Math.floor(lb + 1e-9);
  const remainderOunces = (lb - wholePounds) * 16;
  if (remainderOunces >= 15.95) {
    return { main: formatNumber(wholePounds + 1, 0), unit: 'lb' };
  }
  if (remainderOunces < 0.05) {
    return { main: formatNumber(wholePounds, 0), unit: 'lb' };
  }
  return {
    main: formatNumber(wholePounds, 0),
    unit: `lb ${formatNumber(remainderOunces, 1)} oz`,
  };
}

export function formatBoxDimensions(dimensionsIn, unit = 'in') {
  const values = ['length', 'width', 'height'].map((key) =>
    formatNumber(fromInches(dimensionsIn[key], unit), 2),
  );
  return `${values.join(' × ')} ${unit}`;
}

export function formatVolume(volumeIn3, system = 'imperial') {
  if (system === 'metric') {
    const volumeCm3 = volumeIn3 * CM_PER_IN ** 3;
    return `${formatNumber(volumeCm3, 0)} cm³ · ${formatNumber(volumeCm3 / CM3_PER_LITER, 2)} L`;
  }
  return `${numberFormatter.format(Math.round(volumeIn3))} in³ · ${formatNumber(volumeIn3 / IN3_PER_FT3, 2)} ft³`;
}

export function formatItemCount(count) {
  return `${formatNumber(count, 0)} ${count === 1 ? 'item' : 'items'}`;
}
