import { makeToken } from '@/utils/test/tokens';
import { TokenTypes } from '@/constants/TokenTypes';
import { ResolveTokenValuesResult } from './tokenHelpers';
import checkIfTokenCanCreateVariable from './checkIfTokenCanCreateVariable';
import { SettingsState } from '@/app/store/models/settings';

const settings: SettingsState = {
  variablesColor: true,
  variablesNumber: true,
  variablesString: true,
  variablesBoolean: true,
  variablesMotion: true,
  renameExistingStylesAndVariables: true,
  removeStylesAndVariablesWithoutConnection: true,
};

describe('checkIfTokenCanCreateVariable', () => {
  it('multi value border radius and spacing tokens can\'t create variable', () => {
    const multiValueBorderRadiusToken = makeToken('border-radius-multi-value', TokenTypes.BORDER_RADIUS, '1 2') as ResolveTokenValuesResult;
    const multiValueSpacingToken = makeToken('spacing-multi-value', TokenTypes.SPACING, '1 2') as ResolveTokenValuesResult;
    expect(checkIfTokenCanCreateVariable(multiValueBorderRadiusToken, settings)).toBe(false);
    expect(checkIfTokenCanCreateVariable(multiValueSpacingToken, settings)).toBe(false);
  });

  it('gradient colors can\'t create variable', () => {
    const linearGradientColor = {
      name: 'linear-gradient-color',
      value: 'linear-gradient(90deg, rgba(2,0,36,1) 0%, rgba(9,9,121,1) 35%, rgba(0,212,255,1) 100%)',
      type: TokenTypes.COLOR,
    } as ResolveTokenValuesResult;

    const radialGradientColor = makeToken('radial-gradient-color', TokenTypes.COLOR, 'radial-gradient(circle, #ff0000 0%, #0000ff 100%)') as ResolveTokenValuesResult;

    const conicGradientColor = makeToken('conic-gradient-color', TokenTypes.COLOR, 'conic-gradient(from 90deg, #ff0000, #0000ff)') as ResolveTokenValuesResult;

    expect(checkIfTokenCanCreateVariable(linearGradientColor, settings)).toBe(false);
    expect(checkIfTokenCanCreateVariable(radialGradientColor, settings)).toBe(false);
    expect(checkIfTokenCanCreateVariable(conicGradientColor, settings)).toBe(false);
  });

  it('should return false for color token when variablesColor setting is false', () => {
    const colorToken = makeToken('color-token', TokenTypes.COLOR, '#FF0000') as ResolveTokenValuesResult;
    expect(checkIfTokenCanCreateVariable(colorToken, { ...settings, variablesColor: false })).toBe(false);
  });

  it('should return false for number token when variablesNumber setting is false', () => {
    const numberToken = makeToken('number-token', TokenTypes.NUMBER, '10') as ResolveTokenValuesResult;
    expect(checkIfTokenCanCreateVariable(numberToken, { ...settings, variablesNumber: false })).toBe(false);
  });

  it('should return false for string token when variablesString setting is false', () => {
    const stringToken = makeToken('string-token', TokenTypes.STRING, 'Hello') as ResolveTokenValuesResult;

    expect(checkIfTokenCanCreateVariable(stringToken, {
      ...settings,
      variablesString: false,
    })).toBe(false);
  });

  it('should return false for boolean token when variablesBoolean setting is false', () => {
    const booleanToken = makeToken('boolean-token', TokenTypes.BOOLEAN, 'true') as ResolveTokenValuesResult;
    expect(checkIfTokenCanCreateVariable(booleanToken, {
      ...settings,
      variablesBoolean: false,
    })).toBe(false);
  });

  it('should return false for font weights token when variablesNumber setting is false and value is numeric', () => {
    const fontWeightsToken = makeToken('font-weights-token', TokenTypes.FONT_WEIGHTS, '400') as ResolveTokenValuesResult;
    expect(checkIfTokenCanCreateVariable(fontWeightsToken, {
      ...settings,
      variablesNumber: false,
    })).toBe(false);
  });

  it('should return false for font weights token when variablesString setting is false and value is not numeric', () => {
    const fontWeightsToken = makeToken('font-weights-token', TokenTypes.FONT_WEIGHTS, 'bold') as ResolveTokenValuesResult;
    expect(checkIfTokenCanCreateVariable(fontWeightsToken, {
      ...settings,
      variablesString: false,
    })).toBe(false);
  });

  it('should return false for line heights token when value is "AUTO"', () => {
    const lineHeightsToken = makeToken('line-heights-token', TokenTypes.LINE_HEIGHTS, 'AUTO') as ResolveTokenValuesResult;
    expect(checkIfTokenCanCreateVariable(lineHeightsToken, settings)).toBe(false);
  });

  it('should return false for percentage values on non-text tokens', () => {
    const percentageToken = makeToken('percentage-token', TokenTypes.COLOR, '50%') as ResolveTokenValuesResult;
    expect(checkIfTokenCanCreateVariable(percentageToken, settings)).toBe(false);
  });

  it('should return true for valid tokens and settings', () => {
    const validToken = makeToken('valid-token', TokenTypes.NUMBER, '10') as ResolveTokenValuesResult;
    expect(checkIfTokenCanCreateVariable(validToken, settings)).toBe(true);
  });

  it('gates duration and cubicBezier tokens on variablesMotion', () => {
    const duration = makeToken('motion.fast', TokenTypes.DURATION, '200ms') as ResolveTokenValuesResult;
    const bezier = makeToken('motion.easing.emphasized', TokenTypes.CUBIC_BEZIER, '0.4, 0, 0.2, 1') as ResolveTokenValuesResult;
    expect(checkIfTokenCanCreateVariable(duration, settings)).toBe(true);
    expect(checkIfTokenCanCreateVariable(bezier, settings)).toBe(true);
    expect(checkIfTokenCanCreateVariable(duration, { ...settings, variablesMotion: false })).toBe(false);
    expect(checkIfTokenCanCreateVariable(bezier, { ...settings, variablesMotion: false })).toBe(false);
  });
});
