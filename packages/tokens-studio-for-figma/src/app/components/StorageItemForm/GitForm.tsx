import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Text } from '@tokens-studio/ui';
import ProviderFields from './ProviderFields';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';
import RepositoryFields from './RepositoryFields';

type Props = FieldProps<StorageProviderType.GITHUB | StorageProviderType.GITLAB>;

export default function GitForm({ values, onChange }: Props) {
  const { t } = useTranslation(['storage']);
  const baseUrlPlaceholder = `https://${values.provider}.hyma.com`;
  const gitExplainedText = values.provider === StorageProviderType.GITHUB ? t('gitHubExplained') : t('gitLabExplained');
  const readMoreText = values.provider === StorageProviderType.GITHUB ? t('readMoreGitHub') : t('readMoreGitLab');

  return (
    <>
      <Text muted>{gitExplainedText}</Text>
      <Text muted css={{ marginTop: '$2' }}>
        <Link
          href={`https://docs.tokens.studio/sync/${values.provider}?ref=addprovider`}
          target="_blank"
          rel="noreferrer"
        >
          {readMoreText}
        </Link>
      </Text>
      <ProviderFields
        values={values}
        onChange={onChange}
        fields={[
          {
            name: 'name', label: t('name'), autoFocus: true, help: t('nameHelpText'),
          },
          { name: 'secret', label: t('pat') },
        ]}
      />
      <RepositoryFields values={values} onChange={onChange} />
      <ProviderFields
        values={values}
        onChange={onChange}
        fields={[{
          name: 'baseUrl', label: t('baseUrl'), optional: true, placeholder: baseUrlPlaceholder, help: t('baseUrlHelpText'),
        }]}
      />
    </>
  );
}
