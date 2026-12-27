import z from 'zod';
import { themeObjectSchema } from './themeObjectSchema';
import { tokensMapSchema } from './tokensMapSchema';
import type { DeepTokensMap, ThemeObjectsList } from '@/types';

// @README this schema applies to Git type providers

type ReservedFields = {
  $themes?: ThemeObjectsList
  $metadata?: {
    tokenSetOrder?: string[]
  }
};

type ComplexSingleFileFormat = ReservedFields & {
  [K in Exclude<string, '$metadata' | '$themes'>]: DeepTokensMap<false>
};

export const complexSingleFileSchema: z.ZodType<ComplexSingleFileFormat> = z.lazy(() => (
  z.object({
    $themes: z.array(themeObjectSchema).optional(),
    $metadata: z.object({ tokenSetOrder: z.array(z.string()).optional() }).passthrough().optional(),
  }).catchall(tokensMapSchema) as unknown as z.ZodType<ComplexSingleFileFormat>
));
