import { TokenTypes } from '@/constants/TokenTypes';
import { BackgroundJobs } from '@/constants/BackgroundJobs';
import { MessageFromPluginTypes } from '@/types/messages';
import { mockFetch } from '../../tests/__mocks__/fetchMock';
import { defaultTokenValueRetriever } from './TokenValueRetriever';
import { NodeManagerNode } from './NodeManager';
import * as setValuesOnNodeModule from './setValuesOnNode';
import * as notifiers from './notifiers';
import { updateNodes } from './updateNodes';

describe('updateNodes', () => {
  beforeEach(() => {
    defaultTokenValueRetriever.initiate({
      tokens: [{
        name: 'color.primary',
        type: TokenTypes.COLOR,
        value: '#ff0000',
        rawValue: '#ff0000',
      }],
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    defaultTokenValueRetriever.clearCache();
  });

  it('awaits async setValuesOnNode completion before completing the job', async () => {
    const events: string[] = [];

    jest.spyOn(setValuesOnNodeModule, 'default').mockImplementation(async ({ node }) => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 15);
      });
      events.push(`applied:${node.id}`);
    });

    const postToUISpy = jest.spyOn(notifiers, 'postToUI').mockImplementation((msg) => {
      if (msg.type === MessageFromPluginTypes.COMPLETE_JOB) {
        events.push(`complete:${msg.name}`);
      }
    });

    const nodes: NodeManagerNode[] = [
      {
        id: '1:1',
        node: { id: '1:1', name: 'Rect 1', type: 'RECTANGLE' } as unknown as BaseNode,
        tokens: { fill: 'color.primary' },
      },
      {
        id: '1:2',
        node: { id: '1:2', name: 'Rect 2', type: 'RECTANGLE' } as unknown as BaseNode,
        tokens: { fill: 'color.primary' },
      },
    ];

    await updateNodes(nodes, '16');

    expect(events).toEqual([
      'applied:1:1',
      'applied:1:2',
      `complete:${BackgroundJobs.PLUGIN_UPDATENODES}`,
    ]);
    expect(postToUISpy).toHaveBeenCalledWith(expect.objectContaining({
      type: MessageFromPluginTypes.START_JOB,
    }));
    expect(postToUISpy).toHaveBeenCalledWith({
      type: MessageFromPluginTypes.COMPLETE_JOB,
      name: BackgroundJobs.PLUGIN_UPDATENODES,
    });
  });

  it('does not block updateNodes completion or subsequent swaps when an image asset fetch never settles', async () => {
    defaultTokenValueRetriever.initiate({
      tokens: [
        {
          name: 'assets.avatar',
          type: TokenTypes.ASSET,
          value: 'https://slow.example.com/avatar.png',
          rawValue: 'https://slow.example.com/avatar.png',
        },
        {
          name: 'radius.md',
          type: TokenTypes.BORDER_RADIUS,
          value: '12',
          rawValue: '12',
        },
      ],
    });

    mockFetch.mockImplementation(() => new Promise(() => {}));
    const events: string[] = [];
    jest.spyOn(notifiers, 'postToUI').mockImplementation((msg) => {
      if (msg.type === MessageFromPluginTypes.COMPLETE_JOB) {
        events.push(`complete:${msg.name}`);
      }
    });

    const node = {
      id: '2:1',
      name: 'Avatar Card',
      type: 'RECTANGLE',
      fills: [],
      cornerRadius: 0,
      getSharedPluginData: () => '',
      setSharedPluginData: () => undefined,
    } as unknown as RectangleNode;

    const nodes: NodeManagerNode[] = [
      {
        id: '2:1',
        node,
        tokens: {
          asset: 'assets.avatar',
          borderRadius: 'radius.md',
        },
      },
    ];

    await updateNodes(nodes, '16');
    events.push('after-update:swap-modes-or-styles');

    expect(mockFetch).toHaveBeenCalledWith('https://slow.example.com/avatar.png');
    expect(node.cornerRadius).toBe(12);
    expect(events).toEqual([
      `complete:${BackgroundJobs.PLUGIN_UPDATENODES}`,
      'after-update:swap-modes-or-styles',
    ]);
  });
});
