import { isPaintEqual } from '@/utils/isPaintEqual';
import { convertToFigmaColor } from './figmaTransforms/colors';
import { convertStringToFigmaGradient } from './figmaTransforms/gradients';
import { defaultTokenValueRetriever } from './TokenValueRetriever';
import { ColorPaintType, tryApplyColorVariableId } from '@/utils/tryApplyColorVariableId';
import { unbindVariableFromTarget } from './unbindVariableFromTarget';
import { getReferenceTokensFromGradient } from '@/utils/color';
import { gradientTokenToCss, isGradientTokenValue } from '@/utils/color/gradientTokenToCss';
import { SingleToken } from '@/types/tokens';
import { TokenGradientValue } from '@/types/values';

function hasModifier(token: SingleToken) {
  return token.$extensions?.['studio.tokens']?.modify;
}

const applyPaintIfNotEqual = (key, existingPaint, newPaint, target) => {
  if (!existingPaint || !isPaintEqual(newPaint, existingPaint)) {
    if (key === 'paints' && 'paints' in target) target.paints = [newPaint];
    if (key === 'fills' && 'fills' in target) target.fills = [newPaint];
    if (key === 'strokes' && 'strokes' in target) target.strokes = [newPaint];
  }
};

// Helper function to check if a value is any type of gradient
const isGradient = (value: string): boolean => value?.startsWith?.('linear-gradient')
  || value?.startsWith?.('radial-gradient')
  || value?.startsWith?.('conic-gradient');

// Raw gradient stops may reference color tokens ("{color.red}"), which can't be
// parsed as colors. Swap each reference for the referenced token's resolved value.
const resolveGradientStopReferences = (value: TokenGradientValue): TokenGradientValue => ({
  ...value,
  stops: value.stops.map((stop) => {
    if (typeof stop.color !== 'string' || !stop.color.startsWith('{') || !stop.color.endsWith('}')) return stop;
    const resolvedColor = defaultTokenValueRetriever.get(stop.color.slice(1, -1))?.value;
    return typeof resolvedColor === 'string' ? { ...stop, color: resolvedColor } : stop;
  }),
});

const getGradientPaint = async (fallbackValue, token) => {
  // If the server-resolved value is a string but not a CSS gradient (e.g. the
  // server returned a non-standard object notation), fall back to rawValue which
  // is always the original structured TokenGradientValue from the token store.
  let effectiveValue = fallbackValue;
  if (typeof effectiveValue === 'string' && !isGradient(effectiveValue)) {
    effectiveValue = defaultTokenValueRetriever.get(token)?.rawValue ?? effectiveValue;
    if (isGradientTokenValue(effectiveValue)) {
      effectiveValue = resolveGradientStopReferences(effectiveValue);
    }
  }

  let gradientString = typeof effectiveValue === 'object' && effectiveValue != null && effectiveValue.fill
    ? effectiveValue.fill
    : effectiveValue;
  // Gradient-type tokens hold a structured value, flatten it to a CSS string
  if (isGradientTokenValue(gradientString)) {
    gradientString = gradientTokenToCss(gradientString);
  }
  const gradientResult = convertStringToFigmaGradient(gradientString);
  const { gradientStops, gradientTransform, type } = gradientResult;

  let rawValue = defaultTokenValueRetriever.get(token)?.rawValue;
  // Keep raw stop colors (incl. references) as a string so reference
  // extraction below works for gradient-type tokens too
  if (isGradientTokenValue(rawValue)) {
    rawValue = gradientTokenToCss(rawValue);
  }
  let gradientStopsWithReferences = gradientStops;

  const { createStylesWithVariableReferences } = defaultTokenValueRetriever;
  if (createStylesWithVariableReferences) {
    const referenceTokens = getReferenceTokensFromGradient(rawValue);

    if (gradientStops && referenceTokens.length > 0) {
      gradientStopsWithReferences = await Promise.all(gradientStops.map(async (stop, index) => {
        const referenceVariableExists = await defaultTokenValueRetriever.getVariableReference(referenceTokens[index]);
        if (referenceVariableExists) {
          return {
            ...stop,
            boundVariables: {
              color: {
                type: 'VARIABLE_ALIAS',
                id: referenceVariableExists.id,
              },
            },
          };
        }
        return stop;
      }));
    }
  }
  const newPaint: GradientPaint = {
    type,
    gradientTransform,
    gradientStops: gradientStopsWithReferences,
  };
  return newPaint;
};

export default async function setColorValuesOnTarget({
  target, token, key, givenValue,
}: {
  target: BaseNode | PaintStyle,
  token: string,
  key: 'paints' | 'fills' | 'strokes',
  givenValue?: string
}) {
  // If we're creating styles we need to check the user's setting. If we're applying on a layer, always try to apply variables.
  const shouldCreateStylesWithVariables = defaultTokenValueRetriever.createStylesWithVariableReferences || !('consumers' in target);
  try {
    const resolvedToken = defaultTokenValueRetriever.get(token);
    if (typeof resolvedToken === 'undefined' && !givenValue) return;
    const { description } = resolvedToken || {};
    const resolvedValue = givenValue || defaultTokenValueRetriever.get(token)?.rawValue;

    if (typeof resolvedValue === 'undefined') return;
    let existingPaint: Paint | null = null;
    if (key === 'paints' && 'paints' in target) {
      existingPaint = target.paints[0] ?? null;
    } else if (key === 'fills' && 'fills' in target && target.fills !== figma.mixed) {
      existingPaint = target.fills[0] ?? null;
    } else if (key === 'strokes' && 'strokes' in target) {
      existingPaint = target.strokes[0] ?? null;
    }

    if (isGradient(resolvedValue) || isGradientTokenValue(resolvedValue)) {
      const fallbackValue = defaultTokenValueRetriever.get(token)?.value;
      const newPaint = await getGradientPaint(fallbackValue, token);
      applyPaintIfNotEqual(key, existingPaint, newPaint, target);
    } else {
      // If the raw value is a pure reference to another token, we first should try to apply that reference as a variable if it exists.
      let successfullyAppliedVariable = false;

      const containsReferenceVariable = resolvedValue.toString().startsWith('{') && resolvedValue.toString().endsWith('}');
      if (containsReferenceVariable && shouldCreateStylesWithVariables && !hasModifier(resolvedToken)) {
        const referenceName = resolvedValue.slice(1, -1);
        const referenceVariableExists = await defaultTokenValueRetriever.getVariableReference(referenceName);

        if (referenceVariableExists) {
          try {
            successfullyAppliedVariable = await tryApplyColorVariableId(target, referenceName, ColorPaintType.PAINTS);
          } catch (e) {
            console.error('Error setting bound variable for paint', e);
          }
        }
      }

      // If value contains references but we werent able to apply, likely that reference doesnt exist. It could be that this is a composite token like border
      // Where we pass in the color value from a composite but technically that token doesnt exist in the current set of tokens (but a reference to a variable exists!)
      // So we should see if there is a token that exists for the value we're trying to apply, if not, use the givenValue that we pass on in that case
      const fallbackValue = defaultTokenValueRetriever.get(token)?.value; // Value on a token if we're given a token
      const valueToApply = fallbackValue ?? givenValue;

      if (!successfullyAppliedVariable) {
        let newPaint: SolidPaint | GradientPaint;
        if (isGradient(valueToApply) || isGradientTokenValue(valueToApply)) {
          newPaint = await getGradientPaint(fallbackValue, token);
        } else {
          const { color, opacity } = convertToFigmaColor(typeof valueToApply === 'string' ? valueToApply : valueToApply?.color || givenValue || '');
          newPaint = { color, opacity, type: 'SOLID' };
        }

        await unbindVariableFromTarget(target, key, newPaint);
        applyPaintIfNotEqual(key, existingPaint, newPaint, target);
      }
    }
    if (description && 'description' in target) {
      target.description = description;
    }
    Promise.resolve();
  } catch (e) {
    console.error('Error setting color', e);
  }
}
