import React from 'react';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../../../../tests/config/setupTest';
import ExportModal from './ExportModal';
import { useStudioExportUrl } from '../ExportToCode/useStudioExportUrl';

jest.mock('../ExportToCode/useStudioExportUrl');
jest.mock('@/utils/analytics', () => ({ track: jest.fn() }));
const mockUrl = useStudioExportUrl as jest.Mock;

describe('ExportModal, Code tab', () => {
  const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
  afterEach(() => openSpy.mockClear());

  const openCodeTab = async () => {
    const onShowCodeSteps = jest.fn();
    render(<ExportModal onClose={jest.fn()} onShowCodeSteps={onShowCodeSteps} />);
    await userEvent.click(screen.getByTestId('export-mode-code'));
    await userEvent.click(screen.getByTestId('export-code-primary'));
    return onShowCodeSteps;
  };

  it('opens the steps when the file has no paid Studio project', async () => {
    mockUrl.mockReturnValue(null);
    expect(await openCodeTab()).toHaveBeenCalledTimes(1);
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('opens the exports of a paid synced project', async () => {
    mockUrl.mockReturnValue('https://studio/projects/1/exports');
    expect(await openCodeTab()).not.toHaveBeenCalled();
    expect(openSpy).toHaveBeenCalledWith('https://studio/projects/1/exports', '_blank');
  });
});
