import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { newCampaign } from '../../engine/setup';
import { clearSave, loadSave, writeSave, type Save } from '../../platform/save';

const save: Save = { version: 1, campaign: newCampaign({ seed: 3, player: 'italy' }), orders: { armies: {}, focus: 'balanced' }, moves: ['press'], report: false };

test('a saved game comes back exactly, and can be thrown away', async () => {
  expect(await loadSave()).toBeNull();
  await writeSave(save);
  expect(await loadSave()).toEqual(save);
  await writeSave({ ...save, report: true });
  expect((await loadSave())!.report).toBe(true);
  await clearSave();
  expect(await loadSave()).toBeNull();
});

test('a save of an unknown version is ignored instead of breaking the game', async () => {
  await writeSave({ ...save, version: 99 as 1 });
  expect(await loadSave()).toBeNull();
});
