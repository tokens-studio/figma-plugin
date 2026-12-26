import React from 'react';
import { IconButton, TextInput } from '@tokens-studio/ui';
import { EyeClosedIcon, EyeOpenIcon } from '@radix-ui/react-icons';

type Props = React.ComponentProps<typeof TextInput> & { initiallyMasked?: boolean };

export default function SecretInput({ initiallyMasked = true, ...props }: Props) {
  const [masked, setMasked] = React.useState(initiallyMasked);
  const toggleMask = React.useCallback(() => setMasked((prev) => !prev), []);

  return (
    <TextInput
      {...props}
      type={masked ? 'password' : 'text'}
      trailingAction={(
        <IconButton
          variant="invisible"
          size="small"
          onClick={toggleMask}
          icon={masked ? <EyeClosedIcon /> : <EyeOpenIcon />}
        />
      )}
    />
  );
}
