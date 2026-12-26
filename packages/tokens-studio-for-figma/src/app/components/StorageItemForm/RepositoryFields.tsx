import React from 'react';
import { useTranslation } from 'react-i18next';
import ProviderFields from './ProviderFields';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';

type Props = FieldProps<StorageProviderType.GITHUB | StorageProviderType.GITLAB | StorageProviderType.ADO | StorageProviderType.BITBUCKET>;

export default function RepositoryFields({ values, onChange }: Props) {
  const { t } = useTranslation(['storage']);
  const isADO = values.provider === StorageProviderType.ADO;
  const requiresPath = isADO || values.provider === StorageProviderType.BITBUCKET;
  let label = t('repo');
  if (isADO) label = t('providers.ado.repositoryName');
  if (values.provider === StorageProviderType.BITBUCKET) label = t('providers.bitbucket.repository');

  return (
    <ProviderFields
      values={values}
      onChange={onChange}
      fields={[
        { name: 'id', label },
        { name: 'branch', label: t('branch') },
        {
          name: 'filePath', label: t('filePath'), optional: !requiresPath, help: t('filePathCaption'), smallHelp: !isADO,
        },
      ]}
    />
  );
}
