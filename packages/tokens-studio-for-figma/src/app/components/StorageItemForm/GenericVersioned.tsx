import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Box, FormField, Heading, IconButton, Label, Link, Select, Stack, Text, TextInput,
} from '@tokens-studio/ui';
import { EyeClosedIcon, EyeOpenIcon } from '@radix-ui/react-icons';
import { GenericVersionedStorageFlow } from '@/types/StorageType';
import XIcon from '@/icons/x.svg';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { FieldProps } from './types';

type Props = FieldProps<StorageProviderType.GENERIC_VERSIONED_STORAGE>;

export default function GenericVersionedForm({ values, onChange }: Props) {
  const { t } = useTranslation(['storage']);
  const [isMasked, setIsMasked] = React.useState(true);

  const toggleMask = useCallback(() => {
    setIsMasked((prev) => !prev);
  }, []);

  const handleValueChange = useCallback(
    (flow: string) => onChange({
      target: {
        name: 'flow',
        value: flow as GenericVersionedStorageFlow,
      },
    }),
    [onChange],
  );

  const flow = values.flow ?? GenericVersionedStorageFlow.READ_WRITE;

  // Always leave headers at the end
  const headers = useMemo(
    () => [...(values.additionalHeaders || []), { name: '', value: '' }],
    [values.additionalHeaders],
  );

  const headerChange = useCallback(
    (changedHeaders: any) => {
      onChange({
        target: {
          name: 'additionalHeaders',
          value: changedHeaders,
        },
      });
    },
    [onChange],
  );
  const onHeaderChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      // Get the name of the target
      const key = e.target.name;
      const { value } = e.target;

      const index = Number(e.target.dataset.index);

      // Attempt to access the header at that value
      const sampleHeader = headers[index];

      // Create a new header. Don't mutate the existing header
      const newHeader = {
        ...sampleHeader,
        [key]: value,
      };

      headers[index] = newHeader;

      const newHeaders = headers.filter((x) => x.name.length);
      headerChange(newHeaders);
    },
    [headerChange, headers],
  );

  const handleClose = useCallback(
    (e: any) => {
      const index = Number(e.target.dataset.index);

      const removedHeaders = [...headers];
      removedHeaders.splice(index, 1);
      const newHeaders = removedHeaders.filter((x) => x.name.length);
      headerChange(newHeaders);
    },
    [headers, headerChange],
  );

  return (
    <>
      <Text muted>{t('providers.generic.description')}</Text>
      <Text muted css={{ marginTop: '$2' }}>
        <Link href="https://docs.tokens.studio/token-storage/remote/sync-server-generic?ref=addprovider" target="_blank" rel="noreferrer">
          {t('providers.generic.readMore')}
        </Link>
      </Text>
      <FormField>
        <Label htmlFor="name">{t('providers.generic.name')}</Label>
        <TextInput name="name" id="name" value={values.name || ''} onChange={onChange} type="text" required />
      </FormField>
      <FormField>
        <Label htmlFor="id">{t('providers.generic.url')}</Label>
        <TextInput value={values.id || ''} onChange={onChange} type="text" name="id" id="id" required />
      </FormField>
      <FormField>
        <Label>{t('providers.generic.flowType')}</Label>
        <Select value={flow} onValueChange={handleValueChange}>
          <Select.Trigger data-testid="flow-dropdown" value={flow} />
          <Select.Content>
            <Select.Item value={GenericVersionedStorageFlow.READ_ONLY}>{t('providers.generic.readOnly')}</Select.Item>
            <Select.Item value={GenericVersionedStorageFlow.READ_WRITE}>
              {t('providers.generic.readWrite')}
            </Select.Item>
            <Select.Item value={GenericVersionedStorageFlow.READ_WRITE_CREATE}>
              {t('providers.generic.readWriteCreate')}
            </Select.Item>
          </Select.Content>
        </Select>
      </FormField>
      <Stack direction="column" gap={5}>
        <Heading size="medium">{t('providers.generic.additionalHeaders')}</Heading>
        {headers.map((x, i) => (
          <Box css={{ display: 'flex', alignItems: 'flex-end', gap: '1em' }}>
            <FormField>
              <Label htmlFor="name">{t('providers.generic.name')}</Label>
              <TextInput value={x?.name} onChange={onHeaderChange} type="text" name="name" id="name" data-index={i} />
            </FormField>
            <FormField>
              <Label htmlFor="name">{t('providers.generic.value')}</Label>
              <TextInput
                value={x.value}
                disabled={!x.name}
                onChange={onHeaderChange}
                type={isMasked ? 'password' : 'text'}
                trailingAction={(
                  <IconButton
                    variant="invisible"
                    size="small"
                    onClick={toggleMask}
                    icon={isMasked ? <EyeClosedIcon /> : <EyeOpenIcon />}
                  />
                )}
                name="value"
                id="value"
                data-index={i}
              />
            </FormField>
            <IconButton onClick={handleClose} data-index={i} variant="invisible" icon={<XIcon />} />
          </Box>
        ))}
      </Stack>
    </>
  );
}
