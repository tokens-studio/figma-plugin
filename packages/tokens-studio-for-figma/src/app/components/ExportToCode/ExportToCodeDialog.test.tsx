import React from 'react';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../../../../tests/config/setupTest';
import { ExportToCodeDialog } from './ExportToCodeDialog';
import { useShowStudioUpsell } from '@/app/hooks/useShowStudioUpsell';

jest.mock('@/app/hooks/useShowStudioUpsell');
jest.mock('@/utils/analytics', () => ({ track: jest.fn() }));
const mockUpsell = useShowStudioUpsell as jest.Mock;
const next = () => userEvent.click(screen.getByTestId('export-to-code-next'));

describe('ExportToCodeDialog', () => {
  const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
  afterEach(() => openSpy.mockClear());

  it('ends on the Team offer', async () => {
    mockUpsell.mockReturnValue(true);
    render(<ExportToCodeDialog onClose={jest.fn()} />);
    await next();
    await next();

    expect(screen.getByTestId('export-to-code-step-3')).toBeTruthy();
    await userEvent.click(screen.getByTestId('export-to-code-upgrade'));
    expect(openSpy).toHaveBeenCalledWith(expect.stringContaining('tokens.studio/pricing'), '_blank');
  });

  it('ends on "Open Studio", without an offer, for a customer who already pays', async () => {
    mockUpsell.mockReturnValue(false);
    render(<ExportToCodeDialog onClose={jest.fn()} />);
    await next();

    expect(screen.getByTestId('export-to-code-step-2')).toBeTruthy();
    expect(screen.queryByTestId('export-to-code-next')).toBeNull();
    expect(screen.queryByTestId('export-to-code-upgrade')).toBeNull();
    expect(screen.queryByTestId('export-to-code-start-free')).toBeNull();
    await userEvent.click(screen.getByTestId('export-to-code-open-studio'));
    expect(openSpy).toHaveBeenCalledTimes(1);
  });

  it('drops the offer when the plan turns out to be paid while the dialog is open', async () => {
    mockUpsell.mockReturnValue(true);
    const { rerender } = render(<ExportToCodeDialog onClose={jest.fn()} />);
    await next();
    await next();
    mockUpsell.mockReturnValue(false);
    rerender(<ExportToCodeDialog onClose={jest.fn()} />);

    expect(screen.getByTestId('export-to-code-open-studio')).toBeTruthy();
    expect(screen.queryByTestId('export-to-code-upgrade')).toBeNull();
  });
});
