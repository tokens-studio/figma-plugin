import z from 'zod';
import { ColorModifierTypes } from '@/constants/ColorModifierTypes';
import { TokenTypes } from '@/constants/TokenTypes';

const dimension = z.string().regex(/(?:px|rem)$/);
const gradient = z.union([
  z.string().min(1),
  z.object({ stops: z.array(z.object({ color: z.union([z.string().trim().min(1), z.object({})]) })).min(2) }),
]);
const composition = z.record(z.unknown()).refine((value) => Object.keys(value).length > 0 && !Object.prototype.hasOwnProperty.call(value, ''));
const color = z.object({
  type: z.string().optional(), color: z.unknown().optional(),
}).refine((value) => value.type !== ColorModifierTypes.MIX || Boolean(value.color));

type EditorInput = {
  type: TokenTypes;
  name?: string;
  value?: unknown;
  $extensions?: { 'studio.tokens'?: { modify?: unknown } };
};

// The editor uses validation for feedback only. Always submit the original value
// so validation cannot strip unknown fields, aliases or DTCG extensions.
export function validateEditor(token: EditorInput, error: unknown, resolvesAlias: () => boolean) {
  const { type, name, value } = token;
  const valid = Boolean(name && value && !error);
  switch (type) {
    case TokenTypes.DIMENSION:
      // Unitless input opens the existing confirmation dialog on submit.
      return { valid: true, needsUnit: !dimension.safeParse(value).success && !resolvesAlias() };
    case TokenTypes.COLOR:
      return { valid: color.safeParse(token.$extensions?.['studio.tokens']?.modify ?? {}).success };
    case TokenTypes.GRADIENT:
      return { valid: valid && gradient.safeParse(value).success };
    case TokenTypes.COMPOSITION:
      return { valid: valid && (typeof value === 'string' || composition.safeParse(value).success) };
    default:
      return { valid };
  }
}
