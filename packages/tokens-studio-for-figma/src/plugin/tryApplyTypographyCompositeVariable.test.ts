import { tryApplyTypographyCompositeVariable } from './tryApplyTypographyCompositeVariable';
import { defaultTokenValueRetriever } from './TokenValueRetriever';
import { SingleTypographyToken } from '@/types/tokens';
import { ResolvedTypographyObject } from './ResolvedTypographyObject';
import { ApplyVariablesStylesOrRawValues } from '@/constants/ApplyVariablesStyleOrder';
import { resetListAvailableFontsCache } from './listAvailableFonts';

describe('tryApplyTypographyCompositeVariable', () => {
  let target: TextNode | TextStyle;
  let value: SingleTypographyToken['value'];
  let resolvedValue: ResolvedTypographyObject;
  let baseFontSize: string;

  beforeEach(() => {
    resetListAvailableFontsCache();
    target = {} as TextNode | TextStyle;
    value = {};
    resolvedValue = {};
    baseFontSize = '16px';
  });

  it('should set font family and weight without variables', async () => {
    target = {
      fontName: {
        family: 'Arial',
        style: 'Regular',
      },
    } as TextNode | TextStyle;
    value = {
      fontFamily: 'Inter',
      fontWeight: 'Bold',
    };
    resolvedValue = {};

    await tryApplyTypographyCompositeVariable({
      target, value, resolvedValue, baseFontSize,
    });

    expect(target.fontName).toEqual({ family: 'Inter', style: 'Bold' });
  });

  it('should apply variables if available', async () => {
    target = {
      fontName: {
        family: 'Arial',
        style: 'Regular',
      },
      setBoundVariable: jest.fn(),
    } as TextNode | TextStyle;
    value = {
      fontFamily: 'Roboto-raw',
      fontWeight: 'Bold-raw',
    };
    resolvedValue = {
      fontFamily: '{fontFamily.default}',
      fontWeight: '{fontWeight.default}',
    };
    const familyVariable = { valuesByMode: { default: ['Roboto'] } };
    const weightVariable = { valuesByMode: { default: ['Bold'] } };
    defaultTokenValueRetriever.getVariableReference = jest.fn().mockResolvedValue(familyVariable);
    defaultTokenValueRetriever.getVariableReference = jest.fn()
      .mockResolvedValueOnce(familyVariable)
      .mockResolvedValueOnce(weightVariable);

    await tryApplyTypographyCompositeVariable({
      target, value, resolvedValue, baseFontSize,
    });

    expect(target.setBoundVariable).toHaveBeenCalledTimes(2);
    expect(target.setBoundVariable).toHaveBeenNthCalledWith(1, 'fontFamily', familyVariable);
    expect(target.setBoundVariable).toHaveBeenNthCalledWith(2, 'fontStyle', weightVariable);
  });

  it('should apply values directly if no variables are available', async () => {
    target = {
      fontName: {
        family: 'Arial',
        style: 'Regular',
      },
    } as TextNode | TextStyle;
    value = {
      fontFamily: 'Inter',
      fontWeight: 'Ultrabold',
      fontSize: '24px',
      lineHeight: '1.5',
    };
    resolvedValue = {
      fontFamily: '{fontFamilyVariable}',
      fontWeight: '{fontWeightVariable}',
      fontSize: '{fontSizeVariable}',
      lineHeight: '1.5',
    };

    defaultTokenValueRetriever.getVariableReference = jest.fn().mockResolvedValue(undefined);

    await tryApplyTypographyCompositeVariable({
      target, value, resolvedValue, baseFontSize,
    });

    expect(target.fontName).toEqual({ family: 'Inter', style: 'Ultrabold' });
    expect(target.fontSize).toEqual(24);
    expect(target.lineHeight).toEqual({ unit: 'PIXELS', value: 1.5 });
  });

  it('should apply variables if available', async () => {
    target = {
      fontName: {
        family: 'Arial',
        style: 'Regular',
      },
      setBoundVariable: jest.fn(),
    } as TextNode | TextStyle;
    resolvedValue = {
      fontFamily: '{fontFamily.default}',
      fontWeight: '{fontWeight.default}',
    };
    value = {
      fontFamily: 'Roboto-raw',
      fontWeight: 'Bold-raw',
    };
    defaultTokenValueRetriever.applyVariablesStylesOrRawValue = ApplyVariablesStylesOrRawValues.RAW_VALUES;
    defaultTokenValueRetriever.getVariableReference = jest.fn().mockResolvedValue('Roboto');
    defaultTokenValueRetriever.getVariableReference = jest.fn()
      .mockResolvedValueOnce('Roboto')
      .mockResolvedValueOnce('Bold');

    await tryApplyTypographyCompositeVariable({
      target, value, resolvedValue, baseFontSize,
    });

    expect(target.fontName).toEqual({ family: 'Roboto-raw', style: 'Bold-raw' });
  });

  it('should apply values directly if no variable application is turned off', async () => {
    target = {
      fontName: {
        family: 'Arial',
        style: 'Regular',
      },
    } as TextNode | TextStyle;
    value = {
      fontFamily: 'Inter',
      fontWeight: 'Ultrabold',
      fontSize: '24px',
      lineHeight: '1.5',
    };
    resolvedValue = {
      fontFamily: '{fontFamilyVariable}',
      fontWeight: '{fontWeightVariable}',
      fontSize: '{fontSizeVariable}',
      lineHeight: '1.5',
    };

    await tryApplyTypographyCompositeVariable({
      target, value, resolvedValue, baseFontSize,
    });

    expect(target.fontName).toEqual({ family: 'Inter', style: 'Ultrabold' });
    expect(target.fontSize).toEqual(24);
    expect(target.lineHeight).toEqual({ unit: 'PIXELS', value: 1.5 });
  });

  it('should handle errors gracefully', async () => {
    target = {
      fontName: {
        family: 'Arial',
        style: 'Regular',
      },
    } as TextNode | TextStyle;
    value = {
      fontFamily: '{fontFamilyVariable}',
    };
    resolvedValue = {
      fontFamily: '{fontFamilyVariable}',
    };
    defaultTokenValueRetriever.getVariableReference = jest.fn().mockRejectedValue(new Error('Failed to get variable reference'));

    await tryApplyTypographyCompositeVariable({
      target, value, resolvedValue, baseFontSize,
    });
  });

  it('should apply transformed value when no variable is available', async () => {
    target = {
      fontName: {
        family: 'Arial',
        style: 'Regular',
      },
    } as TextNode | TextStyle;
    value = {
      letterSpacing: '0.5em',
    };
    resolvedValue = {
      letterSpacing: '0.5em',
    };
    defaultTokenValueRetriever.getVariableReference = jest.fn().mockResolvedValue(undefined);

    await tryApplyTypographyCompositeVariable({
      target, value, resolvedValue, baseFontSize,
    });

    expect(target.letterSpacing).toEqual({ unit: 'PIXELS', value: 8 });
  });

  it('deduplicates font loading to once per unique font across typography properties and nodes', async () => {
    const loadFontSpy = jest.spyOn(figma, 'loadFontAsync').mockResolvedValue(undefined);

    const makeTextNode = () => ({
      fontName: { family: 'Arial', style: 'Regular' },
    }) as unknown as TextNode;

    const fullTypographyValue: SingleTypographyToken['value'] = {
      fontFamily: 'Inter',
      fontWeight: 'Bold',
      fontSize: '24px',
      lineHeight: '32px',
      letterSpacing: '0.5px',
      paragraphSpacing: '8px',
      paragraphIndent: '4px',
      textCase: 'uppercase',
      textDecoration: 'underline',
    };

    const node1 = makeTextNode();
    const node2 = makeTextNode();

    await tryApplyTypographyCompositeVariable({
      target: node1,
      value: fullTypographyValue,
      resolvedValue: {},
      baseFontSize,
    });
    await tryApplyTypographyCompositeVariable({
      target: node2,
      value: fullTypographyValue,
      resolvedValue: {},
      baseFontSize,
    });

    expect(node1.fontName).toEqual({ family: 'Inter', style: 'Bold' });
    expect(node2.fontName).toEqual({ family: 'Inter', style: 'Bold' });
    expect(node1.fontSize).toBe(24);
    expect(node2.fontSize).toBe(24);
    // Inter/Bold loaded exactly once across BOTH nodes and all 9 typography properties!
    expect(loadFontSpy).toHaveBeenCalledTimes(1);
    expect(loadFontSpy).toHaveBeenCalledWith({ family: 'Inter', style: 'Bold' });
  });
});
