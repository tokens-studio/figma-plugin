import { TokenChangeLogProperty } from '@/figmaStorage/TokenChangeLogProperty';
import type { TokenChangeLog } from '@/types/TokenChangeLog';
import {
  appendTokenChanges, changesSinceSeen, EDITOR_WINDOW_MS, forgetMe, MERGE_WINDOW_MS, recordTokenChanges, removePerson,
} from '../tokenChangeLog';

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

  it('keeps nothing about a person for longer than 30 days', () => {
    let log = appendTokenChanges(null, fp('1'), ana, 0);
    log = appendTokenChanges(log, fp('2'), ana, 1000);
    log = appendTokenChanges(log, fp('3'), ben, 1000 + EDITOR_WINDOW_MS);
    expect(log.entries.map((entry) => entry.by.id)).toEqual(['ben']);
    expect(Object.keys(log.seen)).toEqual(['ben']);
  });

  it('takes one person out without touching the others', () => {
    let log = appendTokenChanges(null, fp('1'), ana, 0);
    log = appendTokenChanges(log, fp('2'), ana, 1000);
    log = appendTokenChanges(log, fp('3'), ben, 2000);
    const without = removePerson(log, 'ana');
    expect(JSON.stringify([without.entries, without.seen])).not.toContain('ana');
    expect(without.entries).toHaveLength(1);
  });

  describe('in the file', () => {
    let stored: TokenChangeLog | null;

    beforeEach(() => {
      stored = null;
      (figma as any).currentUser = ana;
      const later = <T>(value: T) => new Promise<T>((resolve) => { setTimeout(() => resolve(value), 1); });
      jest.spyOn(TokenChangeLogProperty, 'read').mockImplementation(() => later(stored));
      jest.spyOn(TokenChangeLogProperty, 'write').mockImplementation(async (log) => {
        await later(null);
        stored = log;
        return true as any;
      });
    });
    afterEach(() => jest.restoreAllMocks());

    it('keeps both of two saves at the same time', async () => {
      await recordTokenChanges(fp('1'), true);
      await Promise.all([recordTokenChanges(fp('1', { 'core/b': 'x' }), true), recordTokenChanges(fp('1', { 'core/b': 'x', 'core/c': 'y' }), true)]);
      expect(stored!.entries[0].changes.map((change) => change.key)).toEqual(['core/b', 'core/c']);
    });

    it('does not name the person who pulled', async () => {
      await recordTokenChanges(fp('1'), true);
      await recordTokenChanges(fp('2'), false);
      expect(stored!.entries).toEqual([]);
      expect(stored!.fingerprints['core/a'][1]).toBe('2');
    });

    it('forgets the current user', async () => {
      await recordTokenChanges(fp('1'), true);
      await recordTokenChanges(fp('2'), true);
      await forgetMe();
      expect(stored!.entries).toEqual([]);
      expect(stored!.seen).toEqual({});
    });
  });
});
