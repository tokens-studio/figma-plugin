import { strict as assert } from 'assert';
import { GenericVersionedStorageFlow, StorageProviderType } from '@/types/StorageType';
import { parseStorageForm } from './parseStorageForm';

const repository = {
  id: 'team/repo',
  name: 'Tokens',
  secret: 'password',
  branch: 'main',
  filePath: 'tokens.json',
  internalId: 'existing',
};

describe('parseStorageForm', () => {
  it('preserves Git credentials and strips form state', () => {
    for (const provider of [StorageProviderType.GITHUB, StorageProviderType.GITLAB] as const) {
      const values = { ...repository, provider } as const;
      assert.deepEqual(parseStorageForm({ ...values, new: true }), values);
    }
  });

  it('requires an organization URL for Azure', () => {
    const values = { ...repository, provider: StorageProviderType.ADO } as const;
    assert.deepEqual(parseStorageForm(values), undefined);
    const complete = { ...values, baseUrl: 'https://dev.azure.com/team' };
    assert.deepEqual(parseStorageForm(complete), complete);
  });

  it('accepts existing Bitbucket passwords but requires a token for migration or creation', () => {
    const values = { ...repository, provider: StorageProviderType.BITBUCKET, username: 'name' } as const;
    assert.deepEqual(parseStorageForm(values), values);
    assert.deepEqual(parseStorageForm({ ...values, new: true }), undefined);
    assert.deepEqual(parseStorageForm({ ...values, migrating: true, apiToken: ' ' }), undefined);
    const { secret, ...withoutPassword } = values;
    assert.deepEqual(parseStorageForm({ ...values, migrating: true, apiToken: 'token' }), { ...withoutPassword, apiToken: 'token' });
  });

  it('defaults the generic flow and headers without requiring a render-time state update', () => {
    const values = { provider: StorageProviderType.GENERIC_VERSIONED_STORAGE, name: 'Server', id: 'server' } as const;
    const result = parseStorageForm(values);
    assert(result?.provider === StorageProviderType.GENERIC_VERSIONED_STORAGE);
    const { internalId, ...fields } = result;
    assert.equal(internalId.length, 24);
    assert.deepEqual(fields, {
      ...values,
      flow: GenericVersionedStorageFlow.READ_WRITE,
      additionalHeaders: [],
    });
  });
});
