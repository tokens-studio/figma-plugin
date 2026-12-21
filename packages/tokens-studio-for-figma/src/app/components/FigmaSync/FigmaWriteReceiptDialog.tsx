import React from 'react';
import { useSelector } from 'react-redux';
import { Button, Heading, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import { allTokenSetsSelector } from '@/selectors';
import Modal from '../Modal';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { useFigmaWriteReceipt } from '@/app/hooks/useFigmaWriteReceipt';
import { usePromoTokens } from '@/app/hooks/usePromoTokens';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import { useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import type { FigmaWriteItem, FigmaWriteUndoResult } from '@/types/FigmaWriteReceipt';
import { tokenToCodeLine } from '@/utils/studioPromo/tokensToCode';
import { splitTokenKey } from '@/utils/tokenFingerprint';
import {
  Fine, Intro, Mono, Panel, StudioBadge,
} from '../StudioPromo/kit';

const Line = styled('div', {
  display: 'grid',
  gridTemplateColumns: '104px minmax(0, 1fr)',
  gap: '$3',
  padding: '$3 $4',
  fontSize: '$xsmall',
  lineHeight: 1.5,
  '& + &': { borderTop: '1px solid $borderSubtle' },
});

const CodePanel = styled('div', {
  borderRadius: '$medium', border: '1px solid $studioBorder', backgroundColor: '$studioBg', padding: '$4',
});
const Code = styled('pre', {
  margin: '$3 0 0', overflow: 'auto', fontFamily: '$mono', fontSize: '$xsmall', lineHeight: 1.7,
});

const MAX_NAMES = 4;
const MAX_CODE_LINES = 4;

const listNames = (names: string[]) => `${names.slice(0, MAX_NAMES).join(', ')}${names.length > MAX_NAMES ? ` and ${names.length - MAX_NAMES} more` : ''}`;

function ReceiptLine({ label, names }: { label: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <Line>
      <strong>{`${names.length} ${label}`}</strong>
      <Mono css={{ color: '$fgMuted', overflowWrap: 'anywhere' }}>{listNames(names)}</Mono>
    </Line>
  );
}

// Figma has the change now. These are the same changes in code, which still has to get them.
function SameChangeInCode({ changedTokens, onClose }: { changedTokens: string[]; onClose: () => void }) {
  const { synced } = useStudioAudience();
  const { tokens } = usePromoTokens();
  const sets = useSelector(allTokenSetsSelector);
  const open = useStudioPromoStore((state) => state.open);

  const lines = React.useMemo(() => {
    const byName = new Map(tokens.map((token) => [token.name, token]));
    const known = new Set(byName.keys());
    return changedTokens.flatMap((key) => {
      const token = byName.get(splitTokenKey(key, sets).name);
      const line = token && tokenToCodeLine(token, 'css', known);
      return line ? [line] : [];
    });
  }, [changedTokens, sets, tokens]);

  const handleOpen = React.useCallback(() => {
    onClose();
    open('code', 'export-receipt');
  }, [onClose, open]);

  if (synced || lines.length === 0) return null;
  return (
    <CodePanel data-testid="receipt-code">
      <Stack direction="row" justify="between" align="center" gap={3}>
        <Stack direction="row" align="center" gap={2}>
          <Heading size="small">Your code needs this too</Heading>
          <StudioBadge>STUDIO</StudioBadge>
        </Stack>
        <Button size="small" variant="secondary" onClick={handleOpen}>See it as code</Button>
      </Stack>
      <Code className="content">{lines.slice(0, MAX_CODE_LINES).join('\n')}</Code>
      {lines.length > MAX_CODE_LINES && <Fine>{`and ${lines.length - MAX_CODE_LINES} more`}</Fine>}
    </CodePanel>
  );
}

function Undone({ result, onClose }: { result: FigmaWriteUndoResult; onClose: () => void }) {
  return (
    <Modal
      size="large"
      isOpen
      showClose
      close={onClose}
      title="Export undone"
      footer={<Stack direction="row" justify="end"><Button variant="primary" onClick={onClose}>Done</Button></Stack>}
    >
      <Stack direction="column" gap={3} data-testid="figma-write-undone">
        <Heading size="large">Figma is back as it was before the export</Heading>
        {result.kept.length > 0 && <Intro>{`We left these alone, because they were changed in Figma after the export: ${listNames(result.kept)}.`}</Intro>}
        {result.recreated > 0 && <Intro>{`${result.recreated} removed variables or styles are back, but layers that used them are no longer linked.`}</Intro>}
        {result.failed.length > 0 && <Intro css={{ color: '$dangerFg' }}>{`We couldn’t restore these: ${listNames(result.failed)}.`}</Intro>}
      </Stack>
    </Modal>
  );
}

// What the last export did to the file, with Undo while it is open.
export function FigmaWriteReceiptDialog() {
  const lastWrite = useFigmaWriteStore((state) => state.lastWrite);
  const open = useFigmaWriteStore((state) => state.receiptOpen);
  const { undoLastWrite } = useFigmaWriteReceipt();
  const [undoing, setUndoing] = React.useState(false);
  const [undoFailed, setUndoFailed] = React.useState(false);
  const [undoResult, setUndoResult] = React.useState<FigmaWriteUndoResult | null>(null);

  const close = React.useCallback(() => {
    useFigmaWriteStore.getState().setReceiptOpen(false);
    setUndoResult(null);
    setUndoFailed(false);
  }, []);

  const handleUndo = React.useCallback(async () => {
    setUndoing(true);
    setUndoFailed(false);
    try {
      const result = await undoLastWrite();
      if (result) setUndoResult(result);
      else setUndoFailed(true);
    } catch (e) {
      console.error('Could not undo the export', e);
      setUndoFailed(true);
    } finally {
      setUndoing(false);
    }
  }, [undoLastWrite]);

  if (!open) return null;
  if (undoResult) return <Undone result={undoResult} onClose={close} />;
  if (!lastWrite) return null;

  const { receipt, changedTokens } = lastWrite;
  const names = (items: FigmaWriteItem[]) => items.map((item) => item.name);
  const nothing = receipt.created.length + receipt.updated.length + receipt.removed.length === 0;

  return (
    <Modal
      size="large"
      isOpen
      showClose
      close={close}
      title="Exported to Figma"
      stickyFooter
      footer={(
        <Stack direction="row" justify="end" gap={3}>
          {receipt.canUndo && !nothing && (
            <Button variant="secondary" onClick={handleUndo} loading={undoing} disabled={undoing} data-testid="figma-write-undo">Undo export</Button>
          )}
          <Button variant="primary" onClick={close}>Done</Button>
        </Stack>
      )}
    >
      <Stack direction="column" gap={4} data-testid="figma-write-receipt">
        <Heading size="large">{nothing ? 'Figma already had the latest tokens' : 'Figma is up to date'}</Heading>
        {!nothing && (
          <Panel>
            <ReceiptLine label="created" names={names(receipt.created)} />
            <ReceiptLine label="updated" names={names(receipt.updated)} />
            <ReceiptLine label="removed" names={names(receipt.removed)} />
            <ReceiptLine label={receipt.collectionsCreated.length === 1 ? 'new collection' : 'new collections'} names={receipt.collectionsCreated} />
            <ReceiptLine label={receipt.modesCreated.length === 1 ? 'new mode' : 'new modes'} names={receipt.modesCreated} />
          </Panel>
        )}
        {undoFailed && <Fine role="alert" css={{ color: '$dangerFg' }}>We couldn’t undo the export. Figma’s own undo may still work.</Fine>}
        {!receipt.canUndo && receipt.undoBlockedReason && <Fine>{receipt.undoBlockedReason}</Fine>}
        {receipt.canUndo && !nothing && <Fine>You can undo this export until you close this window.</Fine>}
        <SameChangeInCode changedTokens={changedTokens} onClose={close} />
      </Stack>
    </Modal>
  );
}
