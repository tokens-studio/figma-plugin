import { defaultTokenValueRetriever } from './TokenValueRetriever';
import setEffectValuesOnTarget from './setEffectValuesOnTarget';
import { setTextValuesOnTarget } from './setTextValuesOnTarget';

describe('repeated style exports', () => {
  afterEach(() => { jest.restoreAllMocks(); });

  it('keeps shadow bindings and only assigns effects and description on change', async () => {
    const target = { effects: [], description: '' } as unknown as EffectStyle;
    const effects = jest.fn();
    const description = jest.fn();
    Object.defineProperties(target, {
      effects: { get: () => effects.mock.calls.slice(-1)[0]?.[0] ?? [], set: effects },
      description: { get: () => description.mock.calls.slice(-1)[0]?.[0] ?? '', set: description },
    });
    jest.spyOn(defaultTokenValueRetriever, 'get').mockReturnValue({
      description: 'Elevation',
      value: {
        type: 'dropShadow', color: '#000000', x: 2, y: 3, blur: 4, spread: 5,
      },
      resolvedValueWithReferences: {
        x: '{x}', y: '{y}', blur: '{blur}', spread: '{spread}',
      },
    });
    jest.spyOn(defaultTokenValueRetriever, 'getVariableReference').mockImplementation(async (id) => ({ id } as Variable));
    const previous = figma.variables.setBoundVariableForEffect;
    figma.variables.setBoundVariableForEffect = (effect, field, variable) => ({
      ...effect,
      boundVariables: { ...('boundVariables' in effect && effect.boundVariables), [field]: { type: 'VARIABLE_ALIAS', id: variable?.id } },
    });
    try {
      await setEffectValuesOnTarget(target, 'shadow', '16');
      await setEffectValuesOnTarget(target, 'shadow', '16');
      expect(effects).toHaveBeenCalledTimes(1);
      expect(target.effects[0]).toMatchObject({
        boundVariables: {
          offsetX: { id: 'x' }, offsetY: { id: 'y' }, radius: { id: 'blur' }, spread: { id: 'spread' },
        },
      });
      expect(description).toHaveBeenCalledTimes(1);
      expect(target.description).toBe('Elevation');
    } finally {
      figma.variables.setBoundVariableForEffect = previous;
    }
  });

  it('leaves matching typography aliases intact and clears the binding on a raw value', async () => {
    const setBoundVariable = jest.fn();
    const size = jest.fn();
    const description = jest.fn();
    const target = {
      fontName: { family: 'Inter', style: 'Regular' },
      boundVariables: { fontSize: { type: 'VARIABLE_ALIAS', id: 'size' } },
      setBoundVariable,
    } as unknown as TextNode;
    Object.defineProperties(target, {
      fontSize: { get: () => 16, set: size },
      description: { get: () => description.mock.calls.slice(-1)[0]?.[0] ?? '', set: description },
    });
    const value = { fontSize: '16' };
    const get = jest.spyOn(defaultTokenValueRetriever, 'get').mockReturnValue({
      description: 'Label', value, resolvedValueWithReferences: { fontSize: '{size}' },
    });
    const lookup = jest.spyOn(defaultTokenValueRetriever, 'getVariableReference').mockResolvedValue({ id: 'size' } as Variable);
    await setTextValuesOnTarget(target, 'label');
    await setTextValuesOnTarget(target, 'label');
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(setBoundVariable).not.toHaveBeenCalled();
    expect(size).not.toHaveBeenCalled();
    expect(description).toHaveBeenCalledTimes(1);
    expect(description).toHaveBeenCalledWith('Label');

    get.mockReturnValue({ value, resolvedValueWithReferences: value });
    await setTextValuesOnTarget(target, 'label');
    expect(size).toHaveBeenCalledWith(16);
    Object.assign(target, { boundVariables: {} });
    await setTextValuesOnTarget(target, 'label');
    expect(size).toHaveBeenCalledTimes(1);
  });
});
