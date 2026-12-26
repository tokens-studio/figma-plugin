import React from 'react';
import { fireEvent } from '@testing-library/react';
import { render } from '../../../../tests/config/setupTest';
import { UndoableEnhancerState as history } from '@/app/enhancers/undoableEnhancer/UndoableEnhancerState';
import { NavbarUndoButton } from './NavbarUndoButton';

it('offers redo after undo and restores the original action', () => {
  const replay = jest.fn(() => true);
  history.clear();
  history.push({ label: 'Edit token', changes: [], replay });
  const result = render(<NavbarUndoButton />);
  fireEvent.click(result.getByRole('button', { name: 'Undo Edit token' }));
  expect(result.queryByRole('button', { name: 'Undo Edit token' })).toBeNull();
  fireEvent.click(result.getByRole('button', { name: 'Redo Edit token' }));
  expect(result.getByRole('button', { name: 'Undo Edit token' })).toBeTruthy();
  expect(replay).toHaveBeenCalledTimes(2);
  result.unmount();
  history.clear();
});
