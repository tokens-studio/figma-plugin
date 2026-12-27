import React from 'react';
import {
  FormField, Label, Text, TextInput,
} from '@tokens-studio/ui';
import { ChangeEventHandler } from './types';
import SecretInput from './SecretInput';

type FieldName = 'name' | 'secret' | 'id' | 'baseUrl' | 'branch' | 'filePath' | 'designSystemUrl';
type Field = {
  name: FieldName;
  label: string;
  autoFocus?: boolean;
  optional?: boolean;
  initiallyMasked?: boolean;
  placeholder?: string;
  help?: string;
  smallHelp?: boolean;
};

type Props = {
  values: Partial<Record<FieldName, string>>;
  onChange: ChangeEventHandler;
  fields: Field[];
};

export default function ProviderFields({ values, onChange, fields }: Props) {
  return (
    <>
      {fields.map((field) => {
        const input = {
          id: field.name,
          name: field.name,
          value: values[field.name] ?? '',
          onChange,
          required: !field.optional,
          autoFocus: field.autoFocus,
          placeholder: field.placeholder,
        };
        return (
          <FormField key={field.name}>
            <Label htmlFor={field.name}>{field.label}</Label>
            {field.name === 'secret'
              ? <SecretInput {...input} initiallyMasked={field.initiallyMasked} />
              : <TextInput {...input} type="text" />}
            {field.help && <Text muted size={field.smallHelp ? 'xsmall' : undefined}>{field.help}</Text>}
          </FormField>
        );
      })}
    </>
  );
}
