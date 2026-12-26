import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  FormField, Label, Link, Text, TextInput,
} from '@tokens-studio/ui';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';
import SecretInput from './SecretInput';

type Props = FieldProps<StorageProviderType.JSONBIN> & { isNew: boolean };

export default function JSONBinForm({ values, onChange, isNew }: Props) {
  const { t } = useTranslation(['storage']);

  return (
    <>
      <Text muted>{t('providers.jsonbin.description')}</Text>
      <Text muted css={{ marginTop: '$2' }}>
        <Link href="https://docs.tokens.studio/token-storage/remote/sync-cloud-jsonbin?ref=addprovider" target="_blank" rel="noreferrer">
          {t('providers.jsonbin.readMore')}
        </Link>
      </Text>
      <FormField>
        <Label htmlFor="name">{t('name')}</Label>
        <TextInput
          autoFocus
          name="name"
          id="name"
          value={values.name || ''}
          onChange={onChange}
          type="text"
          required
        />
      </FormField>
      <FormField>
        <Label htmlFor="secret">{t('providers.jsonbin.apiKey')}</Label>
        <SecretInput
          name="secret"
          id="secret"
          value={values.secret || ''}
          onChange={onChange}
          required
        />
      </FormField>
      <FormField>
        <Label htmlFor="id">{`ID${isNew ? ' (optional)' : ''}`}</Label>
        <TextInput name="id" id="id" value={values.id || ''} onChange={onChange} type="text" required={!isNew} />
        <Text muted>{t('providers.jsonbin.idHelp')}</Text>
      </FormField>
    </>
  );
}
