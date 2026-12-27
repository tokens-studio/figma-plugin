import { strict as assert } from 'assert';
import { performance } from 'perf_hooks';
import { TokenEngine, readDocument, writeDocument } from '../src/core';
import { TokenSetStatus } from '../src/constants/TokenSetStatus';

const base: Record<string, { $type: string; $value: string }> = {};
for (let index = 0; index < 2000; index += 1) {
  base[`s${index}`] = { $type: 'sizing', $value: String(index + 1) };
  for (let scale = 1; scale <= 4; scale += 1) {
    base[`a${index}_${scale}`] = { $type: 'sizing', $value: `{s${index}} * ${scale}` };
  }
}
const document = readDocument({ base });
assert.deepEqual(writeDocument(document), { base });
const context = { usedSets: { base: TokenSetStatus.ENABLED } };
const engine = new TokenEngine();
engine.resolve(document.sets, context);
const incremental: number[] = [];
const full: number[] = [];

function measure(session: TokenEngine, samples: number[]) {
  const started = performance.now();
  const result = session.resolve(document.sets, context);
  samples.push(performance.now() - started);
  return result;
}

for (let edit = 0; edit < 7; edit += 1) {
  document.sets.base[edit * 5].value = String(edit + 12);
  assert.deepEqual(measure(engine, incremental), measure(new TokenEngine(), full));
  assert.equal(engine.affectedBy([`s${edit}`]).size, 5);
}

const median = (samples: number[]) => samples.sort((a, b) => a - b)[Math.floor(samples.length / 2)];
process.stdout.write(`10,000 tokens, seven edits. Median incremental ${median(incremental).toFixed(1)} ms, fresh ${median(full).toFixed(1)} ms.\n`);
