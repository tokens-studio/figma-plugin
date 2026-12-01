import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button, Checkbox, Stack,
} from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { Modal } from '../Modal/Modal';

const TERMS_URL = 'https://production.tokens.studio/legal/terms-of-service';

const Description = styled('p', {
  fontSize: '$xsmall',
  lineHeight: 1.46,
});

// A plain label: the UI library's Label lays its children out in a column, and in the plugin its
// styles load after ours, so overriding it doesn't stick.
const ConsentLabel = styled('label', {
  display: 'flex',
  alignItems: 'center',
  gap: '$1',
  fontSize: '$xsmall',
  '& a': {
    color: 'inherit',
    textDecoration: 'underline',
  },
});

const Required = styled('span', {
  color: '$dangerFg',
});

type Props = {
  isOpen: boolean
  onAgree?: () => void
  onCancel?: () => void
};

export default function ConsentDialog({ isOpen, onAgree, onCancel }: Props) {
  const { t } = useTranslation(['startScreen']);
  const [termsAccepted, setTermsAccepted] = useState(false);

  // The dialog stays mounted, so start unticked each time it opens (e.g. signing in again after Cancel).
  useEffect(() => {
    if (isOpen) {
      setTermsAccepted(false);
    }
  }, [isOpen]);

  const handleTermsChange = useCallback((checked: boolean | 'indeterminate') => {
    setTermsAccepted(checked === true);
  }, []);

  const handleCancel = useCallback(() => {
    onCancel?.();
  }, [onCancel]);

  // Cancel signs the user out, so a stray click outside the dialog shouldn't trigger it.
  const preventOutsideClose = useCallback((event: Event) => {
    event.preventDefault();
  }, []);

  const handleAgree = useCallback(() => {
    onAgree?.();
  }, [onAgree]);

  return (
    <Modal
      title={t('termsAndConditions')}
      isOpen={isOpen}
      close={handleCancel}
      showClose
      onInteractOutside={preventOutsideClose}
      footer={(
        <Stack direction="row" gap={3} justify="end">
          <Button variant="secondary" onClick={handleCancel}>
            {t('cancel')}
          </Button>
          <Button variant="primary" onClick={handleAgree} disabled={!termsAccepted} data-testid="consent-agree">
            {t('agreeAndContinue')}
          </Button>
        </Stack>
      )}
    >
      <Stack direction="column" gap={4} align="start">
        <Description>{t('consentDescription')}</Description>
        <Stack direction="row" gap={3} align="center">
          <Checkbox
            id="consent-terms"
            checked={termsAccepted}
            onCheckedChange={handleTermsChange}
            data-testid="consent-terms"
          />
          <ConsentLabel htmlFor="consent-terms">
            <a href={TERMS_URL} target="_blank" rel="noreferrer">{t('termsOfService')}</a>
            <Required aria-hidden>*</Required>
          </ConsentLabel>
        </Stack>
      </Stack>
    </Modal>
  );
}
