import React from 'react';
import { styled } from '@/stitches.config';
import SubscriptionAccount from './SubscriptionAccount';
import SubscriptionPlans from './SubscriptionPlans';
import { LegacyLicence } from './LegacyLicence';

const Wrapper = styled('div', {
  display: 'flex',
  flexDirection: 'column',
  gap: '$5',
  height: '100%',
  overflowY: 'auto',
  flex: 1,
  padding: '$4',
  '& > *': { flexShrink: 0 },
});

export default function Subscription() {
  return (
    <Wrapper className="content">
      <SubscriptionAccount />
      <SubscriptionPlans />
      <LegacyLicence />
    </Wrapper>
  );
}
