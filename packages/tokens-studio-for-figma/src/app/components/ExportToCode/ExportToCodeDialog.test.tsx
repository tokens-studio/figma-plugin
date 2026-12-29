import React from 'react';
import userEvent from '@testing-library/user-event';
import { render, screen, waitFor } from '../../../../tests/config/setupTest';
import { ExportToCodeDialog } from './ExportToCodeDialog';
import { useShowStudioUpsell } from '@/app/hooks/useShowStudioUpsell';

jest.mock('@/app/hooks/useShowStudioUpsell');
jest.mock('@/utils/analytics', () => ({ track: jest.fn() }));
const mockUpsell = useShowStudioUpsell as jest.Mock;
const next = () => userEvent.click(screen.getByTestId('export-to-code-next'));

const catalogResponse = {
  data: [{
    id: 'team',
    attributes: {
      price: 49, price_annual: 468, seats_use_base_price: true, currency: 'eur',
    },
  }],
};

describe('ExportToCodeDialog', () => {
  const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
  const originalFetch = global.fetch;
  const fetchPlans = jest.fn();

  beforeEach(() => {
    fetchPlans.mockReset().mockResolvedValue({ ok: true, json: async () => catalogResponse });
    global.fetch = fetchPlans;
  });

  afterEach(() => {
    openSpy.mockClear();
    global.fetch = originalFetch;
  });

  it('ends on the Team offer', async () => {
    mockUpsell.mockReturnValue(true);
    render(<ExportToCodeDialog onClose={jest.fn()} />);
    await next();
    await next();

    expect(screen.getByTestId('export-to-code-step-3')).toBeTruthy();
    await userEvent.click(screen.getByTestId('export-to-code-upgrade'));
    expect(openSpy).toHaveBeenCalledWith(expect.stringContaining('tokens.studio/pricing'), '_blank');
  });

  it("shows the Team price from Studio's plan catalog", async () => {
    mockUpsell.mockReturnValue(true);
    render(<ExportToCodeDialog onClose={jest.fn()} />);
    await next();
    await next();

    expect(await screen.findByText('exportToCode.offerPrice.perEditor')).toBeTruthy();
  });

  it('leaves the price out when the plan catalog cannot be loaded', async () => {
    // eslint-disable-next-line no-console
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    fetchPlans.mockResolvedValue({ ok: false, status: 500 });
    mockUpsell.mockReturnValue(true);
    render(<ExportToCodeDialog onClose={jest.fn()} />);
    await next();
    await next();

    await waitFor(() => expect(errorSpy).toHaveBeenCalled());
    expect(screen.getByTestId('export-to-code-step-3')).toBeTruthy();
    expect(screen.queryByText(/offerPrice/)).toBeNull();
    errorSpy.mockRestore();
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
    expect(fetchPlans).not.toHaveBeenCalled();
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
