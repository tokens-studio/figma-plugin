export class CanceledError extends Error {
  constructor() {
    super('Operation cancelled.');
  }
}

// A cancelled operation must not invalidate an export started afterwards.
let generation = 0;
export function cancelExports() {
  generation += 1;
}

export function exportCheckpoint() {
  const started = generation;
  return () => {
    if (started !== generation) throw new CanceledError();
  };
}
