import { StorageProviderType, StorageTypeFormValues } from '@/types/StorageType';

export type Eventlike = { target: { name: string, value: unknown } };
export type ChangeEventHandler = (e: Eventlike) => void;

export type FieldProps<P extends StorageProviderType> = {
  values: Extract<StorageTypeFormValues<true>, { provider: P }>;
  onChange: ChangeEventHandler;
};
