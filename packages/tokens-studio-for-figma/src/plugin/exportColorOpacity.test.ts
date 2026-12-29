import { ColorModifierTypes } from '@/constants/ColorModifierTypes';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import { getVariablesWithoutZombies } from './getVariablesWithoutZombies';
import updateVariables, { CreateVariableTypes } from './updateVariables';
import updateVariablesToReference from './updateVariablesToReference';

jest.mock('./getVariablesWithoutZombies');

const MODE = 'mode';
const alias = (id: string) => ({ type: 'VARIABLE_ALIAS', id });
const modify = (type: ColorModifierTypes, value: string) => ({
  value: '{base}',
  $extensions: { 'studio.tokens': { modify: { type, value, space: 'srgb' } } },
});
const linked = (opacity: unknown) => ({ color: alias('base'), opacity });

function makeVariable(id: string, name: string, resolvedType: string, value: unknown) {
  const valuesByMode: Record<string, unknown> = { [MODE]: value };
  return {
    id,
    key: `key-${id}`,
    name,
    resolvedType,
    variableCollectionId: 'collection',
    remote: false,
    scopes: [],
    codeSyntax: {},
    description: '',
    valuesByMode,
    setValueForMode: jest.fn((mode: string, newValue: unknown) => { valuesByMode[mode] = newValue; }),
  };
}

// Resolves the tokens and runs both export passes, like exporting from the plugin does
async function exportCard(card: Record<string, unknown>, existingValue: unknown) {
  const background = makeVariable('background', 'card/background', 'COLOR', existingValue);
  const variables = [
    makeVariable('base', 'base', 'COLOR', {
      r: 0, g: 0, b: 0, a: 1,
    }),
    makeVariable('half', 'half', 'FLOAT', 50),
    background,
  ];
  (getVariablesWithoutZombies as jest.Mock).mockResolvedValue(variables);
  figma.variables.getLocalVariables = jest.fn(() => variables) as any;
  figma.variables.getVariableById = jest.fn((id) => variables.find((v) => v.id === id)) as any;
  figma.variables.importVariableByKeyAsync = jest.fn(async (key) => variables.find((v) => v.key === key)) as any;

  const { referenceVariableCandidate } = await updateVariables({
    collection: { id: 'collection', modes: [{ modeId: MODE, name: MODE }] },
    mode: MODE,
    theme: {
      id: 'light',
      name: 'light',
      selectedTokenSets: { global: TokenSetStatus.ENABLED },
      $figmaVariableReferences: { base: 'key-base', half: 'key-half', 'card.background': 'key-background' },
    },
    tokens: {
      global: [
        { name: 'base', type: TokenTypes.COLOR, value: '#000d3a' },
        { name: 'half', type: TokenTypes.OPACITY, value: '50%' },
        { name: 'card.background', type: TokenTypes.COLOR, ...card },
      ],
    },
    settings: { variablesColor: true, variablesNumber: true, baseFontSize: '16' },
    overallConfig: {},
  } as unknown as CreateVariableTypes);
  await updateVariablesToReference(
    new Map(variables.map((v) => [v.name.split('/').join('.'), v.key])),
    referenceVariableCandidate,
  );
  return background;
}

describe('exporting a referenced color with an opacity', () => {
  describe.each([
    ['a flat color', {
      r: 1, g: 1, b: 1, a: 1,
    }],
    ['a plain alias', alias('base')],
    ['a linked color', linked(50)],
  ])('onto %s', (_, existingValue) => {
    it.each([
      ['rgba', { value: 'rgba({base}, 0.5)' }, linked(50)],
      ['an alpha modifier', modify(ColorModifierTypes.ALPHA, '0.5'), linked(50)],
      ['a percentage alpha modifier', modify(ColorModifierTypes.ALPHA, '50%'), linked(50)],
      ['an alpha modifier with a reference', modify(ColorModifierTypes.ALPHA, '{half}'), linked(alias('half'))],
    ])('links %s', async (_name, card, expected) => {
      const background = await exportCard(card, existingValue);
      expect(background.valuesByMode[MODE]).toEqual(expected);
    });

    it('writes a flat color for modifiers that change the color', async () => {
      const background = await exportCard(modify(ColorModifierTypes.LIGHTEN, '0.5'), existingValue);
      expect(background.valuesByMode[MODE]).toEqual(expect.objectContaining({ r: expect.any(Number), a: 1 }));
    });
  });

  it('does not rewrite a color that is already linked', async () => {
    const background = await exportCard(modify(ColorModifierTypes.ALPHA, '0.5'), linked(50));
    expect(background.setValueForMode).not.toHaveBeenCalled();
  });
});
