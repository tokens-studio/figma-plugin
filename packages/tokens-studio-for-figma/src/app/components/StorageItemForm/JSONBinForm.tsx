import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Text } from '@tokens-studio/ui';
import ProviderFields from './ProviderFields';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';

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
      <ProviderFields
        values={values}
        onChange={onChange}
        fields={[
          { name: 'name', label: t('name'), autoFocus: true },
          { name: 'secret', label: t('providers.jsonbin.apiKey') },
          {
            name: 'id', label: isNew ? 'ID (optional)' : 'ID', optional: isNew, help: t('providers.jsonbin.idHelp'),
          },
        ]}
      />
    </>
  );
}
