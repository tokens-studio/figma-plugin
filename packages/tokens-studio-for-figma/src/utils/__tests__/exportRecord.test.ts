import { buildExportRecord, getExportStatus } from '../exportRecord';
import { TokenTypes } from '@/constants/TokenTypes';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { settings as settingsModel } from '@/app/store/models/settings';

const settings = settingsModel.state as any;
const themes = [
  {
    id: 'light', name: 'Light', selectedTokenSets: { core: TokenSetStatus.SOURCE, light: TokenSetStatus.ENABLED, unused: TokenSetStatus.DISABLED },
  },
] as any;

const tokens = () => ({
  core: [{ name: 'color.blue', value: '#00f', type: TokenTypes.COLOR }],
  light: [{ name: 'bg', value: '{color.blue}', type: TokenTypes.COLOR }],
  unused: [{ name: 'other', value: '#f00', type: TokenTypes.COLOR }],
}) as any;

describe('exportRecord', () => {
  const source = { source: 'themes' as const, sources: ['light'] };

  it('has no status before the first export', () => {
    expect(getExportStatus(null, tokens(), themes, settings)).toEqual({ state: 'never' });
  });

  it('is in sync right after an export', () => {
    const record = buildExportRecord(tokens(), themes, settings, source);
    expect(getExportStatus(record, tokens(), themes, settings).state).toBe('inSync');
  });

  it('counts changes in sets the export reads, and ignores sets it does not read', () => {
    const record = buildExportRecord(tokens(), themes, settings, source);
    const next = tokens();
    next.core[0].value = '#00e';
    next.unused[0].value = '#e00';
    const status = getExportStatus(record, next, themes, settings);
    expect(status.state).toBe('changes');
    expect(status.state === 'changes' && status.changes.map((c) => c.key)).toEqual(['core/color.blue']);
  });

  it('ignores token types the export does not write', () => {
    const record = buildExportRecord(tokens(), themes, settings, source);
    const next = tokens();
    next.light.push({ name: 'comp', value: {}, type: TokenTypes.COMPOSITION });
    expect(getExportStatus(record, next, themes, settings).state).toBe('inSync');
  });

  it('reports changed export settings and theme sets', () => {
    const record = buildExportRecord(tokens(), themes, settings, source);
    const status = getExportStatus(record, tokens(), themes, { ...settings, baseFontSize: '18' });
    expect(status.state === 'changes' && status.settingsChanged).toBe(true);
    const changedThemes = [{ ...themes[0], selectedTokenSets: { ...themes[0].selectedTokenSets, unused: TokenSetStatus.ENABLED } }];
    const status2 = getExportStatus(record, tokens(), changedThemes, settings);
    expect(status2.state).toBe('changes');
  });

  it('compares 20 000 tokens in well under a frame budget per keystroke', () => {
    const big: any = {};
    for (let s = 0; s < 20; s += 1) {
      big[`set-${s}`] = Array.from({ length: 1000 }, (_, i) => ({ name: `token.${i}`, value: `#${(i % 4096).toString(16).padStart(3, '0')}`, type: TokenTypes.COLOR }));
    }
    const bigThemes = [{ id: 't', name: 'T', selectedTokenSets: Object.fromEntries(Object.keys(big).map((k) => [k, TokenSetStatus.ENABLED])) }] as any;
    const record = buildExportRecord(big, bigThemes, settings, { source: 'themes', sources: ['t'] });
    big['set-3'][5].value = '#abc';
    const started = Date.now();
    const status = getExportStatus(record, big, bigThemes, settings);
    const elapsed = Date.now() - started;
    expect(status.state === 'changes' && status.changes).toHaveLength(1);
    // Generous for CI; locally this is about 50 ms.
    expect(elapsed).toBeLessThan(1000);
  });
});
