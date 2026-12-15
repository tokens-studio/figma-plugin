import React from 'react';
import { Provider } from 'react-redux';
import userEvent from '@testing-library/user-event';
import {
  act, createMockStore, render, screen,
} from '../../../../../tests/config/setupTest';
import { TokenTypes } from '@/constants/TokenTypes';
import { Tabs } from '@/constants/Tabs';
import { Audience, useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import { getAudience } from '@/app/hooks/useStudioAudience';
import type { Organization } from '@/types/oauth';
import StudioHub from '../StudioHub';
import { SidebarPromo } from '../SidebarPromo';
import { StudioJourneys } from '../StudioJourneys';
import { getEditedTokens, getMilestone, WorkNudge } from '../WorkNudge';
import { selectionToCss } from '../LayerInCode';
import { TokenInCode } from '../TokenInCode';
import ExportModal from '../../modals/ExportModal';

const makeStore = () => createMockStore({
  tokenState: {
    tokens: {
      core: [
        { name: 'color.brand', value: '#ff0066', type: TokenTypes.COLOR },
        { name: 'button.bg', value: '{color.brand}', type: TokenTypes.COLOR },
        { name: 'space.4', value: '16', type: TokenTypes.SPACING },
      ],
    },
  },
} as any);

const setup = (audience: Audience, ui: React.ReactElement) => {
  const store = makeStore();
  act(() => useStudioPromoStore.getState().setAudienceOverride(audience));
  render(<Provider store={store}>{ui}</Provider>);
  return store;
};

const org = (subscription: Record<string, unknown>) => ({ subscription }) as unknown as Organization;

beforeEach(() => {
  global.open = jest.fn();
  act(() => useStudioPromoStore.setState({
    journey: null, hubView: 'explore', preferredPlan: null, audienceOverride: null, dismissed: [], lastScore: null, nudge: null, shownNudges: [], closedNudges: 0,
  }));
});

describe('audience', () => {
  it('maps the account to what it should be shown', () => {
    expect(getAudience(false, null)).toBe('anonymous');
    expect(getAudience(true, null)).toBe('free');
    expect(getAudience(true, org({ plan_status: 'expired', current_plan: 'team' }))).toBe('free');
    expect(getAudience(true, org({ plan_status: 'paid', current_plan: 'starter_plus' }))).toBe('team');
    expect(getAudience(true, org({ plan_status: 'trialing', current_plan: 'organisation' }))).toBe('organization');
  });
});

describe('StudioHub', () => {
  it('takes someone without an account to sign up', async () => {
    setup(
      'anonymous', (
        <>
          <StudioHub />
          <StudioJourneys />
        </>
      ),
    );
    await userEvent.click(screen.getByTestId('hub-hero'));
    await userEvent.click(screen.getByTestId('move-next'));
    await userEvent.click(screen.getByTestId('move-register'));
    expect(global.open).toHaveBeenCalledWith(expect.stringContaining('/register?'), '_blank');
  });

  it('opens the project for a paying customer ', async () => {
    setup('team', <StudioHub />);
    await userEvent.click(screen.getByTestId('hub-hero'));
    expect(global.open).toHaveBeenCalledWith(expect.stringContaining('/projects?'), '_blank');
  });
});

describe('journeys', () => {
  it('shows the user’s tokens in the chosen format', async () => {
    setup('anonymous', <StudioJourneys />);
    act(() => useStudioPromoStore.getState().open('code', 'test'));
    expect(screen.getByTestId('code-preview-lines')).toHaveTextContent('--button-bg: var(--color-brand);');
    await userEvent.click(screen.getByTestId('code-format-compose'));
    expect(screen.getByTestId('code-preview-lines')).toHaveTextContent('val colorBrand = Color(0xFFFF0066)');
  });

  it('answers the question a token was opened with', () => {
    setup('anonymous', <StudioJourneys />);
    act(() => useStudioPromoStore.getState().open('ask', 'token-menu', { kind: 'impact', token: 'color.brand' }));
    expect(screen.getByText('What changes if I edit color.brand?')).toBeInTheDocument();
    expect(screen.getByText('button.bg')).toBeInTheDocument();
  });

  it('remembers the checkup score', () => {
    setup('anonymous', <StudioJourneys />);
    act(() => useStudioPromoStore.getState().open('checkup', 'test'));
    expect(useStudioPromoStore.getState().lastScore).toEqual(expect.any(Number));
  });

  it('skips the account step for someone signed in, and ends in Settings', async () => {
    const store = setup('free', <StudioJourneys />);
    act(() => useStudioPromoStore.getState().open('move', 'test'));
    await userEvent.click(screen.getByTestId('move-next'));
    await userEvent.click(screen.getByTestId('move-settings'));
    expect(store.getState().uiState.activeTab).toBe(Tabs.SETTINGS);
    expect(useStudioPromoStore.getState().journey).toBeNull();
  });
});

describe('SidebarPromo', () => {
  it('stays away once hidden', async () => {
    setup('free', <SidebarPromo />);
    await userEvent.click(screen.getByLabelText('Hide this card'));
    expect(screen.queryByTestId('sidebar-promo')).not.toBeInTheDocument();
  });

  it('is gone once the file syncs with Studio', () => {
    setup('team', <SidebarPromo />);
    expect(screen.queryByTestId('sidebar-promo')).not.toBeInTheDocument();
  });
});

describe('getMilestone', () => {
  it('celebrates growth, not opening a file', () => {
    expect(getMilestone(0, 300)).toBeNull();
    expect(getMilestone(99, 100)).toBe(100);
    expect(getMilestone(20, 120)).toBe(100);
    expect(getMilestone(100, 101)).toBeNull();
    expect(getMilestone(101, 99)).toBeNull();
  });
});

describe('export', () => {
  it('opens on code, and after a JSON export shows what is left to do', async () => {
    global.URL.createObjectURL = jest.fn();
    const onClose = jest.fn();
    setup('anonymous', <ExportModal onClose={onClose} />);
    expect(screen.getByTestId('code-preview')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Multiple files'));
    await userEvent.click(screen.getByText('Export'));
    expect(screen.getByText('tokens.zip is downloaded')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId('after-export-studio'));
    expect(onClose).toHaveBeenCalled();
    expect(useStudioPromoStore.getState().journey?.id).toBe('move');
  });

  it('works as before for a file that syncs with Studio', async () => {
    const onClose = jest.fn();
    setup('team', <ExportModal onClose={onClose} />);
    expect(screen.queryByTestId('code-preview')).not.toBeInTheDocument();
    await userEvent.click(screen.getByText('Export'));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('while working', () => {
  const edit = (store: ReturnType<typeof makeStore>, value: string) => act(() => {
    const { tokens } = store.getState().tokenState;
    store.dispatch.tokenState.setTokens({
      ...tokens, core: tokens.core.map((token, i) => (i === 0 ? { ...token, value } as typeof token : token)),
    });
  });

  it('asks about code after the first edit, not after the second', () => {
    const store = setup('anonymous', <WorkNudge />);
    edit(store, '#00ff00');
    expect(screen.getByText('color.brand changed. Does your code know?')).toBeInTheDocument();
    act(() => useStudioPromoStore.getState().endNudge(true));
    edit(store, '#0000ff');
    expect(useStudioPromoStore.getState().nudge).toBeNull();
  });

  it('stays quiet when the file syncs with Studio', () => {
    const store = setup('team', <WorkNudge />);
    edit(store, '#00ff00');
    expect(screen.queryByTestId('work-nudge')).not.toBeInTheDocument();
  });

  it('stops after two closed messages', () => {
    const { notify, endNudge } = useStudioPromoStore.getState();
    ['a', 'b', 'c'].forEach((id) => {
      act(() => notify({
        id, text: id, action: 'Go', journey: 'code',
      }));
      if (id !== 'c') act(() => endNudge(true));
    });
    expect(useStudioPromoStore.getState().nudge).toBeNull();
  });

  it('tells an edit from a rename', () => {
    const token = (name: string, value: string) => ({ name, value, type: TokenTypes.COLOR }) as any;
    expect(getEditedTokens({ a: [token('x', '1')] }, { a: [token('x', '2')] })).toEqual(['x']);
    expect(getEditedTokens({ a: [token('x', '1')] }, { a: [token('y', '1')] })).toEqual([]);
  });

  it('shows the edited token as code', async () => {
    const resolved = [{ name: 'color.brand', value: '#ff0066', type: TokenTypes.COLOR }] as any;
    setup('anonymous', <TokenInCode token={{ name: 'button.bg', value: '{color.brand}', type: TokenTypes.COLOR }} resolvedTokens={resolved} />);
    expect(screen.getByText('--button-bg: var(--color-brand);')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Compose'));
    expect(screen.getByText('val buttonBg = Color(0xFFFF0066)')).toBeInTheDocument();
  });

  it('writes a selection as CSS', () => {
    expect(selectionToCss([
      { type: 'fill', value: 'button.bg', nodes: [{ type: 'FRAME' }] },
      { type: 'fill', value: 'button.text', nodes: [{ type: 'TEXT' }] },
      { type: 'itemSpacing', value: 'space.4', nodes: [] },
      { type: 'tokenName', value: 'x', nodes: [] },
    ] as any)).toEqual(['background: var(--button-bg);', 'color: var(--button-text);', 'gap: var(--space-4);']);
  });
});

describe('plans', () => {
  const openPlans = async (audience: Audience) => {
    setup(audience, <StudioHub />);
    await userEvent.click(screen.getByTestId('hub-view-plans'));
  };

  it('opens the plan that fits and works out the price', async () => {
    await openPlans('anonymous');
    expect(screen.getByTestId('plan-price')).toHaveTextContent('€0');
    await userEvent.click(screen.getByLabelText('More editors'));
    await userEvent.click(screen.getByLabelText('More editors'));
    expect(screen.getByTestId('plan-price')).toHaveTextContent('€117');
    expect(screen.getByTestId('plan-reason')).toHaveTextContent('Team covers 3 editors.');
    await userEvent.click(screen.getByTestId('need-sso'));
    expect(screen.getByTestId('plan-price')).toHaveTextContent('€499');
  });

  it('lets a paying customer manage their plan, and sells nothing below it', async () => {
    await openPlans('team');
    expect(screen.getByText('Your plan already covers this.')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Show Team'));
    expect(screen.getByTestId('plan-action')).toHaveTextContent('Manage your plan');
  });

  it('opens from a Team prompt with Team selected', () => {
    const store = setup(
      'free', (
        <>
          <StudioHub />
          <StudioJourneys />
        </>
      ),
    );
    act(() => useStudioPromoStore.getState().open('team', 'sidebar'));
    expect(store.getState().uiState.activeTab).toBe(Tabs.STUDIO);
    expect(screen.getByTestId('plan-price')).toHaveTextContent('€39');
  });
});
