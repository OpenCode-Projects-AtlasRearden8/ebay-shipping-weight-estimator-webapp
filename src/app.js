import {
  DIM_PRESETS,
  calculateParcel,
  customDivisorFromImperial,
  customDivisorToImperial,
  fromInches,
  fromPounds,
  toInches,
  toPounds,
  validateParcel,
} from './shipping.js';
import {
  formatBoxDimensions,
  formatItemCount,
  formatNumber,
  formatVolume,
  formatWeight,
  formatWeightDisplay,
} from './format.js';
import {
  PRESET_KEY,
  createPreset,
  isStorageAvailable,
  loadDraft,
  loadPresets,
  removePreset,
  saveDraft,
  savePreset,
} from './storage.js';

const ROUNDING_OPTIONS = {
  imperial: [
    { valueLb: 1, label: '1 lb' },
    { valueLb: 0.5, label: '0.5 lb' },
    { valueLb: 0.1, label: '0.1 lb' },
  ],
  metric: [
    { valueLb: toPounds(0.5, 'kg'), label: '0.5 kg' },
    { valueLb: toPounds(0.25, 'kg'), label: '0.25 kg' },
    { valueLb: toPounds(0.1, 'kg'), label: '0.1 kg' },
  ],
};

const UNIT_OPTIONS = {
  imperial: [
    { value: 'oz', label: 'oz' },
    { value: 'lb', label: 'lb' },
  ],
  metric: [
    { value: 'g', label: 'g' },
    { value: 'kg', label: 'kg' },
  ],
};

const BOX_UNIT_OPTIONS = {
  imperial: [
    { value: 'lb', label: 'lb' },
    { value: 'oz', label: 'oz' },
  ],
  metric: [
    { value: 'kg', label: 'kg' },
    { value: 'g', label: 'g' },
  ],
};

let itemCounter = 0;

function makeItemId() {
  itemCounter += 1;
  return `item-${itemCounter.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

function emptyItem(system) {
  return {
    id: makeItemId(),
    name: '',
    weightLb: 0,
    unit: system === 'metric' ? 'g' : 'oz',
    quantity: 1,
  };
}

function createSampleState() {
  return {
    unitSystem: 'imperial',
    items: [
      {
        id: makeItemId(),
        name: 'Example: vintage camera',
        weightLb: 2.25,
        unit: 'lb',
        quantity: 1,
      },
    ],
    dimensionsIn: { length: 12, width: 10, height: 8 },
    boxWeightLb: 0.75,
    boxUnit: 'lb',
    suppliesWeightLb: toPounds(4, 'oz'),
    suppliesUnit: 'oz',
    bufferPercent: 10,
    divisorPreset: 'usps',
    divisorIn3PerLb: DIM_PRESETS.usps.divisorIn3PerLb,
    roundingLb: 1,
    applyDimWeight: true,
  };
}

function dimUnitFor(system) {
  return system === 'metric' ? 'cm' : 'in';
}

function defaultBoxUnit(system) {
  return system === 'metric' ? 'kg' : 'lb';
}

function defaultSuppliesUnit(system) {
  return system === 'metric' ? 'g' : 'oz';
}

function isUnitForSystem(unit, system) {
  return system === 'metric'
    ? unit === 'g' || unit === 'kg'
    : unit === 'oz' || unit === 'lb';
}

function mapUnitToSystem(unit, system) {
  if (system === 'metric') {
    return unit === 'lb' || unit === 'kg' ? 'kg' : 'g';
  }
  return unit === 'kg' || unit === 'lb' ? 'lb' : 'oz';
}

function positiveNumber(value, fallback) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : fallback;
}

function nonNegativeNumber(value, fallback) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : fallback;
}

function getRoundingOption(system, valueLb) {
  const options = ROUNDING_OPTIONS[system];
  return options.reduce(
    (best, option) =>
      Math.abs(option.valueLb - valueLb) < Math.abs(best.valueLb - valueLb)
        ? option
        : best,
    options[0],
  );
}

function hydrateState(raw) {
  const fallback = createSampleState();
  if (!raw || typeof raw !== 'object') return fallback;

  const unitSystem = raw.unitSystem === 'metric' ? 'metric' : 'imperial';
  const sourceItems =
    Array.isArray(raw.items) && raw.items.length > 0
      ? raw.items
      : fallback.items;

  const items = sourceItems.map((item) => {
    const unit = isUnitForSystem(item?.unit, unitSystem)
      ? item.unit
      : unitSystem === 'metric'
        ? 'g'
        : 'oz';
    const weightLb = nonNegativeNumber(item?.weightLb, 0);
    const quantity = Number(item?.quantity);

    return {
      id: makeItemId(),
      name:
        typeof item?.name === 'string' ? item.name.slice(0, 60) : '',
      weightLb,
      unit,
      quantity: Number.isFinite(quantity) && quantity >= 0 ? quantity : 1,
    };
  });

  const divisorPreset = ['usps', 'ups', 'custom'].includes(
    raw.divisorPreset,
  )
    ? raw.divisorPreset
    : 'usps';

  return {
    unitSystem,
    items,
    dimensionsIn: {
      length: positiveNumber(
        raw.dimensionsIn?.length,
        fallback.dimensionsIn.length,
      ),
      width: positiveNumber(
        raw.dimensionsIn?.width,
        fallback.dimensionsIn.width,
      ),
      height: positiveNumber(
        raw.dimensionsIn?.height,
        fallback.dimensionsIn.height,
      ),
    },
    boxWeightLb: nonNegativeNumber(raw.boxWeightLb, fallback.boxWeightLb),
    boxUnit: isUnitForSystem(raw.boxUnit, unitSystem)
      ? raw.boxUnit
      : defaultBoxUnit(unitSystem),
    suppliesWeightLb: nonNegativeNumber(
      raw.suppliesWeightLb,
      fallback.suppliesWeightLb,
    ),
    suppliesUnit: isUnitForSystem(raw.suppliesUnit, unitSystem)
      ? raw.suppliesUnit
      : defaultSuppliesUnit(unitSystem),
    bufferPercent:
      Number.isFinite(Number(raw.bufferPercent)) &&
      Number(raw.bufferPercent) >= 0 &&
      Number(raw.bufferPercent) <= 50
        ? Number(raw.bufferPercent)
        : fallback.bufferPercent,
    divisorPreset,
    divisorIn3PerLb:
      divisorPreset === 'custom'
        ? positiveNumber(
            raw.divisorIn3PerLb,
            DIM_PRESETS.usps.divisorIn3PerLb,
          )
        : DIM_PRESETS[divisorPreset].divisorIn3PerLb,
    roundingLb: getRoundingOption(
      unitSystem,
      positiveNumber(
        raw.roundingLb,
        ROUNDING_OPTIONS[unitSystem][0].valueLb,
      ),
    ).valueLb,
    applyDimWeight: raw.applyDimWeight !== false,
  };
}

const el = {
  form: document.querySelector('#parcelForm'),
  errorSummary: document.querySelector('#errorSummary'),
  errorList: document.querySelector('#errorList'),
  itemList: document.querySelector('#itemList'),
  addItem: document.querySelector('#addItem'),
  contentsSubtotal: document.querySelector('#contentsSubtotal'),
  boxLength: document.querySelector('#boxLength'),
  boxWidth: document.querySelector('#boxWidth'),
  boxHeight: document.querySelector('#boxHeight'),
  boxWeight: document.querySelector('#boxWeight'),
  boxUnit: document.querySelector('#boxUnit'),
  suppliesWeight: document.querySelector('#suppliesWeight'),
  suppliesUnit: document.querySelector('#suppliesUnit'),
  bufferPercent: document.querySelector('#bufferPercent'),
  dimDivisor: document.querySelector('#dimDivisor'),
  rounding: document.querySelector('#rounding'),
  customDivisorField: document.querySelector('#customDivisorField'),
  customDivisor: document.querySelector('#customDivisor'),
  customDivisorUnit: document.querySelector('#customDivisorUnit'),
  applyDim: document.querySelector('#applyDim'),
  divisorHelper: document.querySelector('#divisorHelper'),
  resetBtn: document.querySelector('#resetBtn'),
  billableWeight: document.querySelector('#billableWeight'),
  billableUnit: document.querySelector('#billableUnit'),
  driverPill: document.querySelector('#driverPill'),
  resultAnnouncement: document.querySelector('#resultAnnouncement'),
  actualWeight: document.querySelector('#actualWeight'),
  dimWeight: document.querySelector('#dimWeight'),
  actualRow: document.querySelector('#actualRow'),
  dimRow: document.querySelector('#dimRow'),
  actualBar: document.querySelector('#actualBar'),
  dimBar: document.querySelector('#dimBar'),
  resultNote: document.querySelector('#resultNote'),
  itemCountLabel: document.querySelector('#itemCountLabel'),
  contentsBreakdown: document.querySelector('#contentsBreakdown'),
  boxBreakdown: document.querySelector('#boxBreakdown'),
  suppliesBreakdown: document.querySelector('#suppliesBreakdown'),
  bufferLabel: document.querySelector('#bufferLabel'),
  bufferBreakdown: document.querySelector('#bufferBreakdown'),
  actualBreakdown: document.querySelector('#actualBreakdown'),
  volumeValue: document.querySelector('#volumeValue'),
  divisorValue: document.querySelector('#divisorValue'),
  roundingValue: document.querySelector('#roundingValue'),
  copyBtn: document.querySelector('#copyBtn'),
  presetList: document.querySelector('#presetList'),
  presetCount: document.querySelector('#presetCount'),
  presetForm: document.querySelector('#presetForm'),
  presetName: document.querySelector('#presetName'),
  savePresetBtn: document.querySelector('#savePresetBtn'),
  storageNote: document.querySelector('#storageNote'),
  toast: document.querySelector('#toast'),
  helpBtn: document.querySelector('#helpBtn'),
  howDialog: document.querySelector('#howDialog'),
  unitButtons: Array.from(document.querySelectorAll('[data-system]')),
  dimUnitLabels: Array.from(document.querySelectorAll('[data-dim-unit]')),
};

const storageAvailable = isStorageAvailable();
let presets = loadPresets();
let state = hydrateState(loadDraft() ?? createSampleState());
let draftTimer;
let toastTimer;

function parseNumber(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function cleanNumber(value, decimals = 2) {
  if (!Number.isFinite(value)) return '';
  const factor = 10 ** decimals;
  return String(Math.round(value * factor) / factor);
}

function setNumberValue(input, value, decimals = 2) {
  input.value = cleanNumber(value, decimals);
}

function weightInputDecimals(unit) {
  return unit === 'oz' || unit === 'g' ? 2 : 4;
}

function setWeightInput(input, weightLb, unit) {
  setNumberValue(
    input,
    fromPounds(weightLb, unit),
    weightInputDecimals(unit),
  );
}

function renderSelectOptions(select, options, selected) {
  const fragment = document.createDocumentFragment();
  options.forEach((option) => {
    const node = document.createElement('option');
    node.value = option.value;
    node.textContent = option.label;
    fragment.append(node);
  });
  select.replaceChildren(fragment);
  select.value = options.some((option) => option.value === selected)
    ? selected
    : options[0]?.value ?? '';
}

function scheduleDraftSave() {
  window.clearTimeout(draftTimer);
  draftTimer = window.setTimeout(() => {
    saveDraft(state);
  }, 250);
}

function showToast(message, tone = 'default') {
  window.clearTimeout(toastTimer);
  el.toast.textContent = message;
  el.toast.classList.toggle('is-error', tone === 'error');
  el.toast.classList.add('is-visible');
  toastTimer = window.setTimeout(() => {
    el.toast.classList.remove('is-visible');
  }, 2800);
}

function toParcelInput() {
  return {
    items: state.items.map((item) => ({
      name: item.name,
      weight: item.weightLb,
      unit: 'lb',
      quantity: item.quantity,
    })),
    dimensions: {
      length: state.dimensionsIn.length,
      width: state.dimensionsIn.width,
      height: state.dimensionsIn.height,
      unit: 'in',
    },
    boxWeight: { value: state.boxWeightLb, unit: 'lb' },
    suppliesWeight: { value: state.suppliesWeightLb, unit: 'lb' },
    bufferPercent: state.bufferPercent,
    divisor: state.divisorIn3PerLb,
    roundingIncrement: state.roundingLb,
    applyDimWeight: state.applyDimWeight,
  };
}

function renderUnitButtons() {
  el.unitButtons.forEach((button) => {
    const active = button.dataset.system === state.unitSystem;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function renderItems() {
  const fragment = document.createDocumentFragment();

  state.items.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'item-row';
    row.dataset.id = item.id;

    const nameId = `item-name-${item.id}`;
    const weightId = `item-weight-${item.id}`;
    const quantityId = `item-qty-${item.id}`;

    row.innerHTML = `
      <div class="item-name-wrap">
        <label class="sr-only" for="${nameId}">Item name</label>
        <input
          id="${nameId}"
          class="item-name"
          type="text"
          maxlength="60"
          placeholder="Item name (optional)"
          autocomplete="off"
        />
      </div>
      <div class="item-weight-wrap">
        <label class="sr-only" for="${weightId}">Item weight</label>
        <div class="input-combo">
          <input
            id="${weightId}"
            class="item-weight"
            type="number"
            min="0"
            step="0.01"
            inputmode="decimal"
            autocomplete="off"
          />
          <select class="item-unit" aria-label="Item weight unit"></select>
        </div>
      </div>
      <div class="item-qty-wrap">
        <label class="sr-only" for="${quantityId}">Quantity</label>
        <input
          id="${quantityId}"
          class="item-qty"
          type="number"
          min="1"
          step="1"
          inputmode="numeric"
          autocomplete="off"
        />
      </div>
      <button type="button" class="remove-item">
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M3.2 4.4h9.6M6.2 4.4V3.2c0-.5.4-.9.9-.9h1.8c.5 0 .9.4.9.9v1.2M5 4.4l.5 8.2c0 .6.5 1 1 1h3c.5 0 1-.4 1-1L11 4.4"
            stroke="currentColor"
            stroke-width="1.2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>
    `;

    const nameInput = row.querySelector('.item-name');
    const weightInput = row.querySelector('.item-weight');
    const quantityInput = row.querySelector('.item-qty');
    const unitSelect = row.querySelector('.item-unit');
    const removeButton = row.querySelector('.remove-item');

    nameInput.value = item.name;
    renderSelectOptions(
      unitSelect,
      UNIT_OPTIONS[state.unitSystem],
      item.unit,
    );
    setWeightInput(weightInput, item.weightLb, item.unit);
    setNumberValue(quantityInput, item.quantity, 0);

    removeButton.disabled = state.items.length === 1;
    removeButton.title =
      state.items.length === 1
        ? 'Add another item before removing this one'
        : `Remove ${item.name || 'item'}`;
    removeButton.setAttribute(
      'aria-label',
      `Remove ${item.name || 'item'}`,
    );

    fragment.append(row);
  });

  el.itemList.replaceChildren(fragment);
}

function renderRoundingSelect() {
  const options = ROUNDING_OPTIONS[state.unitSystem].map((option) => ({
    value: String(option.valueLb),
    label: option.label,
  }));
  const selected = getRoundingOption(
    state.unitSystem,
    state.roundingLb,
  );
  state.roundingLb = selected.valueLb;
  renderSelectOptions(
    el.rounding,
    options,
    String(selected.valueLb),
  );
}

function renderDivisorSelect() {
  const unitLabel =
    state.unitSystem === 'metric' ? 'cm³/kg' : 'in³/lb';
  const options = [
    {
      value: 'usps',
      label: `USPS — ${DIM_PRESETS.usps[state.unitSystem]} ${unitLabel}`,
    },
    {
      value: 'ups',
      label: `UPS / FedEx — ${DIM_PRESETS.ups[state.unitSystem]} ${unitLabel}`,
    },
    { value: 'custom', label: 'Custom divisor' },
  ];

  renderSelectOptions(
    el.dimDivisor,
    options,
    state.divisorPreset,
  );

  if (state.divisorPreset !== 'custom') {
    state.divisorIn3PerLb =
      DIM_PRESETS[state.divisorPreset].divisorIn3PerLb;
  }
}

function updateDivisorHelper() {
  const unitLabel =
    state.unitSystem === 'metric' ? 'cm³/kg' : 'in³/lb';

  if (state.divisorPreset === 'custom') {
    el.divisorHelper.textContent = `Enter the divisor your label provider uses, in ${unitLabel}.`;
    return;
  }

  const preset = DIM_PRESETS[state.divisorPreset];
  el.divisorHelper.textContent = `${preset.label} commonly uses ${formatNumber(
    preset[state.unitSystem],
    0,
  )} ${unitLabel}. Confirm the current rule for your service before buying postage.`;
}

function renderForm() {
  renderUnitButtons();

  const dimUnit = dimUnitFor(state.unitSystem);
  el.dimUnitLabels.forEach((label) => {
    label.textContent = dimUnit;
  });

  state.boxUnit = isUnitForSystem(state.boxUnit, state.unitSystem)
    ? state.boxUnit
    : defaultBoxUnit(state.unitSystem);
  state.suppliesUnit = isUnitForSystem(
    state.suppliesUnit,
    state.unitSystem,
  )
    ? state.suppliesUnit
    : defaultSuppliesUnit(state.unitSystem);

  setNumberValue(
    el.boxLength,
    fromInches(state.dimensionsIn.length, dimUnit),
    2,
  );
  setNumberValue(
    el.boxWidth,
    fromInches(state.dimensionsIn.width, dimUnit),
    2,
  );
  setNumberValue(
    el.boxHeight,
    fromInches(state.dimensionsIn.height, dimUnit),
    2,
  );

  renderSelectOptions(
    el.boxUnit,
    BOX_UNIT_OPTIONS[state.unitSystem],
    state.boxUnit,
  );
  setWeightInput(el.boxWeight, state.boxWeightLb, state.boxUnit);

  renderSelectOptions(
    el.suppliesUnit,
    BOX_UNIT_OPTIONS[state.unitSystem],
    state.suppliesUnit,
  );
  setWeightInput(
    el.suppliesWeight,
    state.suppliesWeightLb,
    state.suppliesUnit,
  );

  setNumberValue(el.bufferPercent, state.bufferPercent, 1);
  renderDivisorSelect();
  renderRoundingSelect();
  el.applyDim.checked = state.applyDimWeight;

  el.customDivisorField.hidden = state.divisorPreset !== 'custom';
  el.customDivisorUnit.textContent =
    state.unitSystem === 'metric' ? 'cm³/kg' : 'in³/lb';
  if (state.divisorPreset === 'custom') {
    setNumberValue(
      el.customDivisor,
      customDivisorFromImperial(
        state.divisorIn3PerLb,
        state.unitSystem,
      ),
      1,
    );
  } else {
    el.customDivisor.value = '';
  }

  updateDivisorHelper();
  renderItems();
  updateStorageAvailability();
}

function updateStorageAvailability() {
  if (storageAvailable) {
    el.storageNote.hidden = true;
    el.presetName.disabled = false;
    el.savePresetBtn.disabled = false;
    return;
  }

  el.storageNote.hidden = false;
  el.storageNote.textContent =
    'Local storage is blocked in this browser, so presets cannot be saved. Calculations still work.';
  el.presetName.disabled = true;
  el.savePresetBtn.disabled = true;
}

function syncItemRow(row) {
  const item = state.items.find(
    (candidate) => candidate.id === row.dataset.id,
  );
  if (!item) return;

  const unitSelect = row.querySelector('.item-unit');
  const unit = isUnitForSystem(unitSelect.value, state.unitSystem)
    ? unitSelect.value
    : item.unit;

  item.name = row
    .querySelector('.item-name')
    .value.slice(0, 60);
  item.unit = unit;
  item.weightLb = toPounds(
    parseNumber(row.querySelector('.item-weight').value),
    unit,
  );
  item.quantity = parseNumber(
    row.querySelector('.item-qty').value,
  );
}

function readStaticForm() {
  const dimUnit = dimUnitFor(state.unitSystem);

  state.dimensionsIn = {
    length: toInches(parseNumber(el.boxLength.value), dimUnit),
    width: toInches(parseNumber(el.boxWidth.value), dimUnit),
    height: toInches(parseNumber(el.boxHeight.value), dimUnit),
  };

  state.boxUnit = isUnitForSystem(el.boxUnit.value, state.unitSystem)
    ? el.boxUnit.value
    : defaultBoxUnit(state.unitSystem);
  state.boxWeightLb = toPounds(
    parseNumber(el.boxWeight.value),
    state.boxUnit,
  );

  state.suppliesUnit = isUnitForSystem(
    el.suppliesUnit.value,
    state.unitSystem,
  )
    ? el.suppliesUnit.value
    : defaultSuppliesUnit(state.unitSystem);
  state.suppliesWeightLb = toPounds(
    parseNumber(el.suppliesWeight.value),
    state.suppliesUnit,
  );

  state.bufferPercent = parseNumber(el.bufferPercent.value);
  state.divisorPreset = ['usps', 'ups', 'custom'].includes(
    el.dimDivisor.value,
  )
    ? el.dimDivisor.value
    : 'usps';

  if (state.divisorPreset === 'custom') {
    state.divisorIn3PerLb = customDivisorToImperial(
      parseNumber(el.customDivisor.value),
      state.unitSystem,
    );
  } else {
    state.divisorIn3PerLb =
      DIM_PRESETS[state.divisorPreset].divisorIn3PerLb;
  }

  state.roundingLb =
    positiveNumber(
      parseNumber(el.rounding.value),
      ROUNDING_OPTIONS[state.unitSystem][0].valueLb,
    );
  state.applyDimWeight = el.applyDim.checked;
}

function renderErrors(errors) {
  if (errors.length === 0) {
    el.errorSummary.hidden = true;
    el.errorList.replaceChildren();
    return;
  }

  const fragment = document.createDocumentFragment();
  errors.forEach((message) => {
    const item = document.createElement('li');
    item.textContent = message;
    fragment.append(item);
  });
  el.errorList.replaceChildren(fragment);
  el.errorSummary.hidden = false;
}

function setMeterWidth(bar, value, maximum) {
  const percentage =
    maximum > 0 ? Math.min(100, Math.max(0, (value / maximum) * 100)) : 0;
  bar.style.width = `${percentage}%`;
}

function clearResults() {
  el.billableWeight.textContent = '—';
  el.billableUnit.textContent = '';
  el.driverPill.textContent = 'Fix the details above to see an estimate';
  el.resultAnnouncement.textContent =
    'Estimate unavailable. Check the highlighted inputs.';
  el.driverPill.classList.remove('is-dim');
  el.driverPill.classList.add('is-muted');
  el.actualWeight.textContent = '—';
  el.dimWeight.textContent = '—';
  el.actualRow.classList.remove('is-driver');
  el.dimRow.classList.remove('is-driver');
  el.dimRow.classList.add('is-dim-off');
  setMeterWidth(el.actualBar, 0, 1);
  setMeterWidth(el.dimBar, 0, 1);
  el.resultNote.textContent =
    'Check the item weights, box dimensions, and carrier settings.';
  el.contentsSubtotal.textContent = '—';
  el.itemCountLabel.textContent = '';
  el.contentsBreakdown.textContent = '—';
  el.boxBreakdown.textContent = '—';
  el.suppliesBreakdown.textContent = '—';
  el.bufferLabel.textContent = '';
  el.bufferBreakdown.textContent = '—';
  el.actualBreakdown.textContent = '—';
  el.volumeValue.textContent = '—';
  el.divisorValue.textContent = '—';
  el.roundingValue.textContent = '—';
}

function renderResults() {
  const errors = validateParcel(toParcelInput());
  renderErrors(errors);

  if (errors.length > 0) {
    clearResults();
    scheduleDraftSave();
    return;
  }

  const result = calculateParcel(toParcelInput());
  const system = state.unitSystem;
  const billable = formatWeightDisplay(
    result.billableWeightLb,
    system,
  );
  const rounding = getRoundingOption(system, state.roundingLb);

  el.billableWeight.textContent = billable.main;
  el.billableUnit.textContent = billable.unit;
  el.resultAnnouncement.textContent = `Estimated billable weight ${formatWeight(
    result.billableWeightLb,
    system,
  )}. Actual weight ${formatWeight(
    result.actualWeightLb,
    system,
  )}. Dimensional weight ${formatWeight(
    result.dimensionalWeightLb,
    system,
  )}.`;
  el.actualWeight.textContent = formatWeight(
    result.actualWeightLb,
    system,
  );
  el.dimWeight.textContent = formatWeight(
    result.dimensionalWeightLb,
    system,
  );

  el.driverPill.classList.remove('is-dim', 'is-muted');
  el.actualRow.classList.remove('is-driver');
  el.dimRow.classList.remove('is-driver', 'is-dim-off');

  if (!result.dimEnabled) {
    el.driverPill.textContent = 'DIM weight is off';
    el.driverPill.classList.add('is-muted');
    el.actualRow.classList.add('is-driver');
    el.dimRow.classList.add('is-dim-off');
  } else if (result.dimensionalDrives) {
    el.driverPill.textContent = 'DIM weight drives this estimate';
    el.driverPill.classList.add('is-dim');
    el.dimRow.classList.add('is-driver');
  } else {
    el.driverPill.textContent = 'Actual weight drives this estimate';
    el.actualRow.classList.add('is-driver');
  }

  const maximum = Math.max(
    result.actualWeightLb,
    result.dimensionalWeightLb,
    0.0001,
  );
  setMeterWidth(el.actualBar, result.actualWeightLb, maximum);
  setMeterWidth(el.dimBar, result.dimensionalWeightLb, maximum);

  if (!result.dimEnabled) {
    el.resultNote.textContent = `DIM weight is shown for reference. Billable weight uses actual weight only, rounded up to ${rounding.label}.`;
  } else if (result.dimensionalDrives) {
    el.resultNote.textContent = `DIM weight is higher than actual weight, so it sets the billable weight. Rounded up to ${rounding.label}.`;
  } else {
    el.resultNote.textContent = `Actual weight is equal to or higher than DIM weight, so it sets the billable weight. Rounded up to ${rounding.label}.`;
  }

  el.contentsSubtotal.textContent = formatWeight(
    result.contentsWeightLb,
    system,
  );
  el.itemCountLabel.textContent = `· ${formatItemCount(
    result.contentsQuantity,
  )}`;
  el.contentsBreakdown.textContent = formatWeight(
    result.contentsWeightLb,
    system,
  );
  el.boxBreakdown.textContent = formatWeight(
    result.boxWeightLb,
    system,
  );
  el.suppliesBreakdown.textContent = formatWeight(
    result.suppliesWeightLb,
    system,
  );
  el.bufferLabel.textContent = `(${formatNumber(
    state.bufferPercent,
    1,
  )}%)`;
  el.bufferBreakdown.textContent = formatWeight(
    result.bufferWeightLb,
    system,
  );
  el.actualBreakdown.textContent = formatWeight(
    result.actualWeightLb,
    system,
  );
  el.volumeValue.textContent = formatVolume(
    result.boxVolumeIn3,
    system,
  );
  el.divisorValue.textContent = divisorDisplay();
  el.roundingValue.textContent = rounding.label;

  scheduleDraftSave();
}

function divisorDisplay() {
  const unitLabel =
    state.unitSystem === 'metric' ? 'cm³/kg' : 'in³/lb';

  if (state.divisorPreset === 'custom') {
    const value =
      state.unitSystem === 'metric'
        ? customDivisorFromImperial(
            state.divisorIn3PerLb,
            state.unitSystem,
          )
        : state.divisorIn3PerLb;
    return `Custom · ${formatNumber(value, 1)} ${unitLabel}`;
  }

  const preset = DIM_PRESETS[state.divisorPreset];
  return `${preset.label} · ${formatNumber(
    preset[state.unitSystem],
    0,
  )} ${unitLabel}`;
}

function renderPresets() {
  el.presetCount.textContent = String(presets.length);

  if (presets.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'preset-empty';
    empty.textContent =
      'No saved setups yet. Choose a box and packing combo, then save it here for next time.';
    el.presetList.replaceChildren(empty);
    return;
  }

  const fragment = document.createDocumentFragment();

  presets.forEach((preset) => {
    const presetState = hydrateState(preset.state);
    const article = document.createElement('article');
    article.className = 'preset-item';

    const info = document.createElement('div');
    info.className = 'preset-info';

    const title = document.createElement('h3');
    title.textContent = preset.name;

    const meta = document.createElement('p');
    meta.className = 'preset-meta';
    const divisor =
      presetState.divisorPreset === 'custom'
        ? 'Custom divisor'
        : DIM_PRESETS[presetState.divisorPreset].label;
    meta.textContent = `${formatBoxDimensions(
      presetState.dimensionsIn,
      dimUnitFor(state.unitSystem),
    )} · ${divisor} · ${formatNumber(
      presetState.bufferPercent,
      0,
    )}% buffer`;

    info.append(title, meta);

    const actions = document.createElement('div');
    actions.className = 'preset-actions';

    const loadButton = document.createElement('button');
    loadButton.type = 'button';
    loadButton.className = 'small-button';
    loadButton.dataset.action = 'load';
    loadButton.dataset.id = preset.id;
    loadButton.textContent = 'Load';
    loadButton.setAttribute('aria-label', `Load preset ${preset.name}`);

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'small-button danger';
    deleteButton.dataset.action = 'delete';
    deleteButton.dataset.id = preset.id;
    deleteButton.setAttribute(
      'aria-label',
      `Delete preset ${preset.name}`,
    );
    deleteButton.title = 'Delete preset';
    deleteButton.innerHTML = `
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3.2 4.4h9.6M6.2 4.4V3.2c0-.5.4-.9.9-.9h1.8c.5 0 .9.4.9.9v1.2M5 4.4l.5 8.2c0 .6.5 1 1 1h3c.5 0 1-.4 1-1L11 4.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;

    actions.append(loadButton, deleteButton);
    article.append(info, actions);
    fragment.append(article);
  });

  el.presetList.replaceChildren(fragment);
}

function setUnitSystem(system) {
  if (system === state.unitSystem) return;
  if (system !== 'imperial' && system !== 'metric') return;

  readStaticForm();
  state.unitSystem = system;
  state.items.forEach((item) => {
    item.unit = mapUnitToSystem(item.unit, system);
  });
  state.boxUnit = mapUnitToSystem(state.boxUnit, system);
  state.suppliesUnit = mapUnitToSystem(state.suppliesUnit, system);
  state.roundingLb = getRoundingOption(
    system,
    state.roundingLb,
  ).valueLb;

  renderForm();
  renderResults();
  scheduleDraftSave();
  showToast(
    `${system === 'metric' ? 'Metric' : 'US'} units on`,
  );
}

function addItem() {
  state.items.push(emptyItem(state.unitSystem));
  renderItems();
  renderResults();
  scheduleDraftSave();

  const rows = el.itemList.querySelectorAll('.item-row');
  const lastRow = rows[rows.length - 1];
  lastRow?.querySelector('.item-name')?.focus();
}

function removeItemRow(row) {
  if (state.items.length <= 1) return;
  state.items = state.items.filter(
    (item) => item.id !== row.dataset.id,
  );
  renderItems();
  renderResults();
  scheduleDraftSave();
}

function resetForm() {
  const confirmed = window.confirm(
    'Reset the form to the sample parcel? Saved presets will stay.',
  );
  if (!confirmed) return;

  state = createSampleState();
  renderForm();
  renderResults();
  scheduleDraftSave();
  showToast('Form reset to the sample parcel.');
}

function saveCurrentPreset(event) {
  event.preventDefault();

  const name = el.presetName.value.trim();
  if (!name) {
    el.presetName.focus();
    showToast('Give this preset a name first.', 'error');
    return;
  }

  const errors = validateParcel(toParcelInput());
  if (errors.length > 0) {
    showToast('Fix the estimate before saving a preset.', 'error');
    return;
  }

  if (!storageAvailable) {
    showToast('Local storage is unavailable in this browser.', 'error');
    return;
  }

  const preset = createPreset(name, state);
  const saved = savePreset(preset);

  if (!saved.ok) {
    showToast('Could not save this preset.', 'error');
    return;
  }

  presets = saved.presets;
  el.presetName.value = '';
  renderPresets();
  showToast('Preset saved in this browser.');
}

function loadPresetById(id) {
  const preset = presets.find((candidate) => candidate.id === id);
  if (!preset) return;

  state = hydrateState(preset.state);
  renderForm();
  renderResults();
  scheduleDraftSave();
  showToast('Preset loaded.');
}

function deletePresetById(id) {
  const preset = presets.find((candidate) => candidate.id === id);
  if (!preset) return;

  const confirmed = window.confirm(
    `Delete the preset “${preset.name}”?`,
  );
  if (!confirmed) return;

  const removed = removePreset(id);
  if (!removed.ok) {
    showToast('Could not delete this preset.', 'error');
    return;
  }

  presets = removed.presets;
  renderPresets();
  showToast('Preset deleted.');
}

function buildSummary() {
  const result = calculateParcel(toParcelInput());
  const system = state.unitSystem;
  const dimensions = formatBoxDimensions(
    state.dimensionsIn,
    dimUnitFor(system),
  );
  const divisor = divisorDisplay();

  return [
    'Parcel Prep estimate',
    `Billable weight: ${formatWeight(
      result.billableWeightLb,
      system,
    )}`,
    `Actual weight: ${formatWeight(
      result.actualWeightLb,
      system,
    )}`,
    `Dimensional weight: ${formatWeight(
      result.dimensionalWeightLb,
      system,
    )}`,
    `Box: ${dimensions}`,
    `Contents: ${formatWeight(
      result.contentsWeightLb,
      system,
    )} (${formatItemCount(result.contentsQuantity)})`,
    `Empty box: ${formatWeight(result.boxWeightLb, system)}`,
    `Packing supplies: ${formatWeight(
      result.suppliesWeightLb,
      system,
    )}`,
    `Packing buffer (${formatNumber(
      state.bufferPercent,
      1,
    )}%): ${formatWeight(result.bufferWeightLb, system)}`,
    `DIM divisor: ${divisor}`,
    `Rounding: ${getRoundingOption(system, state.roundingLb).label}`,
    'Estimate only — verify with a carrier scale.',
  ].join('\n');
}

function fallbackCopy(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.append(area);
  area.select();
  const copied = document.execCommand('copy');
  area.remove();
  if (!copied) {
    throw new Error('Copy failed');
  }
}

async function copySummary() {
  const errors = validateParcel(toParcelInput());
  if (errors.length > 0) {
    showToast('Fix the estimate before copying it.', 'error');
    return;
  }

  const text = buildSummary();

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      fallbackCopy(text);
    }
    showToast('Estimate copied to the clipboard.');
  } catch {
    try {
      fallbackCopy(text);
      showToast('Estimate copied to the clipboard.');
    } catch {
      showToast('Copy did not work in this browser.', 'error');
    }
  }
}

el.form.addEventListener('submit', (event) => {
  event.preventDefault();
});

el.form.addEventListener('input', (event) => {
  if (event.target.closest('#itemList')) return;
  if (event.target.tagName === 'SELECT') return;
  readStaticForm();
  renderResults();
});

el.form.addEventListener('change', (event) => {
  if (event.target.closest('#itemList')) return;

  if (event.target === el.boxUnit || event.target === el.suppliesUnit) {
    const nextUnit = event.target.value;
    if (!isUnitForSystem(nextUnit, state.unitSystem)) return;

    if (event.target === el.boxUnit) {
      state.boxUnit = nextUnit;
      setWeightInput(el.boxWeight, state.boxWeightLb, nextUnit);
    } else {
      state.suppliesUnit = nextUnit;
      setWeightInput(
        el.suppliesWeight,
        state.suppliesWeightLb,
        nextUnit,
      );
    }

    renderResults();
    scheduleDraftSave();
    return;
  }

  if (event.target === el.dimDivisor) {
    el.customDivisorField.hidden =
      el.dimDivisor.value !== 'custom';
    if (
      el.dimDivisor.value === 'custom' &&
      el.customDivisor.value.trim() === ''
    ) {
      el.customDivisor.value = cleanNumber(
        customDivisorFromImperial(
          state.divisorIn3PerLb,
          state.unitSystem,
        ),
        1,
      );
    }
  }

  readStaticForm();
  renderResults();
});

el.itemList.addEventListener('input', (event) => {
  const row = event.target.closest('.item-row');
  if (!row) return;
  syncItemRow(row);
  renderResults();
});

el.itemList.addEventListener('change', (event) => {
  if (!event.target.matches('.item-unit')) return;
  const row = event.target.closest('.item-row');
  const item = state.items.find(
    (candidate) => candidate.id === row?.dataset.id,
  );
  if (!row || !item) return;

  const nextUnit = event.target.value;
  if (!isUnitForSystem(nextUnit, state.unitSystem)) return;

  item.unit = nextUnit;
  renderItems();
  renderResults();
  scheduleDraftSave();
});

el.itemList.addEventListener('click', (event) => {
  const removeButton = event.target.closest('.remove-item');
  if (!removeButton) return;
  const row = removeButton.closest('.item-row');
  if (row) removeItemRow(row);
});

el.addItem.addEventListener('click', addItem);
el.resetBtn.addEventListener('click', resetForm);
el.copyBtn.addEventListener('click', copySummary);
el.presetForm.addEventListener('submit', saveCurrentPreset);

el.presetList.addEventListener('click', (event) => {
  const actionButton = event.target.closest('button[data-action]');
  if (!actionButton) return;

  if (actionButton.dataset.action === 'load') {
    loadPresetById(actionButton.dataset.id);
  } else if (actionButton.dataset.action === 'delete') {
    deletePresetById(actionButton.dataset.id);
  }
});

el.unitButtons.forEach((button) => {
  button.addEventListener('click', () => {
    setUnitSystem(button.dataset.system);
  });
});

el.helpBtn.addEventListener('click', () => {
  el.howDialog.showModal();
});

el.howDialog.addEventListener('click', (event) => {
  if (event.target === el.howDialog) {
    el.howDialog.close();
  }
});

window.addEventListener('storage', (event) => {
  if (event.key === PRESET_KEY || event.key === null) {
    presets = loadPresets();
    renderPresets();
  }
});

window.addEventListener('pagehide', () => {
  saveDraft(state);
});

renderForm();
renderResults();
renderPresets();
scheduleDraftSave();
