import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Stack } from '@tokens-studio/ui';
import { StorageTypeFormValues } from '@/types/StorageType';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { ErrorMessage } from './ErrorMessage';
import GitForm from './StorageItemForm/GitForm';
import ADOForm from './StorageItemForm/ADOForm';
import JSONBinForm from './StorageItemForm/JSONBinForm';
import URLForm from './StorageItemForm/URLForm';
import GenericVersionedForm from './StorageItemForm/GenericVersioned';
import BitbucketForm from './StorageItemForm/BitbucketForm';
import SupernovaForm from './StorageItemForm/SupernovaForm';
import { parseStorageForm } from './StorageItemForm/parseStorageForm';
import { ChangeEventHandler } from './StorageItemForm/types';

type Props = {
  values: StorageTypeFormValues<true>;
  onChange: ChangeEventHandler;
  onCancel: () => void;
  onSubmit: (values: StorageTypeFormValues) => void;
  isNew?: boolean;
  hasErrored?: boolean;
  errorMessage?: string;
};

export default function StorageItemForm({
  isNew = false, onChange, onSubmit, onCancel, values, hasErrored, errorMessage,
}: Props) {
  const { t } = useTranslation(['storage']);
  const handleSubmit = React.useCallback((event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = parseStorageForm(values);
    if (data) onSubmit(data);
  }, [values, onSubmit]);

  let fields: React.ReactNode;
  let disabled: boolean;
  switch (values.provider) {
    case StorageProviderType.GITHUB:
    case StorageProviderType.GITLAB:
      fields = <GitForm values={values} onChange={onChange} />;
      disabled = !values.secret && !values.name;
      break;
    case StorageProviderType.BITBUCKET:
      fields = <BitbucketForm values={values} onChange={onChange} />;
      disabled = !values.name || (!values.apiToken && !!(values.new || values.migrating || !values.secret));
      break;
    case StorageProviderType.ADO:
      fields = <ADOForm values={values} onChange={onChange} />;
      disabled = !values.secret && !values.name;
      break;
    case StorageProviderType.URL:
      fields = <URLForm values={values} onChange={onChange} />;
      disabled = !values.secret && !values.name;
      break;
    case StorageProviderType.GENERIC_VERSIONED_STORAGE:
      fields = <GenericVersionedForm values={values} onChange={onChange} />;
      disabled = !values.id;
      break;
    case StorageProviderType.JSONBIN:
      fields = <JSONBinForm isNew={isNew} values={values} onChange={onChange} />;
      disabled = !values.secret && !values.name;
      break;
    case StorageProviderType.SUPERNOVA:
      fields = <SupernovaForm values={values} onChange={onChange} />;
      disabled = !values.secret && !values.name && !values.designSystemUrl && !values.mapping;
      break;
    default:
      return null;
  }

  return (
    <form onSubmit={handleSubmit}>
      <Stack direction="column" gap={5}>
        {fields}
        <Stack direction="row" justify="end" gap={4}>
          <Button variant="secondary" onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button variant="primary" type="submit" disabled={disabled}>
            {t('save')}
          </Button>
        </Stack>
        {hasErrored && <ErrorMessage data-testid="provider-modal-error">{errorMessage}</ErrorMessage>}
      </Stack>
    </form>
  );
}
