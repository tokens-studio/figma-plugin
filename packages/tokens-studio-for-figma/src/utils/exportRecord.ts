import type { SettingsState } from '@/app/store/models/settings';
import type { ThemeObject } from '@/types';
import type { AnyTokenList } from '@/types/tokens';
import type { ExportRecord } from '@/types/FigmaWriteReceipt';
import type { TokenChange } from '@/types/TokenChangeLog';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import { tokenTypesToCreateVariable } from '@/constants/VariableTypes';
import { diffFingerprints, fingerprintTokens, hashString } from './tokenFingerprint';

export type ExportSource = { source: 'themes' | 'sets'; sources: string[] };

const exportedTokenTypes = new Set<string>([
  ...tokenTypesToCreateVariable,
  TokenTypes.TYPOGRAPHY,
  TokenTypes.BOX_SHADOW,
]);

const EXPORT_SETTINGS: (keyof SettingsState)[] = [
  'variablesColor', 'variablesNumber', 'variablesString', 'variablesBoolean', 'variablesMotion',
  'stylesColor', 'stylesTypography', 'stylesEffect',
  'baseFontSize', 'aliasBaseFontSize',
  'ignoreFirstPartForStyles', 'prefixStylesWithThemeName', 'createStylesWithVariableReferences',
  'renameExistingStylesAndVariables', 'removeStylesAndVariablesWithoutConnection',
];

// The sets an export reads: for themes, every set a selected theme turns on or uses as source.
export function setsForExport(themes: ThemeObject[], { source, sources }: ExportSource): Set<string> {
  if (source === 'sets') return new Set(sources);
  const sets = new Set<string>();
  themes.filter((theme) => sources.includes(theme.id)).forEach((theme) => {
    Object.entries(theme.selectedTokenSets).forEach(([set, status]) => {
      if (status !== TokenSetStatus.DISABLED) sets.add(set);
    });
  });
  return sets;
}

function settingsHash(settings: SettingsState, themes: ThemeObject[], exportSource: ExportSource) {
  const relevantSettings = EXPORT_SETTINGS.map((key) => settings[key]);
  const relevantThemes = exportSource.source === 'themes'
    ? themes.filter((t) => exportSource.sources.includes(t.id)).map((t) => [t.id, t.name, t.group, t.selectedTokenSets])
    : [];
  return hashString(JSON.stringify([relevantSettings, relevantThemes, exportSource.source, exportSource.sources]));
}

export function buildExportRecord(
  tokens: Record<string, AnyTokenList>,
  themes: ThemeObject[],
  settings: SettingsState,
  exportSource: ExportSource,
  now = Date.now(),
): ExportRecord {
  const sets = setsForExport(themes, exportSource);
  return {
    version: 1,
    exportedAt: now,
    exportedBy: null,
    source: exportSource.source,
    sources: exportSource.sources,
    settingsHash: settingsHash(settings, themes, exportSource),
    tokens: fingerprintTokens(tokens, (set) => sets.has(set), (token) => exportedTokenTypes.has(token.type)),
  };
}

export type ExportStatus =
  | { state: 'never' }
  | { state: 'inSync'; record: ExportRecord }
  | { state: 'changes'; record: ExportRecord; changes: TokenChange[]; settingsChanged: boolean };

// What the same export as last time would write now.
export function getExportStatus(
  record: ExportRecord | null,
  tokens: Record<string, AnyTokenList>,
  themes: ThemeObject[],
  settings: SettingsState,
): ExportStatus {
  if (!record) return { state: 'never' };
  const current = buildExportRecord(tokens, themes, settings, { source: record.source, sources: record.sources }, record.exportedAt);
  const changes = diffFingerprints(record.tokens, current.tokens);
  const settingsChanged = current.settingsHash !== record.settingsHash;
  if (changes.length === 0 && !settingsChanged) return { state: 'inSync', record };
  return {
    state: 'changes', record, changes, settingsChanged,
  };
}
