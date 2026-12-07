import React from 'react';
import { styled } from '@/stitches.config';
import SubscriptionAccount from './SubscriptionAccount';
import SubscriptionPlans from './SubscriptionPlans';

type SubTab = 'plans' | 'account';

const Wrapper = styled('div', {
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  overflow: 'hidden',
  flex: 1,
});

const TabRow = styled('div', {
  display: 'flex',
  alignItems: 'center',
  padding: '$4 $4 0',
  flexShrink: 0,
});

const Tab = styled('button', {
  all: 'unset',
  display: 'inline-flex',
  alignItems: 'center',
  height: 24,
  padding: '0 $3',
  borderRadius: '5px',
  fontSize: '11px',
  fontWeight: '$sansMedium',
  letterSpacing: '-0.22px',
  color: '$fgMuted',
  cursor: 'pointer',
  '&:hover': { color: '$fgDefault' },
  '&:focus-visible': { boxShadow: '0 0 0 2px $colors$accentDefault' },
  variants: {
    active: {
      true: {
        color: '$fgDefault',
        backgroundColor: '$bgSubtle',
      },
    },
  },
});

const PlansScroll = styled('div', {
  flex: 1,
  overflowY: 'auto',
  padding: '$4',
});

export default function Subscription() {
  const [tab, setTab] = React.useState<SubTab>('plans');
  const showPlans = React.useCallback(() => setTab('plans'), []);
  const showAccount = React.useCallback(() => setTab('account'), []);

  return (
    <Wrapper className="content">
      <TabRow role="tablist" aria-label="Subscription">
        <Tab type="button" role="tab" aria-selected={tab === 'plans'} active={tab === 'plans'} onClick={showPlans}>
          Plans
        </Tab>
        <Tab type="button" role="tab" aria-selected={tab === 'account'} active={tab === 'account'} onClick={showAccount}>
          Account
        </Tab>
      </TabRow>
      {tab === 'plans' ? (
        <PlansScroll>
          <SubscriptionPlans />
        </PlansScroll>
      ) : (
        <SubscriptionAccount />
      )}
    </Wrapper>
  );
}
