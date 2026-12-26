import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  FormField, Label, Link, Text, Textarea,
} from '@tokens-studio/ui';
import ProviderFields from './ProviderFields';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';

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
      <ProviderFields
        values={values}
        onChange={onChange}
        fields={[
          { name: 'name', label: t('name'), help: t('nameHelpText') },
          { name: 'secret', label: t('providers.supernova.accessToken') },
          { name: 'designSystemUrl', label: t('providers.supernova.dsUrl') },
        ]}
      />
      <FormField>
        <Label htmlFor="mapping">Supernova &lt;&gt; Tokens Studio mapping</Label>
        <Textarea id="mapping" rows={8} value={values.mapping ?? ''} onChange={handleMappingChange} placeholder="" />
      </FormField>
    </>
  );
}
