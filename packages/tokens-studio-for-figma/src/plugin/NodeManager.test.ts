import { NodeManager } from './NodeManager';
import { defaultWorker } from './Worker';

function createNodes(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `1:${index}`,
    getSharedPluginDataKeys: () => ['fill'],
    getSharedPluginData: () => `"color.${index}"`,
  })) as unknown as BaseNode[];
}

describe('NodeManager', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns every node with its tokens, in order', async () => {
    const nodes = createNodes(500);
    const result = await new NodeManager().findBaseNodesWithData({ nodes });

    expect(result).toEqual(nodes.map((node, index) => ({
      id: node.id, node, tokens: { fill: `color.${index}` },
    })));
  });

  it('returns nothing for an empty scan', async () => {
    expect(await new NodeManager().findBaseNodesWithData({ nodes: [] })).toEqual([]);
  });

  it('reads many nodes per worker job', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(0);
    const schedule = jest.spyOn(defaultWorker, 'schedule');
    await new NodeManager().findBaseNodesWithData({ nodes: createNodes(500) });

    expect(schedule).toHaveBeenCalledTimes(1);
  });

  it('yields to the worker when the time budget is used up', async () => {
    let now = 0;
    jest.spyOn(Date, 'now').mockImplementation(() => {
      now += 100;
      return now;
    });
    const schedule = jest.spyOn(defaultWorker, 'schedule');
    const result = await new NodeManager().findBaseNodesWithData({ nodes: createNodes(5) });

    expect(result).toHaveLength(5);
    expect(schedule).toHaveBeenCalledTimes(5);
  });

  it('stops reading nodes when the operation is canceled', async () => {
    const nodes = createNodes(5);
    const read = jest.fn(() => []);
    nodes.forEach((node) => { node.getSharedPluginDataKeys = read; });
    const scan = new NodeManager().findBaseNodesWithData({ nodes });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    defaultWorker.cancel();

    expect(await scan).toEqual([]);
    expect(read).not.toHaveBeenCalled();
  });
});
