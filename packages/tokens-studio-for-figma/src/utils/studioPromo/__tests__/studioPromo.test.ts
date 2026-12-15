import { TokenTypes } from '@/constants/TokenTypes';
import { TokenResolver } from '@/utils/TokenResolver';
import type { SingleToken } from '@/types/tokens';
import { answerQuestion, suggestQuestions } from '../askTokens';
import { buildSystemCard, sortColors } from '../systemCard';
import { runTokenCheckup } from '../tokenCheckup';
import { CODE_FORMATS, pickSample, tokensToCode } from '../tokensToCode';
import { nameFoundColors } from '../foundColors';
import { findPlan, getMonthlyPrice, PLANS } from '../plans';
import type { PromoToken } from '../types';

const resolve = (tokens: SingleToken[]) => new TokenResolver([]).setTokens(tokens) as PromoToken[];
const color = (name: string, value: string, description?: string) => ({
  name, value, type: TokenTypes.COLOR, description,
}) as SingleToken;

const TOKENS = resolve([
  color('color.blue.500', '#0000ff', 'Base blue'),
  color('color.brand', '{color.blue.500}'),
  color('button.primary.bg', '{color.brand}'),
  { name: 'space.4', value: '1rem', type: TokenTypes.SPACING } as SingleToken,
  { name: 'opacity.half', value: '0.5', type: TokenTypes.OPACITY } as SingleToken,
  { name: 'font.body', value: 'Inter', type: TokenTypes.FONT_FAMILIES } as SingleToken,
]);

const code = (format: Parameters<typeof tokensToCode>[1], tokens = TOKENS) => tokensToCode(tokens, format).lines.map((line) => line.text).join('\n');

describe('tokensToCode', () => {
  it('keeps references as variables in CSS', () => {
    expect(code('css')).toBe([
      ':root {',
      '  --color-blue-500: #0000ff;',
      '  --color-brand: var(--color-blue-500);',
      '  --button-primary-bg: var(--color-brand);',
      '  --space-4: 1rem;',
      '  --opacity-half: 0.5;',
      '  --font-body: Inter;',
      '}',
    ].join('\n'));
  });

  it('writes worked-out native values', () => {
    expect(code('swift')).toContain('static let colorBrand = Color(red: 0.000, green: 0.000, blue: 1.000)');
    expect(code('swift')).toContain('static let space4 = CGFloat(16)');
    expect(code('compose')).toContain('val colorBrand = Color(0xFF0000FF)');
    expect(code('compose')).toContain('val space4 = 16.dp');
    expect(code('android')).toContain('<dimen name="space_4">16dp</dimen>');
    expect(code('android')).toContain('<color name="color_brand">#FF0000FF</color>');
    expect(code('flutter')).toContain('static const space4 = 16;');
    expect(code('react-native')).toContain('space4: 16,');
    expect(code('typescript')).toContain("export const colorBrand = '#0000ff';");
  });

  it('writes valid JSON for DTCG, with references', () => {
    const json = JSON.parse(code('dtcg'));
    expect(json.color.brand).toEqual({ $type: 'color', $value: '{color.blue.500}' });
  });

  it('leaves out composite and broken tokens', () => {
    const tokens = resolve([
      color('broken', '{nope}'),
      { name: 'shadow', value: { x: '0' }, type: TokenTypes.BOX_SHADOW } as unknown as SingleToken,
    ]);
    CODE_FORMATS.forEach(({ id }) => expect(tokensToCode(tokens, id)).toMatchObject({ shown: 0, total: 2 }));
  });

  it('samples every type before taking more of one', () => {
    expect(pickSample(TOKENS, 4).map((token) => token.type)).toEqual([
      TokenTypes.COLOR, TokenTypes.SPACING, TokenTypes.OPACITY, TokenTypes.FONT_FAMILIES,
    ]);
  });
});

describe('runTokenCheckup', () => {
  it('finds broken references, repeated colours and mixed naming', () => {
    const { score, checks } = runTokenCheckup(resolve([
      color('brandColor', '#ff0000', 'a'),
      color('accentColor', '#FF0000', 'b'),
      color('text-muted', '#333333', 'c'),
      color('broken', '{nope}', 'd'),
    ]));
    const byId = Object.fromEntries(checks.map((check) => [check.id, check]));
    expect(byId.references.count).toBe(1);
    expect(byId.duplicates.count).toBe(1);
    expect(byId.naming).toMatchObject({ count: 1, title: '1 name not in camelCase' });
    expect(byId.descriptions.count).toBe(0);
    expect(score).toBe(100 - checks.reduce((sum, check) => sum + check.cost, 0));
  });

  it('gives a clean file 100 and an empty one no checks', () => {
    expect(runTokenCheckup(resolve([color('red', '#ff0000', 'Danger')])).score).toBe(100);
    expect(runTokenCheckup([]).checks).toEqual([]);
  });

  it('does not count an alias as a repeated colour', () => {
    const { checks } = runTokenCheckup(TOKENS);
    expect(checks.find((check) => check.id === 'duplicates')!.count).toBe(0);
  });
});

describe('askTokens', () => {
  it('follows references to everything that changes', () => {
    const answer = answerQuestion({ kind: 'impact', token: 'color.blue.500' }, TOKENS);
    expect(answer.text).toContain('2 tokens change');
    expect(answer.rows.map((row) => row.name)).toEqual(['color.brand', 'button.primary.bg']);
  });

  it('traces a value to its source', () => {
    const answer = answerQuestion({ kind: 'trace', token: 'button.primary.bg' }, TOKENS);
    expect(answer.text).toBe('It follows 2 references and ends at color.blue.500.');
  });

  it('finds the closest colour', () => {
    expect(answerQuestion({ kind: 'closest', color: '#0505f5' }, TOKENS).text).toContain('Use color.blue.500');
  });

  it('survives references that point at each other', () => {
    const loop = [color('a', '{b}'), color('b', '{a}')].map((token) => ({ ...token, rawValue: token.value })) as PromoToken[];
    expect(answerQuestion({ kind: 'impact', token: 'a' }, loop).rows).toHaveLength(1);
    expect(answerQuestion({ kind: 'trace', token: 'a' }, loop).rows).toHaveLength(2);
  });

  it('suggests only questions this file can answer', () => {
    expect(suggestQuestions(TOKENS).map((question) => question.kind)).toEqual(['impact', 'closest', 'trace']);
    expect(suggestQuestions([])).toEqual([]);
  });
});

describe('buildSystemCard', () => {
  it('summarises the file', () => {
    expect(buildSystemCard(TOKENS, 2, 0)).toMatchObject({
      archetype: 'The Minimalist', tokens: 6, connected: 33, busiest: { name: 'color.blue.500', count: 2 }, colors: ['#0000ff'],
    });
  });

  it('puts greys before hues', () => {
    expect(sortColors(['#ff0000', '#ffffff', '#000000'])).toEqual(['#000000', '#ffffff', '#ff0000']);
  });
});

describe('plans', () => {
  const situation = {
    editors: 1, needs: [], themeGroups: 0, mostThemesInGroup: 0,
  };

  it('picks the smallest plan that covers everything', () => {
    expect(findPlan(situation).plan).toBe('free');
    expect(findPlan({ ...situation, themeGroups: 2 })).toEqual({ plan: 'team', reason: 'Team covers the 2 theme groups in this file.' });
    expect(findPlan({ ...situation, needs: ['plugin'] }).plan).toBe('team');
    expect(findPlan({ ...situation, editors: 2, needs: ['unlimited'] }).plan).toBe('organization');
  });

  it('works out the monthly price', () => {
    const [, team, organization] = PLANS;
    expect(getMonthlyPrice(team, 3, 'monthly').total).toBe(147);
    expect(getMonthlyPrice(organization, 5, 'yearly').total).toBe(499);
    expect(getMonthlyPrice(organization, 7, 'yearly')).toEqual({ total: 597, note: '5 editors included, 2 more at €49' });
  });
});

describe('nameFoundColors', () => {
  it('merges colours that look the same and names them by hue', () => {
    const found = nameFoundColors([{ hex: '#2f6fed', count: 9 }, { hex: '#3070ee', count: 2 }, { hex: '#e5252f', count: 4 }, { hex: '#777777', count: 1 }]);
    expect(found.map(({ hex, count, merged }) => [hex, count, merged])).toEqual([
      ['#2f6fed', 11, ['#3070ee']], ['#e5252f', 4, []], ['#777777', 1, []],
    ]);
    expect(found.map((color) => color.name.split('.')[1])).toEqual(['blue', 'red', 'gray']);
  });

  it('never gives two colours the same name', () => {
    const shades = ['#0000ff', '#1a2cff', '#2a10ee', '#0a3cf0', '#3d3df5'].map((hex, i) => ({ hex, count: i + 1 }));
    const names = nameFoundColors(shades).map((color) => color.name);
    expect(new Set(names).size).toBe(names.length);
  });
});
