import { UpdateMode } from '@/constants/UpdateMode';
import { sendSelectionChange } from '../sendSelectionChange';
import store from '../store';
import { defaultNodeManager } from '../NodeManager';
import * as pluginData from '../pluginData';
import * as notifiers from '../notifiers';

describe('sendSelectionChange', () => {
  const originalInspectDeep = store.inspectDeep;
  const originalShouldSendSelectionValues = store.shouldSendSelectionValues;
  const originalSelection = figma.currentPage.selection;
  const originalSkipInvisible = figma.skipInvisibleInstanceChildren;

  let findBaseNodesWithDataSpy: jest.SpyInstance;
  let sendPluginValuesSpy: jest.SpyInstance;
  let notifyNoSelectionSpy: jest.SpyInstance;

  beforeEach(() => {
    findBaseNodesWithDataSpy = jest.spyOn(defaultNodeManager, 'findBaseNodesWithData');
    sendPluginValuesSpy = jest.spyOn(pluginData, 'sendPluginValues');
    notifyNoSelectionSpy = jest.spyOn(notifiers, 'notifyNoSelection').mockImplementation(() => {});
    figma.skipInvisibleInstanceChildren = false;
  });

  afterEach(() => {
    store.inspectDeep = originalInspectDeep;
    store.shouldSendSelectionValues = originalShouldSendSelectionValues;
    figma.currentPage.selection = originalSelection;
    figma.skipInvisibleInstanceChildren = originalSkipInvisible;
    jest.restoreAllMocks();
  });

  it('uses deep selection scan without mutating skipInvisibleInstanceChildren when inspectDeep and shouldSendSelectionValues are true', async () => {
    store.inspectDeep = true;
    store.shouldSendSelectionValues = true;
    const mockNode = { id: '1:1', name: 'Rect' } as unknown as SceneNode;
    figma.currentPage.selection = [mockNode];

    let skipValueDuringScan = true;
    const foundNodes = [{ node: mockNode, tokens: { fill: 'color.primary' } }];
    findBaseNodesWithDataSpy.mockImplementation(async () => {
      skipValueDuringScan = figma.skipInvisibleInstanceChildren;
      return foundNodes;
    });
    const expectedResult = { selectionValues: [], mainNodeSelectionValues: [], selectedNodes: 1 };
    sendPluginValuesSpy.mockResolvedValue(expectedResult);

    const result = await sendSelectionChange();

    expect(skipValueDuringScan).toBe(false);
    expect(figma.skipInvisibleInstanceChildren).toBe(false);
    expect(findBaseNodesWithDataSpy).toHaveBeenCalledWith({
      updateMode: UpdateMode.SELECTION,
      nodesWithoutPluginData: true,
    });
    expect(sendPluginValuesSpy).toHaveBeenCalledWith({
      nodes: foundNodes,
      shouldSendSelectionValues: true,
    });
    expect(notifyNoSelectionSpy).not.toHaveBeenCalled();
    expect(result).toBe(expectedResult);
  });

  it('uses shallow selection scan when inspectDeep is false', async () => {
    store.inspectDeep = false;
    store.shouldSendSelectionValues = true;
    const mockNode = { id: '1:2', name: 'Frame' } as unknown as SceneNode;
    figma.currentPage.selection = [mockNode];

    const foundNodes = [{ node: mockNode, tokens: {} }];
    findBaseNodesWithDataSpy.mockResolvedValue(foundNodes);
    const expectedResult = { selectionValues: [], mainNodeSelectionValues: [], selectedNodes: 1 };
    sendPluginValuesSpy.mockResolvedValue(expectedResult);

    const result = await sendSelectionChange();

    expect(findBaseNodesWithDataSpy).toHaveBeenCalledWith({
      nodes: [mockNode],
      nodesWithoutPluginData: false,
    });
    expect(sendPluginValuesSpy).toHaveBeenCalledWith({
      nodes: foundNodes,
      shouldSendSelectionValues: true,
    });
    expect(result).toBe(expectedResult);
  });

  it('notifies no selection and returns null when currentPage.selection is empty', async () => {
    store.inspectDeep = true;
    store.shouldSendSelectionValues = false;
    figma.currentPage.selection = [];
    findBaseNodesWithDataSpy.mockResolvedValue([]);

    const result = await sendSelectionChange();

    expect(findBaseNodesWithDataSpy).toHaveBeenCalledWith({
      nodes: [],
      nodesWithoutPluginData: false,
    });
    expect(notifyNoSelectionSpy).toHaveBeenCalledTimes(1);
    expect(sendPluginValuesSpy).not.toHaveBeenCalled();
    expect(result).toBeNull();
  });
});
