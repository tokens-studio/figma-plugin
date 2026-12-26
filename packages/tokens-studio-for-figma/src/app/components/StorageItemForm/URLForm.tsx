import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  FormField, Label, Link, Text, TextInput,
} from '@tokens-studio/ui';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';
import SecretInput from './SecretInput';

type Props = FieldProps<StorageProviderType.URL>;

export default function URLForm({ values, onChange }: Props) {
  const { t } = useTranslation(['storage']);

  return (
    <>
      <Text muted>{t('providers.url.description')}</Text>
      <Text muted css={{ marginTop: '$2' }}>
        <Link href="https://docs.tokens.studio/token-storage/remote/sync-server-url?ref=addprovider" target="_blank" rel="noreferrer">
          {t('providers.url.readMore')}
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
        <Text muted>{t('nameHelpText')}</Text>
      </FormField>
      <FormField>
        <Label htmlFor="id">{t('providers.url.url')}</Label>
        <TextInput name="id" id="id" value={values.id || ''} onChange={onChange} type="text" required />
      </FormField>
      <FormField>
        <Label htmlFor="secret">{t('providers.url.headers')}</Label>
        <SecretInput
          name="secret"
          id="secret"
          value={values.secret || ''}
          onChange={onChange}
          initiallyMasked={false}
        />
      </FormField>
    </>
  );
}
