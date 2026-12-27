import { defaultTokenValueRetriever } from '@/plugin/TokenValueRetriever';
import { TokenTypes } from '@/constants/TokenTypes';
import { MessageFromPluginTypes } from '@/types/messages';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { SettingsState } from '@/app/store/models/settings';
import { applyBorderRadiusValuesOnNode } from '@/plugin/applyBorderRadiusValuesOnNode';
import { tryApplyTypographyCompositeVariable } from '@/plugin/tryApplyTypographyCompositeVariable';
import setValuesOnNode from '@/plugin/setValuesOnNode';
import updateColorStyles from '@/plugin/updateColorStyles';
import updateStyles from '@/plugin/updateStyles';
import { postToUI, notifyUI } from '@/plugin/notifiers';

jest.mock('@/plugin/tryApplyTypographyCompositeVariable', () => ({ tryApplyTypographyCompositeVariable: jest.fn() }));
jest.mock('@/plugin/notifiers', () => ({ postToUI: jest.fn(), notifyUI: jest.fn() }));
jest.mock('@/plugin/setColorValuesOnTarget', () => jest.fn());

it('skips missing asset, shadow, opacity and width destinations without changing the node', async () => {
  const node = Object.freeze({ type: 'GROUP' }) as GroupNode;
  const data = {
    asset: 'logo', opacity: 'dim', borderWidth: 'thin', boxShadow: 'low',
  };
  const values = {
    asset: 'url', opacity: '50%', borderWidth: '1', boxShadow: 'none-shadow',
  };
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  try {
    await setValuesOnNode({ node, data, values });
    expect(log).not.toHaveBeenCalledWith('Error setting data on node', expect.anything());
  } finally {
    log.mockRestore();
  }
});

it('does not attempt to write a read-only FigJam radius', async () => {
  const node = Object.freeze({ type: 'CONNECTOR', cornerRadius: 2 }) as ConnectorNode;
  await applyBorderRadiusValuesOnNode(node, { borderRadius: 'radius' }, { borderRadius: 10 }, '16');
  expect(node.cornerRadius).toBe(2);
});

it('keeps individual text references with or without braces when no typography style is linked', async () => {
  const node = { type: 'TEXT' } as TextNode;
  await setValuesOnNode({
    node, data: { fontFamilies: '{body}', fontSizes: 'small' }, values: { fontFamilies: 'Inter', fontSizes: '12' },
  });
  expect(tryApplyTypographyCompositeVariable).toHaveBeenCalledWith(expect.objectContaining({
    resolvedValue: expect.objectContaining({ fontFamily: '{body}', fontSize: '{small}' }),
  }));
});

it('reports a rejected node property and allows the caller to continue the batch', async () => {
  const error = new Error('Locked');
  const node = { type: 'FRAME', set opacity(_value: number) { throw error; } } as FrameNode;
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  try {
    await setValuesOnNode({ node, data: { opacity: 'dim' }, values: { opacity: '40%' } });
    expect(log).toHaveBeenCalledWith('Error setting data on node', error);
  } finally {
    log.mockRestore();
  }
});

it('does not create styles by default and reports progress for a large explicit export', async () => {
  const disconnect = [AsyncMessageChannel.PluginInstance.connect(), AsyncMessageChannel.ReactInstance.connect()];
  disconnect.push(AsyncMessageChannel.ReactInstance.handle(AsyncMessageTypes.GET_THEME_INFO, async () => ({ themes: [], activeTheme: {} })));
  const create = jest.spyOn(figma, 'createPaintStyle').mockImplementation(() => ({ key: 'key', name: '' } as PaintStyle));
  const read = jest.spyOn(figma, 'getLocalPaintStyles').mockReturnValue([]);
  try {
    await updateColorStyles([]);
    expect(create).not.toHaveBeenCalled();
    const tokens = Array.from({ length: 11 }, (_, i) => ({ type: TokenTypes.COLOR as const, name: `palette.color${i}`, value: '#abc' }));
    await updateStyles([...tokens, { ...tokens[0], name: 'palette.value' }], {
      stylesColor: true, ignoreFirstPartForStyles: true,
    } as SettingsState, true);
    expect(create).toHaveBeenCalledTimes(11);
    expect(postToUI).toHaveBeenCalledWith(expect.objectContaining({ type: MessageFromPluginTypes.COMPLETE_JOB_TASKS, count: 11 }));
    expect(postToUI).toHaveBeenCalledWith(expect.objectContaining({ type: MessageFromPluginTypes.COMPLETE_JOB }));
    expect(notifyUI).toHaveBeenCalledWith(expect.stringContaining('ignored'), { error: true });
  } finally {
    disconnect.forEach((remove) => remove());
    create.mockRestore();
    read.mockRestore();
  }
});

it('applies position and rotation to editable nodes and respects instance children', async () => {
  const node = {
    type: 'FRAME',
    id: '1:2',
    x: 0,
    y: 0,
    rotation: 0,
    absoluteBoundingBox: {
      x: 0, y: 0, width: 20, height: 20,
    },
  } as FrameNode;
  const data = { x: 'left', y: 'top', rotation: 'angle' };
  await setValuesOnNode({ node, data, values: { x: '15', y: '25' } });
  expect(node).toMatchObject({ x: 15, y: 25 });
  await setValuesOnNode({ node, data, values: { rotation: '90' } });
  expect(node.rotation).toBe(90);
  const instanceChild = { ...node, id: 'I1:2' };
  await setValuesOnNode({ node: instanceChild, data, values: { x: '1', y: '2', rotation: '45' } });
  expect(instanceChild).toMatchObject({ x: node.x, y: node.y, rotation: 90 });
});

it('continues applying text properties when a raw line height is numeric', async () => {
  const value = { fontFamily: 'Inter', lineHeight: 1.5 };
  defaultTokenValueRetriever.initiate({
    tokens: [{
      name: 'body', type: TokenTypes.TYPOGRAPHY, value, rawValue: value,
    }],
  });
  const node = { type: 'TEXT', getSharedPluginData: () => '' } as unknown as TextNode;
  await setValuesOnNode({ node, data: { typography: 'body' }, values: { fontSizes: '16' } });
  expect(tryApplyTypographyCompositeVariable).toHaveBeenCalledWith(expect.objectContaining({
    value: expect.objectContaining({ fontSize: '16', lineHeight: 1.5 }),
  }));
});
