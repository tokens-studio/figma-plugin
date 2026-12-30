import { UpdateMode } from '@/constants/UpdateMode';
import { BackgroundJobs } from '@/constants/BackgroundJobs';
import { MessageFromPluginTypes } from '@/types/messages';
import { NodeManager } from './NodeManager';
import { tokensSharedDataHandler } from './SharedDataHandler';
import * as notifiers from './notifiers';

describe('NodeManager', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('continues scanning and returns all remaining nodes when one node pluginData read throws', async () => {
    const postToUISpy = jest.spyOn(notifiers, 'postToUI').mockImplementation(() => {});
    const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    const node1 = { id: '1:1', name: 'Rect 1', type: 'RECTANGLE' } as unknown as BaseNode;
    const failingNode = { id: '1:2', name: 'Removed Layer', type: 'RECTANGLE' } as unknown as BaseNode;
    const node3 = { id: '1:3', name: 'Rect 3', type: 'RECTANGLE' } as unknown as BaseNode;
    const node4 = { id: '1:4', name: 'Rect 4', type: 'RECTANGLE' } as unknown as BaseNode;

    jest.spyOn(tokensSharedDataHandler, 'getAll').mockImplementation(async (node) => {
      if (node.id === '1:2') {
        throw new Error('The node with id 1:2 does not exist');
      }
      return { fill: `color.${node.id}` };
    });

    const manager = new NodeManager();
    const result = await manager.findBaseNodesWithData({
      nodes: [node1, failingNode, node3, node4],
    });

    expect(result.map((entry) => entry.id)).toEqual(['1:1', '1:3', '1:4']);
    expect(result[0].tokens).toEqual({ fill: 'color.1:1' });
    expect(result[1].tokens).toEqual({ fill: 'color.1:3' });
    expect(result[2].tokens).toEqual({ fill: 'color.1:4' });
    expect(consoleLogSpy).toHaveBeenCalledWith(
      'Error reading plugin data for node',
      expect.any(Error),
    );
    expect(postToUISpy).toHaveBeenCalledWith({
      type: MessageFromPluginTypes.COMPLETE_JOB,
      name: BackgroundJobs.NODEMANAGER_FINDNODESWITHDATA,
    });
  });

  it('returns node and tokens from getNode and returns null when node is missing', async () => {
    const mockNode = { id: '2:1', name: 'Frame', type: 'FRAME' } as unknown as BaseNode;
    (figma.getNodeById as jest.Mock).mockImplementation((id: string) => (id === '2:1' ? mockNode : null));
    jest.spyOn(tokensSharedDataHandler, 'getAll').mockResolvedValue({ spacing: 'spacing.sm' });

    const manager = new NodeManager();
    expect(await manager.getNode('2:1')).toEqual({
      id: '2:1',
      node: mockNode,
      tokens: { spacing: 'spacing.sm' },
    });
    expect(await manager.getNode('missing')).toBeNull();
  });

  it('supports PAGE, SELECTION, and DOCUMENT update modes', async () => {
    jest.spyOn(notifiers, 'postToUI').mockImplementation(() => {});
    jest.spyOn(tokensSharedDataHandler, 'getAll').mockResolvedValue({});

    const node = {
      id: '3:1',
      name: 'Node',
      type: 'RECTANGLE',
      getSharedPluginDataKeys: jest.fn(() => ['fill']),
    } as unknown as SceneNode;

    const originalSelection = figma.currentPage.selection;
    const originalCurrentPageChildren = (figma.currentPage as any).children;
    const originalCurrentPageFindAllWithCriteria = (figma.currentPage as any).findAllWithCriteria;
    const originalRootChildren = (figma.root as any).children;
    const originalRootFindAllWithCriteria = (figma.root as any).findAllWithCriteria;

    figma.currentPage.selection = [node];
    (figma.currentPage as any).children = [node];
    (figma.currentPage as any).findAllWithCriteria = jest.fn(() => [node]);
    (figma.root as any).children = [figma.currentPage];
    (figma.root as any).findAllWithCriteria = jest.fn(() => [node]);

    try {
      const manager = new NodeManager();
      const selectionResult = await manager.findBaseNodesWithData({ updateMode: UpdateMode.SELECTION });
      const pageResult = await manager.findBaseNodesWithData({ updateMode: UpdateMode.PAGE });
      const documentResult = await manager.findBaseNodesWithData({ updateMode: UpdateMode.DOCUMENT });

      expect(selectionResult.map((n) => n.id)).toContain('3:1');
      expect(pageResult.map((n) => n.id)).toContain('3:1');
      expect(documentResult.map((n) => n.id)).toContain('3:1');
    } finally {
      figma.currentPage.selection = originalSelection;
      (figma.currentPage as any).children = originalCurrentPageChildren;
      (figma.currentPage as any).findAllWithCriteria = originalCurrentPageFindAllWithCriteria;
      (figma.root as any).children = originalRootChildren;
      (figma.root as any).findAllWithCriteria = originalRootFindAllWithCriteria;
    }
  });
});
