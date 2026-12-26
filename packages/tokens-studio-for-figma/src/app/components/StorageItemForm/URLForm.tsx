import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Text } from '@tokens-studio/ui';
import ProviderFields from './ProviderFields';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';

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
      <ProviderFields
        values={values}
        onChange={onChange}
        fields={[
          {
            name: 'name', label: t('name'), autoFocus: true, help: t('nameHelpText'),
          },
          { name: 'id', label: t('providers.url.url') },
          {
            name: 'secret', label: t('providers.url.headers'), initiallyMasked: false, optional: true,
          },
        ]}
      />
    </>
  );
}
