import { appendTokenChanges, changesSinceSeen, MERGE_WINDOW_MS } from '../tokenChangeLog';

const ana = { id: 'ana', name: 'Ana' };
const ben = { id: 'ben', name: 'Ben' };
const fp = (value: string, more: Record<string, string> = {}) => ({
  'core/a': [`h${value}`, value] as [string, string],
  ...Object.fromEntries(Object.entries(more).map(([k, v]) => [k, [`h${v}`, v] as [string, string]])),
});

describe('tokenChangeLog', () => {
  it('stores the first save as the baseline, with no entry', () => {
    const log = appendTokenChanges(null, fp('1'), ana, 1000);
    expect(log.entries).toEqual([]);
    expect(log.seen.ana).toBe(1000);
  });

  it('records who changed what, and merges saves of one person close together', () => {
    let log = appendTokenChanges(null, fp('1'), ana, 0);
    log = appendTokenChanges(log, fp('2'), ana, 1000);
    log = appendTokenChanges(log, fp('3', { 'core/b': 'x' }), ana, 2000);
    expect(log.entries).toHaveLength(1);
    expect(log.entries[0].changes).toEqual([
      {
        key: 'core/a', kind: 'changed', before: '1', after: '3',
      },
      { key: 'core/b', kind: 'added', after: 'x' },
    ]);
    log = appendTokenChanges(log, fp('4', { 'core/b': 'x' }), ana, 2000 + MERGE_WINDOW_MS + 1);
    expect(log.entries).toHaveLength(2);
  });

  it('shows another person the changes made since they last looked, not their own', () => {
    let log = appendTokenChanges(null, fp('1'), ana, 0);
    log = { ...log, seen: { ...log.seen, ben: 10 } };
    log = appendTokenChanges(log, fp('2'), ana, 100);
    const forBen = changesSinceSeen(log, ben, 200);
    expect(forBen.entries).toHaveLength(1);
    expect(forBen.entries[0].by.name).toBe('Ana');
    expect(forBen.editors.map((e) => e.id).sort()).toEqual(['ana', 'ben']);
    expect(forBen.editors.find((e) => e.id === 'ana')).toMatchObject({ total: 1, lastAt: 100 });
    expect(changesSinceSeen(log, ana, 200).entries).toHaveLength(0);
  });

  it('shows nothing to a person who never opened the log', () => {
    let log = appendTokenChanges(null, fp('1'), ana, 0);
    log = appendTokenChanges(log, fp('2'), ana, 100);
    expect(changesSinceSeen(log, ben, 200).entries).toEqual([]);
  });

  it('keeps the fingerprints but records nothing without a known user', () => {
    let log = appendTokenChanges(null, fp('1'), ana, 0);
    log = appendTokenChanges(log, fp('2'), null, 100);
    expect(log.entries).toEqual([]);
    expect(log.fingerprints['core/a'][1]).toBe('2');
  });
});
