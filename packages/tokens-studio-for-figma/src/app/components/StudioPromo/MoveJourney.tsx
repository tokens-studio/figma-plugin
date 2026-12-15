import React from 'react';
import { useDispatch } from 'react-redux';
import { Button, Heading, Stack } from '@tokens-studio/ui';
import { Check } from 'iconoir-react';
import { styled } from '@/stitches.config';
import Modal from '../Modal';
import { Dispatch } from '../../store';
import { Tabs } from '@/constants/Tabs';
import { TokenTypes } from '@/constants/TokenTypes';
import { track } from '@/utils/analytics';
import { useAuthStore } from '@/app/store/useAuthStore';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import { usePromoTokens } from '@/app/hooks/usePromoTokens';
import { newProjectUrl, registerUrl } from './studioLinks';
import {
  Fine, Intro, Panel, Rise,
} from './kit';

const STEPS = ['What comes along', 'Your account', 'Pick a project'];

const StepList = styled('ol', {
  display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '$3', margin: 0, padding: 0, listStyle: 'none',
});

const Step = styled('li', {
  paddingTop: '$3',
  borderTop: '3px solid $borderMuted',
  fontSize: '$xsmall',
  color: '$fgMuted',
  variants: {
    state: {
      done: { borderColor: '$studioEmphasis' },
      current: { borderColor: '$studioEmphasis', color: '$fgDefault', fontWeight: '$sansBold' },
      next: {},
    },
  },
});

const Line = styled('div', {
  display: 'grid',
  gridTemplateColumns: '20px minmax(0, 1fr)',
  gap: '$3',
  padding: '$3 $4',
  fontSize: '$small',
  lineHeight: 1.45,
  '& + &': { borderTop: '1px solid $borderSubtle' },
});

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Comes({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <Line>
      <Stack css={{ color: '$successFg', paddingTop: 1 }}><Check /></Stack>
      <div>
        {children}
        {note && <Fine>{note}</Fine>}
      </div>
    </Line>
  );
}

// Takes a file into Studio without leaving the plugin until there is something to do in the browser.
export function MoveJourney({ onClose }: { onClose: () => void }) {
  const dispatch = useDispatch<Dispatch>();
  const { audience } = useStudioAudience();
  const {
    loginWithOAuth, isLoading, error, setError,
  } = useAuthStore();
  const {
    tokens, setCount, themeCount, themeGroupCount,
  } = usePromoTokens();
  const [step, setStep] = React.useState(0);
  const signedIn = audience !== 'anonymous';

  const modified = React.useMemo(() => tokens.filter((token) => token.$extensions?.['studio.tokens']?.modify).length, [tokens]);
  const compositions = React.useMemo(() => tokens.filter((token) => token.type === TokenTypes.COMPOSITION), [tokens]);

  // Signing in finishes in the browser. Move on as soon as the account is there.
  React.useEffect(() => {
    if (step === 1 && signedIn) setStep(2);
  }, [signedIn, step]);

  const handleNext = React.useCallback(() => setStep(signedIn ? 2 : 1), [signedIn]);
  const handleBack = React.useCallback(() => setStep(0), []);
  const handleRegister = React.useCallback(() => {
    track('Studio Journey Converted', { campaign: 'move-register' });
    window.open(registerUrl('move'), '_blank');
  }, []);
  const handleSignIn = React.useCallback(async () => {
    track('Studio Journey Converted', { campaign: 'move-sign-in' });
    setError(null);
    try {
      await loginWithOAuth();
    } catch (e) {
      // The store keeps the message, which is shown below.
      console.error('Studio sign-in failed:', e);
    }
  }, [loginWithOAuth, setError]);
  const handleNewProject = React.useCallback(() => {
    track('Studio Journey Converted', { campaign: 'move-new-project' });
    window.open(newProjectUrl('move'), '_blank');
  }, []);
  const handleSettings = React.useCallback(() => {
    dispatch.uiState.setActiveTab(Tabs.SETTINGS);
    onClose();
  }, [dispatch, onClose]);

  let footer: React.ReactNode;
  if (step === 0) {
    footer = (
      <>
        <Button variant="secondary" onClick={onClose}>Not now</Button>
        <Button variant="primary" onClick={handleNext} data-testid="move-next">Continue</Button>
      </>
    );
  } else if (step === 1) {
    footer = (
      <>
        <Button variant="secondary" onClick={handleBack}>Back</Button>
        <Button variant="secondary" onClick={handleSignIn} loading={isLoading} disabled={isLoading} data-testid="move-sign-in">I have an account</Button>
        <Button variant="primary" onClick={handleRegister} data-testid="move-register">Create free account</Button>
      </>
    );
  } else {
    footer = (
      <>
        <Button variant="secondary" onClick={handleNewProject}>Create a project</Button>
        <Button variant="primary" onClick={handleSettings} data-testid="move-settings">Choose a project to sync</Button>
      </>
    );
  }

  return (
    <Modal
      size="large"
      isOpen
      showClose
      close={onClose}
      title={tokens.length ? 'Move this file to Studio' : 'Start in Studio'}
      stickyFooter
      footer={<Stack key={step} direction="row" justify="end" gap={3}>{footer}</Stack>}
    >
      <Stack direction="column" gap={5}>
        <StepList>
          {STEPS.map((name, i) => {
            let state: 'done' | 'current' | 'next' = 'next';
            if (i < step) state = 'done';
            else if (i === step) state = 'current';
            return <Step key={name} state={state} aria-current={i === step ? 'step' : undefined}>{name}</Step>;
          })}
        </StepList>

        {step === 0 && (
          <Rise>
            <Stack direction="column" gap={4} data-testid="move-step-1">
              <Intro>You keep working in this plugin. Your tokens also live in a project, where your code, docs and AI tools read the same values.</Intro>
              {tokens.length > 0 ? (
                <Panel>
                  <Comes>{`${plural(tokens.length, 'token')} in ${plural(setCount, 'set')}, in the same order`}</Comes>
                  <Comes>References, maths and descriptions</Comes>
                  {themeCount > 0 && (
                    <Comes note={themeGroupCount > 1 || themeCount > 2 ? 'Free has room for one theme group with two options. Themes you bring along are kept.' : undefined}>
                      {plural(themeCount, 'theme')}
                    </Comes>
                  )}
                  {modified > 0 && <Comes note="They become functions in Studio.">{plural(modified, 'colour modifier')}</Comes>}
                  {compositions.length > 0 && (
                    <Line data-testid="move-compositions">
                      <span aria-hidden style={{ textAlign: 'center' }}>–</span>
                      <div>
                        {`${plural(compositions.length, 'composition token')} won’t come along`}
                        <Fine>Studio doesn’t support this type. They stay in this file.</Fine>
                      </div>
                    </Line>
                  )}
                </Panel>
              ) : <Intro>This file is empty, so you can start with a fresh project and sync it here.</Intro>}
            </Stack>
          </Rise>
        )}

        {step === 1 && (
          <Rise>
            <Stack direction="column" gap={3} data-testid="move-step-2">
              <Heading size="large">Free, with no card and no time limit</Heading>
              <Intro>Free includes one project with one editor, and as many viewers as you like. Create your account in the browser, then come back and sign in here.</Intro>
              {error && <Fine role="alert" css={{ color: '$dangerFg' }}>We couldn’t sign you in. Please try again.</Fine>}
            </Stack>
          </Rise>
        )}

        {step === 2 && (
          <Rise>
            <Stack direction="column" gap={3} data-testid="move-step-3">
              <Heading size="large">You’re signed in</Heading>
              <Intro>Choose the project this file should sync with in Settings. If you don’t have one yet, create it in Studio first.</Intro>
              <Fine>Nothing is sent from this file until you set up the sync.</Fine>
            </Stack>
          </Rise>
        )}
      </Stack>
    </Modal>
  );
}
