import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  FormField, Label, Link, Text, TextInput,
} from '@tokens-studio/ui';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';
import RepositoryFields from './RepositoryFields';
import SecretInput from './SecretInput';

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
        <Label htmlFor="secret">{t('pat')}</Label>
        <SecretInput
          name="secret"
          id="secret"
          value={values.secret || ''}
          onChange={onChange}
          required
        />
      </FormField>
      <RepositoryFields values={values} onChange={onChange} />
      <FormField>
        <Label htmlFor="baseUrl">{t('baseUrl')}</Label>
        <TextInput
          name="baseUrl"
          id="baseUrl"
          value={values.baseUrl || ''}
          placeholder={baseUrlPlaceholder}
          onChange={onChange}
          type="text"
        />
        <Text muted>{t('baseUrlHelpText')}</Text>
      </FormField>
    </>
  );
}
