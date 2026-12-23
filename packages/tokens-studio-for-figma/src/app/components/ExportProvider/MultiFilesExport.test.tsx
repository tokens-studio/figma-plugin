import React from 'react';
import { Provider } from 'react-redux';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { TokenTypes } from '@/constants/TokenTypes';
import {
  render, fireEvent, createMockStore, waitFor,
} from '../../../../tests/config/setupTest';
import MultiFilesExport from './MultiFilesExport';

jest.mock('file-saver', () => ({ saveAs: jest.fn() }));

describe('MultiFilesExport', () => {
  it('exports one file per set, themes and metadata, without token ids', async () => {
    const onClose = jest.fn();
    const addFile = jest.spyOn(JSZip.prototype, 'file');
    const mockStore = createMockStore({
      tokenState: {
        themes: [{ id: 'light', name: 'Light', selectedTokenSets: {} }],
        tokens: {
          global: [{
            name: 'white', value: '#ffffff', type: TokenTypes.COLOR, $extensions: { id: 'studio-1', 'studio.tokens': { id: 'generated' } },
          }],
          empty: [],
        },
      },
    });
    const result = render(
      <Provider store={mockStore}>
        <MultiFilesExport onClose={onClose} />
      </Provider>,
    );

    fireEvent.click(result.getByRole('button', { name: 'Export' }));

    const files = Object.fromEntries(addFile.mock.calls.map(([name, content]: any[]) => [name, JSON.parse(content)]));
    expect(files).toEqual({
      'global.json': { white: { $value: '#ffffff', $type: 'color' } },
      'empty.json': {},
      '$themes.json': [{ id: 'light', name: 'Light', selectedTokenSets: {} }],
      '$metadata.json': { tokenSetOrder: ['global', 'empty'] },
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(saveAs).toHaveBeenCalledWith(expect.anything(), 'tokens.zip'));
  });
});
