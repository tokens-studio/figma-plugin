import React from 'react';
import { Provider } from 'react-redux';
import {
  act, createMockStore, fireEvent, render,
} from '../../../../tests/config/setupTest';
import { TokenGroupHeading } from './TokenGroupHeading';
import useManageTokens from '../../store/useManageTokens';
import useTokens from '../../store/useTokens';

jest.mock('../../store/useManageTokens', () => {
  const actual = jest.requireActual('../../store/useManageTokens');
  return {
    __esModule: true,
    default: jest.fn((...args) => actual.default(...args)),
  };
});

jest.mock('../../store/useTokens', () => {
  const actual = jest.requireActual('../../store/useTokens');
  return {
    __esModule: true,
    default: jest.fn((...args) => actual.default(...args)),
  };
});

const mockShowNewForm = jest.fn();

describe('TokenGroupHeading', () => {
  beforeEach(() => {
    (useManageTokens as jest.Mock).mockClear();
    (useTokens as jest.Mock).mockClear();
  });

  it('does not mount useManageTokens or useTokens while idle', () => {
    render(<TokenGroupHeading
      id="1"
      label="color"
      path="color.slate"
      type="color"
      showNewForm={mockShowNewForm}
    />);

    expect(useManageTokens).not.toHaveBeenCalled();
    expect(useTokens).not.toHaveBeenCalled();
  });

  it('does not re-render when an unrelated group is collapsed', () => {
    const mockStore = createMockStore({});
    const onRender = jest.fn();

    render(
      <Provider store={mockStore}>
        <React.Profiler id="group-heading" onRender={onRender}>
          <TokenGroupHeading
            id="1"
            label="color"
            path="color.slate"
            type="color"
            showNewForm={mockShowNewForm}
          />
        </React.Profiler>
      </Provider>,
    );

    onRender.mockClear();
    act(() => {
      mockStore.dispatch.tokenState.setCollapsedTokens(['spacing.base']);
    });
    expect(onRender).not.toHaveBeenCalled();

    act(() => {
      mockStore.dispatch.tokenState.setCollapsedTokens(['spacing.base', 'color.slate']);
    });
    expect(onRender).toHaveBeenCalled();
  });

  it('should render group context menu', async () => {
    const { getByText } = render(<TokenGroupHeading
      id="1"
      label="color"
      path="color.slate"
      type="color"
      showNewForm={mockShowNewForm}
    />);

    await fireEvent.contextMenu(getByText('color'));

    expect(getByText('duplicate')).toBeInTheDocument();
  });

  it('should render rename token group modal', async () => {
    const { getByText } = render(<TokenGroupHeading
      id="1"
      label="color"
      path="color.slate"
      type="color"
      showNewForm={mockShowNewForm}
    />);

    await fireEvent.contextMenu(getByText('color'));
    await fireEvent.click(getByText('rename'));

    expect(getByText('rename color.slate')).toBeInTheDocument();
  });

  it('should render duplicate token group modal', async () => {
    const { getByText } = render(<TokenGroupHeading
      id="1"
      label="color"
      path="color.slate"
      type="color"
      showNewForm={mockShowNewForm}
    />);

    await fireEvent.contextMenu(getByText('color'));
    await fireEvent.click(getByText('duplicate'));

    expect(getByText('duplicateGroup')).toBeInTheDocument();
  });
});
