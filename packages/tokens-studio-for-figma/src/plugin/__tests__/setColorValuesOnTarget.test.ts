import { TokenTypes } from '@/constants/TokenTypes';
import { defaultTokenValueRetriever } from '../TokenValueRetriever';
import setColorValuesOnTarget from '../setColorValuesOnTarget';
import * as tryApplyColorVariableIdModule from '@/utils/tryApplyColorVariableId';
import { mockImportVariableByKeyAsync, mockSetBoundVariableForPaint } from '../../../tests/__mocks__/figmaMock';

describe('setColorValuesOnTarget', () => {
  beforeEach(() => {
    defaultTokenValueRetriever.initiate({
      tokens: [{
        name: 'red',
        type: TokenTypes.COLOR,
        value: '#ff0000',
        rawValue: '#ff0000',
        description: 'Red',
      }, {
        name: 'black',
        type: TokenTypes.COLOR,
        value: '#000000',
        rawValue: '#000000',
        description: 'Black',
      }, {
        name: 'gradient',
        type: TokenTypes.COLOR,
        value: 'linear-gradient(90deg, #000000 0%, #ffffff 100%)',
        rawValue: 'linear-gradient(90deg, #000000 0%, #ffffff 100%)',
      }, {
        name: 'ref-red',
        type: TokenTypes.COLOR,
        value: '#ff0000',
        rawValue: '{red}',
        description: 'Referenced Red',
      }, {
        name: 'gradient1',
        type: TokenTypes.COLOR,
        value: 'linear-gradient(90deg, #ff0000 0%, #000000 100%)',
        rawValue: 'linear-gradient(90deg, {red} 0%, {black} 100%)',
      }, {
        name: 'border',
        type: TokenTypes.BORDER,
        value: {
          color: '#ff0000',
          width: '12px',
          style: 'solid',
        },
        rawValue: '#ff0000' as any, // FIXME: Figure out why this is a string in the plugin, are the types incorrect, or should this be resolved as an object instead?
        description: 'Border',
      }, {
        // gradient token with a properly structured rawValue but a server-resolved
        // value that is a non-standard object notation string (not a CSS gradient).
        // Reproduces the bug: token.value = "{angle: 180, kind: linear, ...}".
        name: 'gradient-token-server-string',
        type: TokenTypes.GRADIENT,
        value: '{angle: 180, kind: linear, stops: [{color: #000000, position: 0},{color: #ffffff, position: 1}]}' as any,
        rawValue: {
          kind: 'linear',
          angle: 180,
          stops: [
            { color: '#000000', position: 0 },
            { color: '#ffffff', position: 1 },
          ],
        } as any,
      }, {
        // Tokens Studio sync: server string value, raw stops reference color tokens
        name: 'gradient-token-server-string-refs',
        type: TokenTypes.GRADIENT,
        value: '{angle: 90, kind: linear, stops: [{color: #ff0000, position: 0},{color: #000000, position: 1}]}' as any,
        rawValue: {
          kind: 'linear',
          angle: 90,
          stops: [
            { color: '{red}', position: 0 },
            { color: '{black}', position: 1 },
          ],
        } as any,
      }, {
        // gradient token where both value and rawValue are the structured object
        // (no server resolution applied).
        name: 'gradient-token-structured',
        type: TokenTypes.GRADIENT,
        value: {
          kind: 'linear',
          angle: 90,
          stops: [
            { color: '#ff0000', position: 0 },
            { color: '#0000ff', position: 1 },
          ],
        } as any,
        rawValue: {
          kind: 'linear',
          angle: 90,
          stops: [
            { color: '#ff0000', position: 0 },
            { color: '#0000ff', position: 1 },
          ],
        } as any,
      }],
      variableReferences: new Map([['red', '123']]),
      createStylesWithVariableReferences: true,
    });
  });

  it('should be able to update the paints on a style', async () => {
    const mockStyle = {
      type: 'PAINT',
      paints: [],
      description: '',
    } as unknown as PaintStyle;

    await setColorValuesOnTarget({ target: mockStyle, token: 'red', key: 'paints' });

    expect(mockStyle.description).toEqual('Red');

    expect(mockStyle.paints).toEqual([{
      type: 'SOLID',
      opacity: 1,
      color: { r: 1, g: 0, b: 0 },
    }]);
  });

  it('should be able to update the fills on a node', async () => {
    const mockNode = {
      type: 'RECTANGLE',
      fills: [],
    } as unknown as RectangleNode;

    await setColorValuesOnTarget({ target: mockNode, token: 'red', key: 'fills' });

    expect(mockNode.fills).toEqual([{
      type: 'SOLID',
      opacity: 1,
      color: { r: 1, g: 0, b: 0 },
    }]);
  });

  it('should be able to update the strokes on a node', async () => {
    const mockNode = {
      type: 'RECTANGLE',
      strokes: [],
    } as unknown as RectangleNode;

    await setColorValuesOnTarget({ target: mockNode, token: 'red', key: 'strokes' });

    expect(mockNode.strokes).toEqual([{
      type: 'SOLID',
      opacity: 1,
      color: { r: 1, g: 0, b: 0 },
    }]);
  });

  it('should be able to update the strokes on a node from a border style', async () => {
    const mockNode = {
      type: 'RECTANGLE',
      strokes: [],
    } as unknown as RectangleNode;

    await setColorValuesOnTarget({ target: mockNode, token: 'border', key: 'strokes' });

    expect(mockNode.strokes).toEqual([{
      type: 'SOLID',
      opacity: 1,
      color: { r: 1, g: 0, b: 0 },
    }]);
  });

  it('should be able to handle a linear gradient', async () => {
    const mockNode = {
      type: 'RECTANGLE',
      fills: [],
    } as unknown as RectangleNode;

    await setColorValuesOnTarget({ target: mockNode, token: 'gradient', key: 'fills' });

    expect(mockNode.fills).toMatchSnapshot();
  });

  // Test when token doesn't exist
  it('should handle non-existent token gracefully', async () => {
    const mockNode = {
      type: 'RECTANGLE',
      fills: [],
    } as unknown as RectangleNode;

    await setColorValuesOnTarget({ target: mockNode, token: 'non-existent-token', key: 'fills' });

    // Assert that fills have not been changed
    expect(mockNode.fills).toEqual([]);
  });

  // Test when token value is a reference to another token
  it('should handle token references correctly', async () => {
    const mockStyle = {
      paints: [],
    } as unknown as PaintStyle;

    mockImportVariableByKeyAsync.mockImplementationOnce(() => ({
      id: 'VariableID:3456',
      key: '34567',
      variableCollectionId: 'VariableCollectionId:23:23456',
      name: 'fg/subtle',
    }));

    await setColorValuesOnTarget({ target: mockStyle, token: 'ref-red', key: 'paints' });

    // Assert that fills have been updated to the referenced token's color
    expect(mockSetBoundVariableForPaint).toHaveBeenCalledWith({
      color: { r: 0, g: 0, b: 0 },
      type: 'SOLID',
    }, 'color', {
      id: 'VariableID:3456', key: '34567', name: 'fg/subtle', variableCollectionId: 'VariableCollectionId:23:23456',
    });
  });

  // Test a linear gradient token with references
  it('should handle a linear gradient token with references correctly', async () => {
    const mockStyle = {
      paints: [],
    } as unknown as PaintStyle;

    await setColorValuesOnTarget({ target: mockStyle, token: 'gradient1', key: 'paints' });

    expect(mockStyle.paints).toEqual([{
      type: 'GRADIENT_LINEAR',
      gradientStops: [
        {
          color: {
            r: 1,
            g: 0,
            b: 0,
            a: 1,
          },
          position: 0,
        }, {
          color: {
            r: 0,
            g: 0,
            b: 0,
            a: 1,
          },
          position: 1,
        },
      ],
      gradientTransform: [[1, 0, 0], [0, 1, 0]],
    }]);
  });

  // Test when token reference is not found
  it('should handle missing token references by applying the hex value', async () => {
    const mockStyle = {
      paints: [],
      consumers: [],
    } as unknown as PaintStyle;

    mockImportVariableByKeyAsync.mockImplementationOnce(() => null);

    await setColorValuesOnTarget({
      target: mockStyle, token: 'ref-red', key: 'paints', givenValue: '#ff0000',
    });

    // Assert that fills have been updated to the hex value of the token
    expect(mockSetBoundVariableForPaint).not.toHaveBeenCalledWith();
    expect(mockStyle.paints).toEqual([{
      type: 'SOLID',
      opacity: 1,
      color: { r: 1, g: 0, b: 0 },
    }]);
  });

  // Regression test: server-resolved token.value may be a non-standard object
  // notation string like "{angle: 180, kind: linear, stops: [...]}" rather than
  // a valid CSS gradient. getGradientPaint must fall back to rawValue in this case.
  it('should export a gradient token when token.value is a non-CSS server string', async () => {
    const mockStyle = {
      paints: [],
    } as unknown as PaintStyle;

    await setColorValuesOnTarget({ target: mockStyle, token: 'gradient-token-server-string', key: 'paints' });

    expect(mockStyle.paints).toHaveLength(1);
    expect(mockStyle.paints[0].type).toBe('GRADIENT_LINEAR');
    expect((mockStyle.paints[0] as GradientPaint).gradientStops).toHaveLength(2);
    expect((mockStyle.paints[0] as GradientPaint).gradientStops[0].color).toEqual({
      r: 0, g: 0, b: 0, a: 1,
    });
    expect((mockStyle.paints[0] as GradientPaint).gradientStops[1].color).toEqual({
      r: 1, g: 1, b: 1, a: 1,
    });
  });

  it('should resolve and bind referenced stop colors when token.value is a non-CSS server string', async () => {
    const mockStyle = {
      paints: [],
    } as unknown as PaintStyle;

    // Drop once-implementations queued (but not consumed) by earlier tests
    mockImportVariableByKeyAsync.mockReset();
    mockImportVariableByKeyAsync.mockImplementationOnce(() => ({ id: 'VariableID:123', key: '123' }));

    await setColorValuesOnTarget({ target: mockStyle, token: 'gradient-token-server-string-refs', key: 'paints' });

    expect(mockStyle.paints).toHaveLength(1);
    const { gradientStops } = mockStyle.paints[0] as GradientPaint;
    expect(gradientStops[0]).toEqual({
      color: {
        r: 1, g: 0, b: 0, a: 1,
      },
      position: 0,
      boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'VariableID:123' } },
    });
    // black has no variable, so its stop keeps the resolved color unbound
    expect(gradientStops[1]).toEqual({
      color: {
        r: 0, g: 0, b: 0, a: 1,
      },
      position: 1,
    });
  });

  it('should export a gradient token with a structured TokenGradientValue', async () => {
    const mockStyle = {
      paints: [],
    } as unknown as PaintStyle;

    await setColorValuesOnTarget({ target: mockStyle, token: 'gradient-token-structured', key: 'paints' });

    expect(mockStyle.paints).toHaveLength(1);
    expect(mockStyle.paints[0].type).toBe('GRADIENT_LINEAR');
    expect((mockStyle.paints[0] as GradientPaint).gradientStops).toHaveLength(2);
    expect((mockStyle.paints[0] as GradientPaint).gradientStops[0].color).toEqual({
      r: 1, g: 0, b: 0, a: 1,
    });
    expect((mockStyle.paints[0] as GradientPaint).gradientStops[1].color).toEqual({
      r: 0, g: 0, b: 1, a: 1,
    });
  });

  test('setColorValuesOnTarget uses givenValue when provided', async () => {
    const mockStyle = {
      paints: [],
      consumers: [],
    } as unknown as PaintStyle;
    const token = 'mock-token';
    const key = 'paints';
    const givenValue = '#00ff00'; // Mock a givenValue

    await setColorValuesOnTarget({
      target: mockStyle, token, key, givenValue,
    });

    expect(mockSetBoundVariableForPaint).not.toHaveBeenCalledWith();
    expect(mockStyle.paints).toEqual([{
      type: 'SOLID',
      opacity: 1,
      color: { r: 0, g: 1, b: 0 },
    }]);
  });

  it('does not call getVariableReference for raw hex color values', async () => {
    const getVariableRefSpy = jest.spyOn(defaultTokenValueRetriever, 'getVariableReference');
    const mockNode = {
      type: 'RECTANGLE',
      fills: [],
    } as unknown as RectangleNode;

    await setColorValuesOnTarget({ target: mockNode, token: 'red', key: 'fills' });

    expect(getVariableRefSpy).not.toHaveBeenCalled();
    getVariableRefSpy.mockRestore();
  });

  it('handles reference to a gradient token, object fill gradients, unresolved stop references, and undefined rawValue', async () => {
    defaultTokenValueRetriever.initiate({
      tokens: [
        {
          name: 'ref-gradient',
          type: TokenTypes.COLOR,
          value: 'linear-gradient(90deg, #000000 0%, #ffffff 100%)',
          rawValue: '{gradient}',
        },
        {
          name: 'gradient-fill-object',
          type: TokenTypes.GRADIENT,
          value: { fill: 'linear-gradient(90deg, #000000 0%, #ffffff 100%)' } as any,
          rawValue: 'linear-gradient(90deg, #000000 0%, #ffffff 100%)',
        },
        {
          name: 'gradient-unresolved-stop-ref',
          type: TokenTypes.GRADIENT,
          value: '{angle: 90, kind: linear}' as any,
          rawValue: {
            kind: 'linear',
            angle: 90,
            stops: [
              { color: '{missing.color}', position: 0 },
              { color: '#ffffff', position: 1 },
            ],
          } as any,
        },
        {
          name: 'no-raw-value',
          type: TokenTypes.COLOR,
          value: '#ff0000',
          rawValue: undefined as any,
        },
      ],
      createStylesWithVariableReferences: false,
    });

    const node1 = { type: 'RECTANGLE', fills: [] } as unknown as RectangleNode;
    await setColorValuesOnTarget({ target: node1, token: 'ref-gradient', key: 'fills' });
    expect((node1.fills as Paint[])[0].type).toBe('GRADIENT_LINEAR');

    const node2 = { type: 'RECTANGLE', fills: [] } as unknown as RectangleNode;
    await setColorValuesOnTarget({ target: node2, token: 'gradient-fill-object', key: 'fills' });
    expect((node2.fills as Paint[])[0].type).toBe('GRADIENT_LINEAR');

    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const node3 = { type: 'RECTANGLE', fills: [] } as unknown as RectangleNode;
    await setColorValuesOnTarget({ target: node3, token: 'gradient-unresolved-stop-ref', key: 'fills' });
    expect(node3.fills).toEqual([]);
    consoleErrorSpy.mockRestore();

    const node4 = { type: 'RECTANGLE', fills: figma.mixed } as unknown as RectangleNode;
    await setColorValuesOnTarget({ target: node4, token: 'no-raw-value', key: 'fills' });
    expect(node4.fills).toBe(figma.mixed);
  });

  it('catches errors when binding a variable paint or setting paints on target fails', async () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    // Variable binding throws inside tryApplyColorVariableId
    mockImportVariableByKeyAsync.mockReset();
    mockImportVariableByKeyAsync.mockResolvedValueOnce({
      id: 'VariableID:err',
      key: '123',
      name: 'red',
    });
    const tryApplySpy = jest.spyOn(tryApplyColorVariableIdModule, 'tryApplyColorVariableId')
      .mockRejectedValueOnce(new Error('bind paint error'));

    const mockStyle = { paints: [] } as unknown as PaintStyle;
    await setColorValuesOnTarget({ target: mockStyle, token: 'ref-red', key: 'paints' });
    expect(consoleErrorSpy).toHaveBeenCalledWith('Error setting bound variable for paint', expect.any(Error));
    // Falls back to applying solid paint
    expect(mockStyle.paints).toEqual([{
      type: 'SOLID',
      opacity: 1,
      color: { r: 1, g: 0, b: 0 },
    }]);
    tryApplySpy.mockRestore();

    // Outer catch when target throws on paints setter
    const throwingStyle = {
      get paints() {
        return [];
      },
      set paints(_val: Paint[]) {
        throw new Error('readonly target');
      },
    } as unknown as PaintStyle;

    await setColorValuesOnTarget({ target: throwingStyle, token: 'red', key: 'paints' });
    expect(consoleErrorSpy).toHaveBeenCalledWith('Error setting color', expect.any(Error));

    consoleErrorSpy.mockRestore();
  });
});
