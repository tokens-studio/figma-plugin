import fs from 'fs';
import path from 'path';
import en from './lang/en/tokens.json';
import es from './lang/es/tokens.json';
import fr from './lang/fr/tokens.json';
import hi from './lang/hi/tokens.json';
import nl from './lang/nl/tokens.json';
import zh from './lang/zh/tokens.json';

// The Simple view and Studio sync messages ship in every language, with the placeholders English fills in.
const SECTIONS = ['importVariablesStudioSimpleViewDescription', 'simpleView', 'studioSync'] as const;

function flatten(value: unknown, prefix = ''): Record<string, string> {
  if (typeof value === 'string') return { [prefix]: value };
  return Object.entries(value as Record<string, unknown>).reduce((all, [key, child]) => (
    { ...all, ...flatten(child, prefix ? `${prefix}.${key}` : key) }
  ), {} as Record<string, string>);
}
// A plural key counts once, whichever of its forms a language has (Chinese only has `_other`).
const base = (key: string) => key.replace(/_(zero|one|two|few|many|other)$/, '');
const placeholders = (text: string) => Array.from(new Set(text.match(/\{\{\w+\}\}/g) ?? [])).sort();

function sections(file: Record<string, unknown>) {
  return flatten(Object.fromEntries(SECTIONS.filter((key) => key in file).map((key) => [key, file[key]])));
}

describe.each([['es', es], ['fr', fr], ['hi', hi], ['nl', nl], ['zh', zh]])('%s', (_lang, file) => {
  const english = sections(en);
  const translated = sections(file as Record<string, unknown>);

  it('has every Simple view key', () => {
    const want = Array.from(new Set(Object.keys(english).map(base))).sort();
    const have = Array.from(new Set(Object.keys(translated).map(base))).sort();
    expect(have).toEqual(want);
  });

  it('fills in the same placeholders as English', () => {
    Object.entries(translated).forEach(([key, text]) => {
      const englishText = english[key] ?? english[`${base(key)}_other`] ?? english[base(key)];
      expect([key, placeholders(text)]).toEqual([key, placeholders(englishText)]);
    });
  });
});

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

it('keeps only Simple view labels the UI uses', () => {
  const source = sourceFiles(path.join(__dirname, '../app')).map((file) => fs.readFileSync(file, 'utf8')).join('\n');
  const labels = Object.entries(en.simpleView).filter(([, value]) => typeof value === 'string').map(([key]) => key);
  expect(labels.filter((key) => !source.includes(`simpleView.${key}`))).toEqual([]);
});
