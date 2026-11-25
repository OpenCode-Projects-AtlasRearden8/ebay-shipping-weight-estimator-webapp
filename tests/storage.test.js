import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DRAFT_KEY,
  MAX_PRESETS,
  PRESET_KEY,
  clearDraft,
  createPreset,
  isStorageAvailable,
  loadDraft,
  loadPresets,
  removePreset,
  saveDraft,
  savePreset,
} from '../src/storage.js';

class MemoryStorage {
  constructor(seed = {}) {
    this.values = new Map(Object.entries(seed));
  }

  getItem(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }

  setItem(key, value) {
    this.values.set(key, String(value));
  }

  removeItem(key) {
    this.values.delete(key);
  }
}

function sampleState() {
  return {
    unitSystem: 'imperial',
    dimensionsIn: { length: 12, width: 10, height: 8 },
    bufferPercent: 10,
  };
}

test('creates, saves, and loads a preset', () => {
  const storage = new MemoryStorage();
  const preset = createPreset('  Medium box  ', sampleState());

  assert.equal(preset.name, 'Medium box');
  assert.equal(preset.state.bufferPercent, 10);

  const result = savePreset(preset, storage);
  assert.equal(result.ok, true);
  assert.equal(result.presets.length, 1);

  const loaded = loadPresets(storage);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].name, 'Medium box');
  assert.deepEqual(loaded[0].state, sampleState());
});

test('createPreset clones state and trims long names', () => {
  const storage = new MemoryStorage();
  const state = sampleState();
  const preset = createPreset('A'.repeat(100), state);

  assert.equal(preset.name.length, 60);
  state.bufferPercent = 42;
  savePreset(preset, storage);
  assert.equal(loadPresets(storage)[0].state.bufferPercent, 10);
});

test('new presets come first and the list is capped', () => {
  const storage = new MemoryStorage();
  for (let index = 0; index < MAX_PRESETS + 3; index += 1) {
    savePreset(
      createPreset(`Preset ${index}`, {
        ...sampleState(),
        bufferPercent: index,
      }),
      storage,
    );
  }

  const loaded = loadPresets(storage);
  assert.equal(loaded.length, MAX_PRESETS);
  assert.equal(loaded[0].name, `Preset ${MAX_PRESETS + 2}`);
});

test('removes a preset by id', () => {
  const storage = new MemoryStorage();
  const first = createPreset('First', sampleState());
  const second = createPreset('Second', sampleState());
  savePreset(first, storage);
  savePreset(second, storage);

  const result = removePreset(first.id, storage);
  assert.equal(result.ok, true);
  assert.deepEqual(
    result.presets.map((preset) => preset.name),
    ['Second'],
  );
});

test('ignores corrupt stored presets', () => {
  const storage = new MemoryStorage({ [PRESET_KEY]: '{not json' });
  assert.deepEqual(loadPresets(storage), []);

  storage.setItem(PRESET_KEY, JSON.stringify({ nope: true }));
  assert.deepEqual(loadPresets(storage), []);
});

test('saves, loads, and clears a draft', () => {
  const storage = new MemoryStorage();
  assert.equal(loadDraft(storage), null);
  assert.equal(saveDraft(sampleState(), storage), true);

  assert.deepEqual(loadDraft(storage), sampleState());
  assert.equal(clearDraft(storage), true);
  assert.equal(loadDraft(storage), null);

  storage.setItem(DRAFT_KEY, 'broken');
  assert.equal(loadDraft(storage), null);
});

test('storage availability is reported honestly', () => {
  const storage = new MemoryStorage();
  assert.equal(isStorageAvailable(storage), true);
  assert.equal(isStorageAvailable(null), false);

  const blocked = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
    removeItem() {
      throw new Error('blocked');
    },
  };

  assert.equal(isStorageAvailable(blocked), false);
  assert.equal(saveDraft(sampleState(), blocked), false);
  assert.equal(loadDraft(blocked), null);
  assert.deepEqual(loadPresets(blocked), []);
  assert.equal(savePreset(createPreset('Nope', sampleState()), blocked).ok, false);
  assert.equal(removePreset('missing', blocked).ok, false);
});
