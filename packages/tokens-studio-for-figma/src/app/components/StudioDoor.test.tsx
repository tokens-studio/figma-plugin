import React from 'react';
import { render, screen } from '../../../tests/config/setupTest';
import { StudioDoor } from './StudioDoor';
import { useShowStudioUpsell } from '@/app/hooks/useShowStudioUpsell';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';

jest.mock('@/app/hooks/useShowStudioUpsell');
const mockUpsell = useShowStudioUpsell as jest.Mock;

const door = <StudioDoor campaign="test" title="Title" action="See how" />;

describe('StudioDoor', () => {
  it('links to Studio', () => {
    mockUpsell.mockReturnValue(true);
    render(door);
    const href = screen.getByText('See how').getAttribute('href');
    expect(href).toContain(`https://${TOKENS_STUDIO_APP_URL}/`);
    expect(href).toContain('utm_campaign=test');
  });

  it('renders nothing for a customer who already pays', () => {
    mockUpsell.mockReturnValue(false);
    render(door);
    expect(screen.queryByTestId('studio-door-test')).toBeNull();
  });
});
