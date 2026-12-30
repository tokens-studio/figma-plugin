import React from 'react';
import { Provider } from 'react-redux';
import {
  act, createMockStore, fireEvent, render, waitFor,
} from '../../../../tests/config/setupTest';
import { TokenGroupHeading } from './TokenGroupHeading';
import useManageTokens from '../../store/useManageTokens';
import useTokens from '../../store/useTokens';

const mockDeleteGroup = jest.fn();
const mockRenameGroup = jest.fn(() => Promise.resolve([]));
const mockRemapTokensInGroup = jest.fn(() => Promise.resolve());

jest.mock('../../store/useManageTokens', () => {
  const actual = jest.requireActual('../../store/useManageTokens');
  return {
    __esModule: true,
    default: jest.fn((...args) => ({
      ...actual.default(...args),
      deleteGroup: mockDeleteGroup,
      renameGroup: mockRenameGroup,
    })),
  };
});

jest.mock('../../store/useTokens', () => {
  const actual = jest.requireActual('../../store/useTokens');
  return {
    __esModule: true,
    default: jest.fn((...args) => ({
      ...actual.default(...args),
      remapTokensInGroup: mockRemapTokensInGroup,
    })),
  };
});

const mockShowNewForm = jest.fn();

describe('TokenGroupHeading', () => {
  beforeEach(() => {
    (useManageTokens as jest.Mock).mockClear();
    (useTokens as jest.Mock).mockClear();
    mockDeleteGroup.mockClear();
    mockRenameGroup.mockClear();
    mockRemapTokensInGroup.mockClear();
    mockShowNewForm.mockClear();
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
    const { getByText, queryByText } = render(<TokenGroupHeading
      id="1"
      label="color"
      path="color.slate"
      type="color"
      showNewForm={mockShowNewForm}
    />);

    await fireEvent.contextMenu(getByText('color'));
    await fireEvent.click(getByText('duplicate'));

    expect(getByText('duplicateGroup')).toBeInTheDocument();

    await fireEvent.click(getByText('cancel'));
    expect(queryByText('duplicateGroup')).not.toBeInTheDocument();
  });

  it('should toggle collapsed state when clicked', () => {
    const mockStore = createMockStore({});
    const { getByTestId } = render(
      <Provider store={mockStore}>
        <TokenGroupHeading
          id="1"
          label="color"
          path="color.slate"
          type="color"
          showNewForm={mockShowNewForm}
        />
      </Provider>,
    );

    const trigger = getByTestId('group-heading-color.slate-color-1');
    fireEvent.click(trigger);
    expect(mockStore.getState().tokenState.collapsedTokens).toContain('color.slate');

    fireEvent.click(trigger);
    expect(mockStore.getState().tokenState.collapsedTokens).not.toContain('color.slate');
  });

  it('should invoke showNewForm when clicking the add button', () => {
    const { getByTestId } = render(<TokenGroupHeading
      id="1"
      label="color"
      path="color.slate"
      type="color"
      showNewForm={mockShowNewForm}
    />);

    fireEvent.click(getByTestId('button-add-new-token-in-group'));
    expect(mockShowNewForm).toHaveBeenCalledWith({ name: 'color.slate.' });
  });

  it('should call deleteGroup from the context menu', async () => {
    const { getByText } = render(<TokenGroupHeading
      id="1"
      label="color"
      path="color.slate"
      type="color"
      showNewForm={mockShowNewForm}
    />);

    await fireEvent.contextMenu(getByText('color'));
    await fireEvent.click(getByText('delete'));

    expect(mockDeleteGroup).toHaveBeenCalledWith('color.slate', 'color');
  });

  it('should submit and close the rename token group modal', async () => {
    const mockStore = createMockStore({
      tokenState: {
        activeTokenSet: 'global',
        tokens: {
          global: [{ name: 'color.slate.500', value: '#64748b', type: 'color' }],
        },
      },
    });
    const { getByText, getByDisplayValue, queryByText } = render(
      <Provider store={mockStore}>
        <TokenGroupHeading
          id="1"
          label="color"
          path="color.slate"
          type="color"
          showNewForm={mockShowNewForm}
        />
      </Provider>,
    );

    await fireEvent.contextMenu(getByText('color'));
    await fireEvent.click(getByText('rename'));

    const input = getByDisplayValue('color.slate');
    fireEvent.change(input, { target: { value: 'color.zinc' } });
    fireEvent.click(getByText('change'));

    await waitFor(() => {
      expect(mockRenameGroup).toHaveBeenCalledWith('color.slate', 'color.zinc', 'color');
      expect(mockRemapTokensInGroup).toHaveBeenCalledWith({
        oldGroupName: 'color.slate.',
        newGroupName: 'color.zinc.',
        type: 'color',
        tokensToRename: [],
      });
      expect(queryByText('rename color.slate')).not.toBeInTheDocument();
    });
  });

  it('should open and close generate documentation modal from context menu', async () => {
    const { getByText, queryByText } = render(<TokenGroupHeading
      id="1"
      label="color"
      path="color.slate"
      type="color"
      showNewForm={mockShowNewForm}
    />);

    await fireEvent.contextMenu(getByText('color'));
    await fireEvent.click(getByText('generateDocumentation'));

    expect(getByText('upgradeToPro')).toBeInTheDocument();

    await fireEvent.click(getByText('Cancel'));
    expect(queryByText('upgradeToPro')).not.toBeInTheDocument();
  });
});
