import { clearStyleImportCache, trySetStyleId } from '../trySetStyleId';
import { mockGetStyleById, mockImportStyleByKeyAsync } from '../../../tests/__mocks__/figmaMock';
import { defaultTokenValueRetriever } from '@/plugin/TokenValueRetriever';
import { ApplyVariablesStylesOrRawValues } from '@/constants/ApplyVariablesStyleOrder';

describe('trySetStyleId', () => {
  beforeEach(() => {
    clearStyleImportCache();
    mockImportStyleByKeyAsync.mockImplementation(() => Promise.reject());
    defaultTokenValueRetriever.applyVariablesStylesOrRawValue = ApplyVariablesStylesOrRawValues.VARIABLES_STYLES;
  });

  it('should try to set a local fill style', async () => {
    mockGetStyleById.mockImplementationOnce(() => ({ id: 'S:1234,' }));
    const node = { fillStyleId: '' } as unknown as RectangleNode;
    expect(await trySetStyleId(node, 'fill', 'S:1234,')).toBe(true);
    expect(node.fillStyleId).toEqual('S:1234,');
  });

  it('should try to set a local stroke style', async () => {
    mockGetStyleById.mockImplementationOnce(() => ({ id: 'S:1234,' }));
    const node = { strokeStyleId: '' } as unknown as RectangleNode;
    expect(await trySetStyleId(node, 'stroke', 'S:1234,')).toBe(true);
    expect(node.strokeStyleId).toEqual('S:1234,');
  });

  it('should try to set a local text style', async () => {
    mockGetStyleById.mockImplementationOnce(() => ({ id: 'S:1234,' }));
    const node = { textStyleId: '' } as unknown as TextNode;
    expect(await trySetStyleId(node, 'text', 'S:1234,')).toBe(true);
    expect(node.textStyleId).toEqual('S:1234,');
  });

  it('should try to set a local effect style', async () => {
    mockGetStyleById.mockImplementationOnce(() => ({ id: 'S:1234,' }));
    const node = { effectStyleId: '' } as unknown as RectangleNode;
    expect(await trySetStyleId(node, 'effect', 'S:1234,')).toBe(true);
    expect(node.effectStyleId).toEqual('S:1234,');
  });

  it('should try to set a remote fill style', async () => {
    mockGetStyleById.mockImplementationOnce(() => null);
    mockImportStyleByKeyAsync.mockImplementation(() => (
      Promise.resolve({
        id: 'S:1234,1:1',
      })
    ));

    const node = { fillStyleId: '' } as unknown as RectangleNode;
    expect(await trySetStyleId(node, 'fill', 'S:1234,')).toBe(true);
    expect(mockImportStyleByKeyAsync).toBeCalledWith('1234');
    expect(node.fillStyleId).toEqual('S:1234,1:1');
  });

  it('should try to set a remote stroke style', async () => {
    mockGetStyleById.mockImplementationOnce(() => null);
    mockImportStyleByKeyAsync.mockImplementation(() => (
      Promise.resolve({
        id: 'S:1234,1:1',
      })
    ));

    const node = { strokeStyleId: '' } as unknown as RectangleNode;
    expect(await trySetStyleId(node, 'stroke', 'S:1234,')).toBe(true);
    expect(mockImportStyleByKeyAsync).toBeCalledWith('1234');
    expect(node.strokeStyleId).toEqual('S:1234,1:1');
  });

  it('should try to set a remote text style', async () => {
    mockGetStyleById.mockImplementationOnce(() => null);
    mockImportStyleByKeyAsync.mockImplementation(() => (
      Promise.resolve({
        id: 'S:1234,1:1',
      })
    ));

    const node = { textStyleId: '' } as unknown as TextNode;
    expect(await trySetStyleId(node, 'text', 'S:1234,')).toBe(true);
    expect(mockImportStyleByKeyAsync).toBeCalledWith('1234');
    expect(node.textStyleId).toEqual('S:1234,1:1');
  });

  it('should try to set a remote effect style', async () => {
    mockGetStyleById.mockImplementationOnce(() => null);
    mockImportStyleByKeyAsync.mockImplementation(() => (
      Promise.resolve({
        id: 'S:1234,1:1',
      })
    ));

    const node = { effectStyleId: '' } as unknown as RectangleNode;
    expect(await trySetStyleId(node, 'effect', 'S:1234,')).toBe(true);
    expect(mockImportStyleByKeyAsync).toBeCalledWith('1234');
    expect(node.effectStyleId).toEqual('S:1234,1:1');
  });

  it('should try to set the local style if the style match is invalid', async () => {
    mockGetStyleById.mockImplementationOnce(() => ({ id: 'S:1234,' }));
    const node = { effectStyleId: '' } as unknown as RectangleNode;
    expect(await trySetStyleId(node, 'effect', 'S:1234')).toBe(true);
    expect(mockImportStyleByKeyAsync).toBeCalledTimes(0);
    expect(node.effectStyleId).toEqual('S:1234,');
  });

  it('should not do anything for invalid parameters', async () => {
    const node = { } as unknown as TextNode;
    expect(await trySetStyleId(node, 'effect', 'S:1234,')).toBe(false);
  });

  it('should try to set a remote fill style but receive a local one', async () => {
    mockGetStyleById.mockImplementationOnce(() => ({ id: 'S:1234,' }));

    const node = new Proxy(
      { fillStyleId: '' } as unknown as RectangleNode,
      {
        set(target, property, value) {
          return Reflect.set(target, property, value.replace(/\d:\d$/, ''));
        },
      },
    );
    expect(await trySetStyleId(node, 'fill', 'S:1234,')).toBe(true);
    expect(node.fillStyleId).toEqual('S:1234,');
  });

  it('should try to set a remote stroke style but receive a local one', async () => {
    mockGetStyleById.mockImplementationOnce(() => ({ id: 'S:1234,' }));

    const node = new Proxy(
      { strokeStyleId: '' } as unknown as RectangleNode,
      {
        set(target, property, value) {
          return Reflect.set(target, property, value.replace(/\d:\d$/, ''));
        },
      },
    );
    expect(await trySetStyleId(node, 'stroke', 'S:1234,')).toBe(true);
    expect(node.strokeStyleId).toEqual('S:1234,');
  });

  it('should try to set a remote effect style but receive a local one', async () => {
    mockGetStyleById.mockImplementationOnce(() => ({ id: 'S:1234,' }));

    const node = new Proxy(
      { effectStyleId: '' } as unknown as RectangleNode,
      {
        set(target, property, value) {
          return Reflect.set(target, property, value.replace(/\d:\d$/, ''));
        },
      },
    );
    expect(await trySetStyleId(node, 'effect', 'S:1234,')).toBe(true);
    expect(node.effectStyleId).toEqual('S:1234,');
  });

  it('should try to set a remote text style but receive a local one', async () => {
    mockGetStyleById.mockImplementationOnce(() => ({ id: 'S:1234,' }));

    const node = new Proxy(
      { textStyleId: '' } as unknown as TextNode,
      {
        set(target, property, value) {
          return Reflect.set(target, property, value.replace(/\d:\d$/, ''));
        },
      },
    );
    expect(await trySetStyleId(node, 'text', 'S:1234,')).toBe(true);
    expect(node.textStyleId).toEqual('S:1234,');
  });

  it('deduplicates concurrent in-flight importStyleByKeyAsync calls and caches positive imports', async () => {
    mockGetStyleById.mockReturnValue(null);
    let resolveImport!: (val: { id: string }) => void;
    mockImportStyleByKeyAsync.mockImplementation(
      () => new Promise((resolve) => {
        resolveImport = resolve;
      }),
    );

    const node1 = { fillStyleId: '' } as unknown as RectangleNode;
    const node2 = { fillStyleId: '' } as unknown as RectangleNode;

    const pending = Promise.all([
      trySetStyleId(node1, 'fill', 'S:remote1,'),
      trySetStyleId(node2, 'fill', 'S:remote1,'),
    ]);

    expect(mockImportStyleByKeyAsync).toHaveBeenCalledTimes(1);
    expect(mockImportStyleByKeyAsync).toHaveBeenCalledWith('remote1');

    resolveImport({ id: 'S:remote1,2:1' });
    expect(await pending).toEqual([true, true]);
    expect(node1.fillStyleId).toEqual('S:remote1,2:1');
    expect(node2.fillStyleId).toEqual('S:remote1,2:1');

    // Subsequent call within same run hits cache without calling importStyleByKeyAsync again
    const node3 = { fillStyleId: '' } as unknown as RectangleNode;
    expect(await trySetStyleId(node3, 'fill', 'S:remote1,')).toBe(true);
    expect(mockImportStyleByKeyAsync).toHaveBeenCalledTimes(1);
    expect(node3.fillStyleId).toEqual('S:remote1,2:1');
  });

  it('retries transient remote style import failures and recovers on subsequent layers', async () => {
    mockGetStyleById.mockReturnValue(null);
    mockImportStyleByKeyAsync
      .mockRejectedValueOnce(new Error('transient network error'))
      .mockResolvedValueOnce({ id: 'S:flaky1,2:1' });

    const node1 = { fillStyleId: '' } as unknown as RectangleNode;
    const node2 = { fillStyleId: '' } as unknown as RectangleNode;
    const node3 = { fillStyleId: '' } as unknown as RectangleNode;

    expect(await trySetStyleId(node1, 'fill', 'S:flaky1,')).toBe(false);
    expect(await trySetStyleId(node2, 'fill', 'S:flaky1,')).toBe(true);
    expect(await trySetStyleId(node3, 'fill', 'S:flaky1,')).toBe(true);
    expect(node2.fillStyleId).toEqual('S:flaky1,2:1');
    expect(node3.fillStyleId).toEqual('S:flaky1,2:1');
    expect(mockImportStyleByKeyAsync).toHaveBeenCalledTimes(2);
  });

  it('negative-caches failed remote style imports after 3 attempts until cache is cleared', async () => {
    mockGetStyleById.mockReturnValue(null);
    mockImportStyleByKeyAsync.mockRejectedValue(new Error('Style not found'));

    const node1 = { fillStyleId: '' } as unknown as RectangleNode;
    const node2 = { fillStyleId: '' } as unknown as RectangleNode;

    expect(await trySetStyleId(node1, 'fill', 'S:missing1,')).toBe(false);
    expect(await trySetStyleId(node2, 'fill', 'S:missing1,')).toBe(false);
    expect(await trySetStyleId(node2, 'fill', 'S:missing1,')).toBe(false);
    expect(await trySetStyleId(node2, 'fill', 'S:missing1,')).toBe(false);
    expect(mockImportStyleByKeyAsync).toHaveBeenCalledTimes(3);

    clearStyleImportCache();
    expect(await trySetStyleId(node2, 'fill', 'S:missing1,')).toBe(false);
    expect(mockImportStyleByKeyAsync).toHaveBeenCalledTimes(4);
  });

  it('returns false without hanging when style is neither local nor a remote key', async () => {
    mockGetStyleById.mockReturnValue(null);
    const node = { fillStyleId: '' } as unknown as RectangleNode;

    expect(await trySetStyleId(node, 'fill', 'invalid-style-id')).toBe(false);
    expect(mockImportStyleByKeyAsync).not.toHaveBeenCalled();
  });
});
