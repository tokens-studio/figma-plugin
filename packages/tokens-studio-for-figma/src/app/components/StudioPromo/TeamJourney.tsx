import React from 'react';
import { useDispatch } from 'react-redux';
import { Dispatch } from '../../store';
import { Tabs } from '@/constants/Tabs';
import { useStudioPromoStore } from '@/app/store/useStudioPromoStore';

// Not a dialog: goes to the plans in the Studio tab, with Team open.
export function TeamJourney({ onClose }: { onClose: () => void }) {
  const dispatch = useDispatch<Dispatch>();
  const setHubView = useStudioPromoStore((state) => state.setHubView);

  React.useEffect(() => {
    setHubView('plans', 'team');
    dispatch.uiState.setActiveTab(Tabs.STUDIO);
    onClose();
  }, [dispatch, onClose, setHubView]);

  return null;
}
