import z from 'zod';
import { singleTokenSchema } from './singleTokenSchema';
import { DeepTokensMap } from '@/types';

// @README need to "as" this type because of the string validation not mathcing to the TokenTypes enum
// but I do not want to set a strict validation because there might be instances where the incoming data
// has invalid types
export const tokensMapSchema: z.ZodType<DeepTokensMap<false>> = z.lazy(() => (
  z.object({
    $description: z.string().optional(),
    $extensions: z.record(z.unknown()).optional(),
    $deprecated: z.union([z.boolean(), z.string(), z.record(z.unknown())]).optional(),
    $extends: z.string().optional(),
    $type: z.string().optional(),
  }).catchall(singleTokenSchema.or(tokensMapSchema).or(z.object({
    $value: z.unknown().refine((value) => value !== undefined),
  }).passthrough())) as unknown as z.ZodType<DeepTokensMap<false>>
));
