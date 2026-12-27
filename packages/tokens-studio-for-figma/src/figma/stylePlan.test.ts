import { planStyles, reconcileStyles } from './stylePlan';

const options = { shouldCreate: true, shouldRename: true };
const primary = { name: 'brand.primary', path: 'brand/primary', styleId: 'linked' };

it('previews links by ID ahead of name matches without changing styles or tokens', () => {
  const styles = [
    Object.freeze({ id: 'existing', name: primary.path }),
    Object.freeze({ id: 'linked', name: 'old' }),
  ];
  const tokens = [Object.freeze(primary)];
  expect(planStyles(tokens, styles, options)).toEqual([{
    action: 'rename', styleId: 'linked', path: primary.path, tokens: [primary.name],
  }]);
  expect(planStyles(tokens, styles)).toEqual([{
    action: 'update', styleId: 'linked', path: 'old', tokens: [primary.name],
  }]);
});

it('recovers stale IDs by trimmed path and skips unknown styles when creation is disabled', () => {
  const styles = [{ id: 'replacement', name: ' brand / primary ' }];
  const missing = { name: 'other', path: 'other', styleId: '' };
  expect(planStyles([primary, missing], styles)).toEqual([
    {
      action: 'update', styleId: 'replacement', path: styles[0].name, tokens: [primary.name],
    },
    { action: 'skip', path: 'other', tokens: ['other'] },
  ]);
});

it('reserves an ID-linked rename destination before planning path-only tokens', () => {
  const alias = { ...primary, name: 'alias', styleId: '' };
  expect(planStyles([alias, primary], [{ id: 'linked', name: 'old' }], options)).toEqual([{
    action: 'rename', styleId: 'linked', path: primary.path, tokens: ['alias', primary.name],
  }]);
});

it('creates a shared destination once, applies each token in order and reuses it on subsequent exports', async () => {
  const styles: { id: string; name: string }[] = [];
  const tokens = [primary, { ...primary, name: 'theme.primary', styleId: '' }];
  const create = jest.fn(() => {
    const style = { id: 'new', name: '' };
    styles.push(style);
    return style;
  });
  const calls: string[] = [];
  const write = async (_style: { id: string }, name: string) => {
    calls.push(`start ${name}`);
    await Promise.resolve();
    calls.push(`end ${name}`);
  };
  const expected = { 'brand.primary': 'new', 'theme.primary': 'new' };
  const run = () => reconcileStyles(tokens, styles, { ...options, create, write });

  expect(await run()).toEqual(expected);
  expect(calls).toEqual(['start brand.primary', 'end brand.primary', 'start theme.primary', 'end theme.primary']);
  expect(await run()).toEqual(expected);
  expect(create).toHaveBeenCalledTimes(1);
  expect(styles).toEqual([{ id: 'new', name: primary.path }]);
});

it('reports token counts per batch including skipped and shared destinations', async () => {
  const tokens = Array.from({ length: 51 }, (_, index) => ({
    name: String(index), path: String(index), styleId: '',
  }));
  const onProgress = jest.fn();
  const write = jest.fn();
  const create = jest.fn();
  await reconcileStyles([...tokens, tokens[50]], [], { onProgress, write, create });
  expect(onProgress.mock.calls).toEqual([[50], [2]]);
  expect(create).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

it('keeps an unmatched token skipped during update-only exports even if a linked style will be renamed there', () => {
  const alias = { ...primary, name: 'alias', styleId: '' };
  const plan = planStyles([alias, primary], [{ id: 'linked', name: 'old' }], { shouldRename: true });
  expect(plan.map(({ action }) => action)).toEqual(['skip', 'rename']);
});
