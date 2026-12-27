import { createMockStore } from '../../../../tests/config/setupTest';
import { mockGetLocalPaintStyles, mockGetLocalTextStyles, mockGetLocalEffectStyles } from '../../../../tests/__mocks__/figmaMock';
import { removeStylesWithoutConnection } from '../removeStylesWithoutConnection';
import { AsyncMessageTypes, CreateStylesAsyncMessage } from '@/types/AsyncMessages';
import { cancelOperation } from '../cancelOperation';
import { createStyles } from '../createStyles';
import { CanceledError, exportCheckpoint } from '../../CanceledError';
import { defaultWorker, variableWorker } from '../../Worker';
import { getThemeReferences } from '../getThemeReferences';

jest.mock('../getThemeReferences', () => ({ getThemeReferences: jest.fn() }));

it('cancels both queues and stops an export before cleanup', async () => {
  const checkActive = exportCheckpoint();
  const pending = [defaultWorker, variableWorker].map((worker) => worker.schedule(async () => true));
  const result = Promise.allSettled(pending);
  await cancelOperation({ type: AsyncMessageTypes.CANCEL_OPERATION });
  expect(checkActive).toThrow(CanceledError);
  expect((await result).map(({ status }) => status)).toEqual(['rejected', 'rejected']);
});

it('propagates cancellation and reports an incomplete mapping on a failed style read', async () => {
  const request: CreateStylesAsyncMessage = {
    type: AsyncMessageTypes.CREATE_STYLES, settings: createMockStore({}).getState().settings, tokens: [], sourceTokens: [],
  };
  const read = getThemeReferences as jest.MockedFunction<typeof getThemeReferences>;
  read.mockRejectedValueOnce(new CanceledError()).mockRejectedValueOnce(new Error('Read failed'));
  await expect(createStyles(request)).rejects.toBeInstanceOf(CanceledError);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(createStyles(request)).resolves.toEqual({ styleIds: {} });
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});

it('protects links from multiple themes and reports partial cleanup if a removal fails', async () => {
  const remove = jest.fn();
  const linked = jest.fn();
  mockGetLocalPaintStyles.mockResolvedValueOnce([{ id: 'light', remove: linked }, { id: 'stale', remove }]);
  mockGetLocalTextStyles.mockResolvedValueOnce([{ id: 'dark', remove: linked }]);
  mockGetLocalEffectStyles.mockResolvedValueOnce([{ id: 'locked', remove: () => { throw new Error('Locked'); } }]);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const result = await removeStylesWithoutConnection({
    type: AsyncMessageTypes.REMOVE_STYLES_WITHOUT_CONNECTION, usedStyleIds: ['light', 'dark'],
  });
  expect(result.countOfRemovedStyles).toBe(1);
  expect(remove).toHaveBeenCalledTimes(1);
  expect(linked).not.toHaveBeenCalled();
  log.mockRestore();
});
