import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button, FormField, Label, Link, Stack, Text, TextInput,
} from '@tokens-studio/ui';
import { ExclamationTriangleIcon } from '@radix-ui/react-icons';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';
import RepositoryFields from './RepositoryFields';
import SecretInput from './SecretInput';

type Props = FieldProps<StorageProviderType.BITBUCKET>;

export default function BitbucketForm({ values, onChange }: Props) {
  const { t } = useTranslation(['storage']);
  const handleMigrationMode = React.useCallback(() => {
    onChange({ target: { name: 'migrating', value: true } });
  }, [onChange]);

  // Determine if this is an existing sync using app password
  // If migrating is true, treat as API token mode even for existing credentials
  const isEditingAppPasswordSync = !values.new && values.secret && !values.apiToken && !values.migrating;
  const isNewSync = values.new || values.migrating;
  const isMigrating = values.migrating;

  return (
    <>
      <Text muted>{t('bitBucketExplained')}</Text>
      <Text muted css={{ marginTop: '$2' }}>
        <Link
          href="https://docs.tokens.studio/token-storage/remote/sync-git-bitbucket?ref=addprovider"
          target="_blank"
          rel="noreferrer"
        >
          {t('readMoreBitBucket')}
        </Link>
      </Text>
      {isMigrating && (
        <Text muted css={{ marginTop: '$2' }}>
          <Link
            href="https://docs.tokens.studio/token-storage/remote/sync-git-bitbucket/migration-from-app-passwords-to-api-tokens"
            target="_blank"
            rel="noreferrer"
          >
            {t('providers.bitbucketMigration.migrationGuide')}
          </Link>
        </Text>
      )}
      <FormField>
        <Label htmlFor="name">{t('name')}</Label>
        <TextInput value={values.name || ''} onChange={onChange} type="text" name="name" id="name" required />
        <Text muted size="xsmall">{t('nameHelpText')}</Text>
      </FormField>
      <FormField>
        <Label htmlFor="username">
          {isEditingAppPasswordSync
            ? t('providers.bitbucket.usernameAppPassword')
            : t('providers.bitbucket.username')}
        </Label>
        <TextInput
          value={values.username || ''}
          onChange={onChange}
          type="text"
          name="username"
          id="username"
          required
        />
      </FormField>

      {/* Show app password field for existing syncs that use app passwords */}
      {isEditingAppPasswordSync && (
        <>
          <FormField>
            <Label htmlFor="secret">{t('providers.bitbucket.appPassword')}</Label>
            <SecretInput
              value={values.secret || ''}
              onChange={onChange}
              name="secret"
              id="secret"
              required
            />
            <Text muted size="xsmall">
              {t('providers.bitbucketMigration.appPasswordDeprecated')}
            </Text>
          </FormField>

          {/* Migration warning below app password field */}
          <Stack direction="row" justify="between" align="center" css={{ marginTop: '$2' }}>
            <Stack direction="row" gap={2} align="center">
              <ExclamationTriangleIcon
                style={{
                  color: 'var(--colors-dangerFg)',
                  width: '14px',
                  height: '14px',
                }}
              />
              <Text size="small" css={{ color: '$dangerFg' }}>
                {t('providers.bitbucketMigration.appPasswordDeprecated')}
              </Text>
            </Stack>
            <Button
              variant="secondary"
              size="small"
              onClick={handleMigrationMode}
            >
              {t('providers.bitbucketMigration.switchToMigrationMode')}
            </Button>
          </Stack>
        </>
      )}

      {/* Show API token field for new syncs or existing syncs that already use API tokens */}
      {(isNewSync || !isEditingAppPasswordSync) && (
        <FormField>
          <Label htmlFor="apiToken">{t('providers.bitbucket.apiToken')}</Label>
          <SecretInput
            value={values.apiToken || ''}
            onChange={onChange}
            name="apiToken"
            id="apiToken"
            required={isNewSync}
          />
          {isNewSync && !isMigrating && (
            <Text muted size="xsmall">
              {t('providers.bitbucketMigration.apiTokenRequired')}
            </Text>
          )}
          {isMigrating && (
            <Text muted size="xsmall">
              {t('providers.bitbucketMigration.migrationInProgress')}
            </Text>
          )}
        </FormField>
      )}
      <RepositoryFields values={values} onChange={onChange} />
    </>
  );
}
