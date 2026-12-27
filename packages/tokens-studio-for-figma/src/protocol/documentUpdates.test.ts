import { strict as assert } from 'assert';
import { AsyncMessageTypes, UpdateAsyncMessage } from '@/types/AsyncMessages';
import { TokenTypes } from '@/constants/TokenTypes';
import { encodeDocumentPart } from '@/figmaStorage/documentCodec';
import { documentSender, documentReceiver, makePatch } from './documentUpdates';

function message(value: string) {
  const tokens = ['one', 'two'].map((name) => ({ name, value: name === 'one' ? value : '2', type: TokenTypes.SIZING as const }));
  const tokenValues = { base: tokens };
  return {
    type: AsyncMessageTypes.UPDATE,
    tokenValues,
    tokens,
    themes: [],
    compressedTokens: encodeDocumentPart(tokenValues),
    compressedThemes: encodeDocumentPart([]),
  } as unknown as UpdateAsyncMessage;
}

it('transfers only changed rows, reconstructs the original and recovers from a reset before writing', async () => {
  const applied: UpdateAsyncMessage[] = [];
  const apply = async (item: UpdateAsyncMessage) => ({ nodes: applied.push(item) });
  let receive = documentReceiver(apply);
  const sent: unknown[] = [];
  const send = documentSender(async (item) => {
    sent.push(item);
    return receive(item);
  });
  const first = message('4');
  const next = message('8');
  await Promise.all([send(first), send(next)]);
  assert.deepEqual(applied, [first, next]);
  assert.deepEqual(sent[1], {
    type: AsyncMessageTypes.UPDATE_PATCH,
    baseId: (sent[1] as { baseId: string }).baseId,
    rows: { base: [[0, next.tokens![0]]] },
    resolved: [[0, next.tokens![0]]],
  });
  receive = documentReceiver(apply);
  const last = { ...message('12'), tokens: null };
  await send(last);
  assert.equal(sent[3], last);
  assert.deepEqual(applied, [first, next, last]);
  assert.equal(makePatch(first, { ...next, tokenValues: {} }, 'id'), undefined);
});

it('keeps sending full messages to older hosts and never retries an unconfirmed mutation', async () => {
  let calls = 0;
  const send = documentSender(async (item) => {
    assert.equal(item.type, AsyncMessageTypes.UPDATE);
    calls += 1;
    if (calls === 2) throw new Error('disconnected');
    return { nodes: 0 };
  });
  await send(message('4'));
  await assert.rejects(send(message('8')), /disconnected/);
  await send(message('9'));
  assert.equal(calls, 3);
});

it('includes the graph closure and changed resolved rows only on stable automatic updates', async () => {
  const effects: Array<Set<string> | undefined> = [];
  const send = documentSender(documentReceiver(async (_, names) => {
    effects.push(names);
    return { nodes: 1 };
  }));
  const base = { ...message('4'), settings: {} as UpdateAsyncMessage['settings'] };
  const next = { ...base, ...message('8'), affectedNames: ['two'] };
  await send(base);
  await send(next);
  await send({ ...next, settings: { ...base.settings, shouldSwapStyles: true } });
  assert.deepEqual(effects, [undefined, new Set(['two', 'one']), undefined]);
});
