import { isVariableWithAliasReference } from '@/utils/isAliasReference';
import { defaultFigmaEasing, timingToSeconds, toFigmaEasing } from './figmaTransforms/motion';

export function setTimingValueOnVariable(variable: Variable, mode: string, value: unknown, forceUpdate = false) {
  try {
    const seconds = timingToSeconds(value);
    if (seconds === null) {
      throw new Error(`Skipping due to invalid TIMING value: ${JSON.stringify(value)}`);
    }
    const existing = variable.valuesByMode[mode];
    if (existing !== undefined && !(typeof existing === 'number' || isVariableWithAliasReference(existing))) return;
    if (!forceUpdate && typeof existing === 'number' && Math.abs(existing - seconds) < 1e-6) return;
    variable.setValueForMode(mode, seconds);
  } catch (e) {
    console.error('Error setting TIMING variable', variable.name, e);
  }
}

export function setEasingValueOnVariable(variable: Variable, mode: string, value: unknown, forceUpdate = false) {
  try {
    const parsed = toFigmaEasing(value);
    if (!parsed) {
      // Surface the actual bad value instead of silently writing linear —
      // otherwise the variable ends up as `cubic-bezier(0,0,1,1)` with no
      // clue in the console. Only fall back to the linear default when the
      // variable has never been written for this mode (Figma requires a
      // value in every mode).
      console.error(
        `Could not parse cubicBezier value for variable ${variable.name} (mode ${mode}):`,
        value,
        `typeof=${typeof value}`,
      );
      const existing = variable.valuesByMode[mode];
      if (existing === undefined) {
        variable.setValueForMode(mode, defaultFigmaEasing());
      }
      return;
    }
    const easing = parsed;
    const existing = variable.valuesByMode[mode];
    if (existing !== undefined && !(typeof existing === 'object' || isVariableWithAliasReference(existing))) return;
    if (!forceUpdate && existing && typeof existing === 'object' && JSON.stringify(existing) === JSON.stringify(easing)) return;
    variable.setValueForMode(mode, easing);
  } catch (e) {
    console.error('Error setting EASING variable', variable.name, e);
  }
}

// Figma cannot change a variable's type in place. Validate the replacement
// (including values in untouched modes) before retiring the legacy variable.
export function migrateMotionVariable(
  original: Variable,
  collection: VariableCollection,
  type: 'TIMING' | 'EASING',
  mode: string,
  value: unknown,
  name: string,
) {
  const replacement = figma.variables.createVariable(name, collection, type);
  try {
    const values: Record<string, unknown> = { ...original.valuesByMode, [mode]: value };
    for (const [id, input] of Object.entries(values)) {
      // An alias in another mode may point to a legacy variable of the wrong type.
      if (input && typeof input === 'object' && 'id' in input) throw new Error('Cannot migrate an inherited motion alias');
      const converted = type === 'TIMING' ? timingToSeconds(input) : toFigmaEasing(input);
      if (converted === null) throw new Error(`Invalid ${type} value in mode ${id}`);
      replacement.setValueForMode(id, converted);
    }
    if (original.description) replacement.description = original.description;
    if (original.scopes?.length) replacement.scopes = original.scopes;
    replacement.hiddenFromPublishing = original.hiddenFromPublishing;
    (['WEB', 'ANDROID', 'iOS'] as const).forEach((platform) => {
      const syntax = original.codeSyntax?.[platform];
      if (syntax) replacement.setVariableCodeSyntax(platform, syntax);
    });
    original.remove();
    return replacement;
  } catch (error) {
    replacement.remove();
    throw error;
  }
}
