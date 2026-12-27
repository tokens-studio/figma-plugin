import type { SetTokenDataPayload } from '@/types/payloads';
import { readDocument } from '@/core/formats/document';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';

export function readEditorDocument(tokens: SetTokenDataPayload['values'], shouldNormalize = false) {
  const document = readDocument(tokens, shouldNormalize);
  // Older import callers read the last detected format to choose the editor mode.
  const detected = Object.values(document.formats);
  if (detected.length) TokenFormat.setFormat(detected[detected.length - 1]);
  return document;
}

export default function parseTokenValues(tokens: SetTokenDataPayload['values'], shouldNormalize = false) {
  return readEditorDocument(tokens, shouldNormalize).sets;
}
