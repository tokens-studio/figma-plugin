import zod from 'zod';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { GenericVersionedStorageFlow, StorageTypeFormValues } from '@/types/StorageType';
import { generateId } from '@/utils/generateId';

const base = zod.object({
  name: zod.string(),
  id: zod.string(),
  internalId: zod.string().optional(),
});

const repository = base.extend({
  branch: zod.string(),
  filePath: zod.string(),
  baseUrl: zod.string().optional(),
  secret: zod.string(),
});

const schema = zod.discriminatedUnion('provider', [
  repository.extend({ provider: zod.literal(StorageProviderType.GITHUB) }),
  repository.extend({ provider: zod.literal(StorageProviderType.GITLAB) }),
  repository.extend({
    provider: zod.literal(StorageProviderType.ADO),
    name: zod.string().optional(),
    baseUrl: zod.string(),
  }),
  repository.extend({
    provider: zod.literal(StorageProviderType.BITBUCKET),
    username: zod.string(),
    secret: zod.string().optional(),
    apiToken: zod.string().optional(),
  }),
  base.extend({
    provider: zod.literal(StorageProviderType.URL),
    name: zod.string().optional(),
    secret: zod.string().optional(),
  }),
  base.extend({
    provider: zod.literal(StorageProviderType.JSONBIN),
    name: zod.string().optional(),
    id: zod.string().optional(),
    secret: zod.string(),
  }),
  base.omit({ id: true }).extend({
    provider: zod.literal(StorageProviderType.SUPERNOVA),
    designSystemUrl: zod.string(),
    secret: zod.string(),
    mapping: zod.string(),
  }),
  base.extend({
    provider: zod.literal(StorageProviderType.GENERIC_VERSIONED_STORAGE),
    flow: zod.string().default(GenericVersionedStorageFlow.READ_WRITE),
    additionalHeaders: zod.array(zod.object({
      name: zod.string(),
      value: zod.string().default('storage.providers.generic.'),
    })).default([]),
  }),
]);

export function parseStorageForm(values: StorageTypeFormValues<true>): StorageTypeFormValues | undefined {
  const result = schema.safeParse(values);
  if (!result.success) return undefined;

  const { data } = result;
  if (data.provider === StorageProviderType.BITBUCKET && values.provider === StorageProviderType.BITBUCKET) {
    const canUsePassword = !values.new && !values.migrating && data.secret?.trim();
    if (!data.apiToken?.trim() && !canUsePassword) return undefined;
    if (values.migrating) delete data.secret;
  }

  // Some providers omit credentials or IDs that are populated later by the storage layer.
  return { ...data, internalId: data.internalId || generateId(24) } as StorageTypeFormValues;
}
