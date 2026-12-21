import React from 'react';
import { fireEvent, render } from '../../../tests/config/setupTest';
import { useGenerateDocumentation } from './useGenerateDocumentation';
import { useIsProUser } from './useIsProUser';
import { track } from '@/utils/analytics';

jest.mock('./useIsProUser', () => ({
  useIsProUser: jest.fn(),
}));

jest.mock('@/utils/analytics', () => ({
  track: jest.fn(),
}));

jest.mock('../components/modals/LivingDocumentationModal', () => ({
  __esModule: true,
  default: ({
    isOpen,
    onClose,
    initialTokenSet,
    initialStartsWith,
  }: {
    isOpen: boolean;
    onClose: () => void;
    initialTokenSet?: string;
    initialStartsWith?: string;
  }) => (isOpen ? (
    <div data-testid="living-doc-modal">
      <span data-testid="doc-token-set">{initialTokenSet}</span>
      <span data-testid="doc-starts-with">{initialStartsWith}</span>
      <button type="button" onClick={onClose}>
        close-doc
      </button>
    </div>
  ) : null),
}));

jest.mock('../components/UpgradeToProModal', () => ({
  __esModule: true,
  default: ({
    isOpen,
    onClose,
    feature,
  }: {
    isOpen: boolean;
    onClose: () => void;
    feature: string;
  }) => (isOpen ? (
    <div data-testid="upgrade-pro-modal">
      <span data-testid="upgrade-feature">{feature}</span>
      <button type="button" onClick={onClose}>
        close-upgrade
      </button>
    </div>
  ) : null),
}));

function TestHarness({
  options,
}: {
  options: Parameters<typeof useGenerateDocumentation>[0];
}) {
  const { handleGenerateDocumentation, modals } = useGenerateDocumentation(options);

  return (
    <>
      <button type="button" onClick={handleGenerateDocumentation}>
        trigger
      </button>
      {modals}
    </>
  );
}

function DefaultOptionsHarness() {
  const { handleGenerateDocumentation, modals } = useGenerateDocumentation();

  return (
    <>
      <button type="button" onClick={handleGenerateDocumentation}>
        trigger
      </button>
      {modals}
    </>
  );
}

describe('useGenerateDocumentation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('opens LivingDocumentationModal, tracks source, and calls onClose for Pro users', () => {
    (useIsProUser as jest.Mock).mockReturnValue(true);
    const onClose = jest.fn();

    const { getByText, getByTestId, queryByTestId } = render(
      <TestHarness
        options={{
          initialTokenSet: 'global',
          initialStartsWith: 'color.slate',
          source: 'tokengroup-context-menu',
          onClose,
        }}
      />,
    );

    expect(queryByTestId('living-doc-modal')).not.toBeInTheDocument();

    fireEvent.click(getByText('trigger'));

    expect(getByTestId('living-doc-modal')).toBeInTheDocument();
    expect(getByTestId('doc-token-set')).toHaveTextContent('global');
    expect(getByTestId('doc-starts-with')).toHaveTextContent('color.slate');
    expect(track).toHaveBeenCalledWith('Generate Documentation Launched', {
      source: 'tokengroup-context-menu',
    });

    fireEvent.click(getByText('close-doc'));

    expect(queryByTestId('living-doc-modal')).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses default options when called without arguments', () => {
    (useIsProUser as jest.Mock).mockReturnValue(true);

    const { getByText, getByTestId } = render(<DefaultOptionsHarness />);

    fireEvent.click(getByText('trigger'));

    expect(getByTestId('living-doc-modal')).toBeInTheDocument();
    expect(track).toHaveBeenCalledWith('Generate Documentation Launched', {
      source: 'footer',
    });
  });

  it('opens UpgradeToProModal and invokes onClose for non-Pro users', () => {
    (useIsProUser as jest.Mock).mockReturnValue(false);
    const onClose = jest.fn();

    const { getByText, getByTestId, queryByTestId } = render(
      <TestHarness options={{ onClose }} />,
    );

    fireEvent.click(getByText('trigger'));

    expect(getByTestId('upgrade-pro-modal')).toBeInTheDocument();
    expect(getByTestId('upgrade-feature')).toHaveTextContent('documentation-feature');
    expect(track).not.toHaveBeenCalled();

    fireEvent.click(getByText('close-upgrade'));

    expect(queryByTestId('upgrade-pro-modal')).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
