export const PRESET_KEY = 'parcel-prep:presets:v1';
export const DRAFT_KEY = 'parcel-prep:draft:v1';
export const MAX_PRESETS = 24;

let idCounter = 0;

function resolveStorage(storage) {
  if (storage) return storage;
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function clone(value) {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

function createId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  idCounter += 1;
  return `preset-${Date.now().toString(36)}-${idCounter}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function isPreset(value) {
  return (
    value &&
    typeof value === 'object' &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.createdAt === 'string' &&
    value.state &&
    typeof value.state === 'object'
  );
}

export function isStorageAvailable(storage) {
  const target = resolveStorage(storage);
  if (!target) return false;
  const probe = '__parcel_prep_probe__';
  try {
    target.setItem(probe, '1');
    target.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

export function createPreset(name, state, now = new Date()) {
  return {
    id: createId(),
    name: String(name).trim().slice(0, 60),
    createdAt: now.toISOString(),
    state: clone(state),
  };
}

export function loadPresets(storage) {
  const target = resolveStorage(storage);
  if (!target) return [];
  try {
    const raw = target.getItem(PRESET_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isPreset)
      .slice(0, MAX_PRESETS)
      .map((preset) => ({
        ...preset,
        name: preset.name.trim().slice(0, 60) || 'Untitled preset',
      }));
  } catch {
    return [];
  }
}

export function savePreset(preset, storage) {
  const target = resolveStorage(storage);
  if (!target || !isPreset(preset)) {
    return { ok: false, presets: [] };
  }
  try {
    const current = loadPresets(target);
    const next = [preset, ...current].slice(0, MAX_PRESETS);
    target.setItem(PRESET_KEY, JSON.stringify(next));
    return { ok: true, presets: next };
  } catch {
    return { ok: false, presets: [] };
  }
}

export function removePreset(id, storage) {
  const target = resolveStorage(storage);
  if (!target) return { ok: false, presets: [] };
  try {
    const next = loadPresets(target).filter((preset) => preset.id !== id);
    target.setItem(PRESET_KEY, JSON.stringify(next));
    return { ok: true, presets: next };
  } catch {
    return { ok: false, presets: [] };
  }
}

export function saveDraft(state, storage) {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.setItem(DRAFT_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadDraft(storage) {
  const target = resolveStorage(storage);
  if (!target) return null;
  try {
    const raw = target.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function clearDraft(storage) {
  const target = resolveStorage(storage);
  if (!target) return false;
  try {
    target.removeItem(DRAFT_KEY);
    return true;
  } catch {
    return false;
  }
}
