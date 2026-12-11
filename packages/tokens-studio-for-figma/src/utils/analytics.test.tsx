import crypto from 'crypto';
import {
  track, identify, setUserData, initializeAnalytics,
} from './analytics';
import {
  mockTrack, mockInit, mockIdentify, mockPeopleSet,
} from '../../tests/__mocks__/posthogMock';
import pjs from '../../package.json';

const flushPromises = () => Promise.resolve().then(() => Promise.resolve());

describe('without posthog env', () => {
  it('should not track when posthog env isnt set', async () => {
    process.env.POSTHOG_KEY = '';

    initializeAnalytics();
    track('test', { data: 'foo' });
    identify({ userId: '123456', figmaId: 'figma-123' });
    setUserData({ likes: 'Apples' });
    await flushPromises();
    expect(mockInit).not.toHaveBeenCalled();
    expect(mockTrack).not.toHaveBeenCalled();
    expect(mockIdentify).not.toHaveBeenCalled();
    expect(mockPeopleSet).not.toHaveBeenCalled();
  });
});
describe('with posthog env', () => {
  const TEST_SECRET = 'test-secret-for-hashing';
  beforeAll(() => {
    process.env.POSTHOG_KEY = 'phc_test123';
    process.env.FIGMA_ID_HASH_SECRET = TEST_SECRET;
  });

  describe('track', () => {
    it('should track when called', async () => {
      track('test', { data: 'foo' });
      await flushPromises();
      expect(mockTrack).toHaveBeenCalledWith('test', expect.objectContaining({ data: 'foo', source: 'figma-plugin' }));
    });
  });
  describe('identify', () => {
    it('should identify user', async () => {
      const expectedFigmaHash = crypto.createHmac('sha256', TEST_SECRET).update('figma-123').digest('hex');
      const expectedUserIdHash = crypto.createHmac('sha256', TEST_SECRET).update('123456').digest('hex');

      identify({ userId: '123456', figmaId: 'figma-123' });
      await flushPromises();
      expect(mockIdentify).toHaveBeenCalledWith(expectedFigmaHash, {
        USER_ID: expectedUserIdHash,
        FIGMA_USER_ID: expectedFigmaHash,
        version: pjs.version,
      });
    });
  });
  describe('setUserData', () => {
    it('should append user data', async () => {
      setUserData({ likes: 'Apples' });
      await flushPromises();
      expect(mockPeopleSet).toHaveBeenCalledWith({ likes: 'Apples' });
    });
  });
  describe('initializeAnalytics', () => {
    it('should initialize posthog', async () => {
      initializeAnalytics();
      await flushPromises();
      expect(mockInit).toHaveBeenCalled();
    });
  });
});
