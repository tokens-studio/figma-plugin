import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  FormField, Label, Text, TextInput,
} from '@tokens-studio/ui';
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
    <>
      <FormField>
        <Label htmlFor="id">{label}</Label>
        <TextInput name="id" id="id" value={values.id || ''} onChange={onChange} type="text" required />
      </FormField>
      <FormField>
        <Label htmlFor="branch">{t('branch')}</Label>
        <TextInput name="branch" id="branch" value={values.branch || ''} onChange={onChange} type="text" required />
      </FormField>
      <FormField>
        <Label htmlFor="filePath">{t('filePath')}</Label>
        <TextInput name="filePath" id="filePath" value={values.filePath || ''} onChange={onChange} type="text" required={requiresPath} />
        <Text muted size={isADO ? undefined : 'xsmall'}>{t('filePathCaption')}</Text>
      </FormField>
    </>
  );
}
