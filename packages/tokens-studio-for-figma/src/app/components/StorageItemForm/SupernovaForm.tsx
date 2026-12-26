import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  FormField, Label, Link, Text, Textarea, TextInput,
} from '@tokens-studio/ui';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';
import SecretInput from './SecretInput';

type Props = FieldProps<StorageProviderType.SUPERNOVA>;

export default function SupernovaForm({ values, onChange }: Props) {
  const { t } = useTranslation(['storage']);

  const handleMappingChange = React.useCallback(
    (value: string) => onChange({ target: { name: 'mapping', value } }),
    [onChange],
  );

  return (
    <>
      <Text muted>{t('providers.supernova.description')}</Text>
      <Text muted css={{ marginTop: '$2' }}>
        <Link href="https://docs.tokens.studio/token-storage/remote/sync-cloud-supernova?ref=addprovider" target="_blank" rel="noreferrer">
          {t('providers.supernova.readMore')}
        </Link>
      </Text>
      <FormField>
        <Label htmlFor="name">{t('name')}</Label>
        <TextInput name="name" id="name" value={values.name || ''} onChange={onChange} type="text" required />
        <Text muted>{t('nameHelpText')}</Text>
      </FormField>
      <FormField>
        <Label htmlFor="secret">{t('providers.supernova.accessToken')}</Label>
        <SecretInput
          name="secret"
          id="secret"
          value={values.secret || ''}
          onChange={onChange}
          required
        />
      </FormField>
      <FormField>
        <Label htmlFor="designSystemUrl">{t('providers.supernova.dsUrl')}</Label>
        <TextInput
          name="designSystemUrl"
          id="designSystemUrl"
          value={values.designSystemUrl || ''}
          onChange={onChange}
          type="text"
          required
        />
      </FormField>
      <FormField>
        <Label htmlFor="mapping">Supernova &lt;&gt; Tokens Studio mapping</Label>
        <Textarea id="mapping" rows={8} value={values.mapping ?? ''} onChange={handleMappingChange} placeholder="" />
      </FormField>
    </>
  );
}
