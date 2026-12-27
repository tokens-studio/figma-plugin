import React from 'react';
import { Provider } from 'react-redux';
import { fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMockStore, render } from '../../tests/config/setupTest';
import GitForm from '@/app/components/StorageItemForm/GitForm';
import ADOForm from '@/app/components/StorageItemForm/ADOForm';
import BitbucketForm from '@/app/components/StorageItemForm/BitbucketForm';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { TokenFormatOptions } from '@/core/formats/keys';
import RemConfiguration from '@/app/components/RemConfiguration';
import { ConvertToDTCGModal } from '@/app/components/ConvertToDTCGModal';
import Tokens from '@/app/components/Tokens';

it('requires a file path for Azure DevOps and Bitbucket and allows a GitLab project root', () => {
  const change = jest.fn();
  const base = {
    name: 'Team', secret: 'example', id: 'group/repo', filePath: '', branch: 'main', internalId: 'test',
  };
  const git = render(<GitForm values={{ ...base, provider: StorageProviderType.GITLAB }} onChange={change} />);
  expect(git.container.querySelector('[name="filePath"]')).not.toBeRequired();
  expect(git.container.querySelector('[name="secret"]')).toHaveAttribute('type', 'password');
  git.unmount();
  const azure = render(<ADOForm values={{ ...base, provider: StorageProviderType.ADO, baseUrl: 'https://dev.azure.com/team' }} onChange={change} />);
  expect(azure.container.querySelector('[name="filePath"]')).toBeRequired();
  azure.unmount();
  const bitbucket = render(<BitbucketForm values={{ ...base, provider: StorageProviderType.BITBUCKET }} onChange={change} />);
  expect(bitbucket.container.querySelector('[name="filePath"]')).toBeRequired();
});

it('opens the editor for the resolved base font size', async () => {
  const view = render(<RemConfiguration />);
  await userEvent.click(view.getByRole('button', { name: /change/i }));
  expect(view.getByRole('dialog')).toBeInTheDocument();
});

it('switches the active tokens view to the JSON editor', async () => {
  const store = createMockStore({});
  const view = render(<Provider store={store}><Tokens isActive /></Provider>);
  await userEvent.click(view.getByLabelText('JSON'));
  expect(store.getState().uiState.activeTokensTab).toBe('json');
});

it('converts an existing legacy project locally and dismisses the modal', () => {
  const store = createMockStore({ uiState: { showConvertTokenFormatModal: true }, tokenState: { tokenFormat: TokenFormatOptions.Legacy } });
  const view = render(<Provider store={store}><ConvertToDTCGModal /></Provider>);
  fireEvent.click(view.getByRole('button', { name: /convert/i }));
  expect(store.getState().tokenState.tokenFormat).toBe(TokenFormatOptions.DTCG);
  expect(store.getState().uiState.showConvertTokenFormatModal).toBe(false);
});
