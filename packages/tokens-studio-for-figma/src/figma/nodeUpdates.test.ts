import { strict as assert } from 'assert';
import { nodeUpdates } from './nodeUpdates';

it('updates dependent, newly selected and rebound nodes, and always honors a full Apply', async () => {
  const update = nodeUpdates();
  const first = { id: 'a', tokens: { fill: 'brand' } };
  const second = { id: 'b', tokens: { fill: 'alias' } };
  const nodes = [first, second];
  const apply = async () => {};
  assert.equal(await update(nodes, undefined, apply), 2);
  assert.equal(await update(nodes, new Set(['alias']), async (batch) => {
    assert.deepEqual(batch, [second]);
  }), 1);
  first.tokens.fill = 'other';
  assert.equal(await update([...nodes, { ...first, id: 'c' }], new Set(), apply), 2);
  assert.equal(await update(nodes, undefined, apply), 2);
  await assert.rejects(update(nodes, new Set(), async () => { throw new Error('failed'); }));
  assert.equal(await update(nodes, new Set(), apply), 2);
});
