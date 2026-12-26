import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  FormField, Label, Link, Text, TextInput,
} from '@tokens-studio/ui';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';
import RepositoryFields from './RepositoryFields';
import SecretInput from './SecretInput';

type Props = FieldProps<StorageProviderType.ADO>;

export default function ADOForm({ values, onChange }: Props) {
  const { t } = useTranslation(['storage']);

  return (
    <>
      <Text muted>
        {t('providers.ado.description')}
        {' '}
        <Link href="https://docs.tokens.studio/token-storage/remote/sync-git-azure-devops?ref=addprovider" target="_blank" rel="noreferrer">
          {t('providers.ado.readMore')}
        </Link>
      </Text>
      <FormField>
        <Label htmlFor="baseUrl">{t('providers.ado.orgUrl')}</Label>
        <TextInput
          autoFocus
          value={values.baseUrl || ''}
          placeholder="https://dev.azure.com/my_organization_name"
          onChange={onChange}
          type="text"
          name="baseUrl"
          id="baseUrl"
          required
        />
      </FormField>
      <FormField>
        <Label htmlFor="name">{t('providers.ado.projectName')}</Label>
        <TextInput value={values.name || ''} onChange={onChange} type="text" name="name" id="name" required />
      </FormField>
      <FormField>
        <Label htmlFor="secret">{t('providers.ado.pat')}</Label>
        <SecretInput
          value={values.secret || ''}
          onChange={onChange}
          name="secret"
          id="secret"
          required
        />
      </FormField>
      <RepositoryFields values={values} onChange={onChange} />
    </>
  );
}
