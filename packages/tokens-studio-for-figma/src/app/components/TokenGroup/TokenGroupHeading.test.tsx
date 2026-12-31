import React from 'react';
import {
  fireEvent, render,
} from '../../../../tests/config/setupTest';
import { TokenGroupHeading } from './TokenGroupHeading';

// The package also loads Cypress's global Chai assertions.
declare const expect: jest.Expect;

const mockShowNewForm = jest.fn();

describe('TokenGroupHeading', () => {
  it('toggles the group from the entire disclosure button', async () => {
    const { getByTestId } = render(<TokenGroupHeading
      id="1"
      label="color"
      path="color.slate"
      type="color"
      showNewForm={mockShowNewForm}
    />);
    const toggle = getByTestId('tokenlisting-group-color.slate');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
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
