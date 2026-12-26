import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Text } from '@tokens-studio/ui';
import ProviderFields from './ProviderFields';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';
import RepositoryFields from './RepositoryFields';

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
      <ProviderFields
        values={values}
        onChange={onChange}
        fields={[
          {
            name: 'baseUrl', label: t('providers.ado.orgUrl'), autoFocus: true, placeholder: 'https://dev.azure.com/my_organization_name',
          },
          { name: 'name', label: t('providers.ado.projectName') },
          { name: 'secret', label: t('providers.ado.pat') },
        ]}
      />
      <RepositoryFields values={values} onChange={onChange} />
    </>
  );
}
