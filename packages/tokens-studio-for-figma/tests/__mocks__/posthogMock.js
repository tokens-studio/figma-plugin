export const mockInit = jest.fn();
export const mockIdentify = jest.fn();
export const mockTrack = jest.fn();
export const mockPeopleSet = jest.fn();

jest.mock('posthog-js', () => ({
  init: mockInit,
  identify: mockIdentify,
  capture: mockTrack,
  setPersonProperties: mockPeopleSet,
}));
