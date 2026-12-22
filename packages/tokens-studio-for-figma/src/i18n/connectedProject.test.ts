import { resources } from '@/i18n';

describe('the label for a connected project without a known name', () => {
  it.each(['en', 'es', 'fr', 'hi', 'nl', 'zh'])('ships in %s', (lng) => {
    expect((resources as any)[lng].storage.connectedProject).toEqual(expect.any(String));
  });

  it('reads "Connected project" in English', () => {
    expect((resources as any).en.storage.connectedProject).toBe('Connected project');
  });
});
