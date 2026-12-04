import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Heading, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import Modal from '../Modal';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { useFigmaWriteReceipt } from '@/app/hooks/useFigmaWriteReceipt';
import type { FigmaWriteItem, FigmaWriteUndoResult } from '@/types/FigmaWriteReceipt';
import { StudioDoor } from '../StudioDoor';

const Line = styled('div', {
  display: 'flex',
  gap: '$3',
  alignItems: 'baseline',
  padding: '$2 0',
  borderBottom: '1px solid $borderMuted',
  fontSize: '$small',
});

const Count = styled('span', {
  fontWeight: '$sansBold',
  whiteSpace: 'nowrap',
});

const Names = styled('span', {
  fontFamily: '$mono',
  fontSize: '$xsmall',
  color: '$fgMuted',
  wordBreak: 'break-word',
});

const Muted = styled('div', {
  fontSize: '$small',
  color: '$fgMuted',
});

const MAX_NAMES = 4;

function names(items: FigmaWriteItem[]) {
  const shown = items.slice(0, MAX_NAMES).map((i) => i.name).join(', ');
  return items.length > MAX_NAMES ? `${shown} +${items.length - MAX_NAMES}` : shown;
}

function ReceiptLine({ label, items }: { label: string; items: FigmaWriteItem[] }) {
  if (items.length === 0) return null;
  return (
    <Line>
      <Count>{`${items.length} ${label}`}</Count>
      <Names>{names(items)}</Names>
    </Line>
  );
}

// What the last export did to the file, with Undo. The plugin keeps one receipt: the last one.
export function FigmaWriteReceiptDialog() {
  const { t } = useTranslation(['manageStylesAndVariables']);
  const lastWrite = useFigmaWriteStore((s) => s.lastWrite);
  const open = useFigmaWriteStore((s) => s.receiptOpen);
  const { undoLastWrite } = useFigmaWriteReceipt();
  const [undoing, setUndoing] = React.useState(false);
  const [undoResult, setUndoResult] = React.useState<FigmaWriteUndoResult | null>(null);

  const close = React.useCallback(() => {
    useFigmaWriteStore.getState().setReceiptOpen(false);
    setUndoResult(null);
  }, []);

  const handleUndo = React.useCallback(async () => {
    setUndoing(true);
    try {
      setUndoResult(await undoLastWrite());
    } finally {
      setUndoing(false);
    }
  }, [undoLastWrite]);

  if (!open) return null;

  if (undoResult) {
    return (
      <Modal size="large" isOpen close={close} title={t('receipt.title', { defaultValue: 'Export to Figma' })} showClose>
        <Stack direction="column" gap={3} data-testid="figma-write-undone">
          <Heading size="medium">{t('receipt.undone', { defaultValue: 'Figma is back as it was before the export.' })}</Heading>
          {undoResult.recreated > 0 && (
            <Muted>
              {t('receipt.recreated', {
                count: undoResult.recreated,
                defaultValue: `${undoResult.recreated} removed variables or styles came back with new ids. Layers that used them are not linked again.`,
              })}
            </Muted>
          )}
          {undoResult.failed.length > 0 && (
            <Muted>{`${t('receipt.failed', { defaultValue: 'Could not restore' })}: ${undoResult.failed.slice(0, 6).join(', ')}`}</Muted>
          )}
          <Stack direction="row" justify="end">
            <Button variant="primary" onClick={close}>{t('receipt.done', { defaultValue: 'Done' })}</Button>
          </Stack>
        </Stack>
      </Modal>
    );
  }

  if (!lastWrite) return null;
  const { receipt } = lastWrite;
  const nothing = receipt.created.length + receipt.updated.length + receipt.removed.length === 0;
  const time = new Date(receipt.finishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <Modal
      size="large"
      isOpen
      close={close}
      title={t('receipt.title', { defaultValue: 'Export to Figma' })}
      showClose
      footer={(
        <Stack direction="row" gap={3} justify="end">
          {receipt.canUndo && !nothing && (
            <Button variant="secondary" onClick={handleUndo} loading={undoing} data-testid="figma-write-undo">
              {t('receipt.undo', { defaultValue: 'Undo' })}
            </Button>
          )}
          <Button variant="primary" onClick={close}>{t('receipt.done', { defaultValue: 'Done' })}</Button>
        </Stack>
      )}
    >
      <Stack direction="column" gap={3} data-testid="figma-write-receipt">
        <Heading size="medium">
          {nothing
            ? t('receipt.nothing', { defaultValue: 'Figma was already up to date.' })
            : t('receipt.upToDate', { defaultValue: 'Figma is up to date.' })}
        </Heading>
        <Muted>{t('receipt.when', { time, defaultValue: `Today ${time}` })}</Muted>
        <div>
          <ReceiptLine label={t('receipt.created', { defaultValue: 'created' })} items={receipt.created} />
          <ReceiptLine label={t('receipt.updated', { defaultValue: 'updated' })} items={receipt.updated} />
          <ReceiptLine label={t('receipt.removed', { defaultValue: 'removed' })} items={receipt.removed} />
          {receipt.collectionsCreated.length > 0 && (
            <Line>
              <Count>{`${receipt.collectionsCreated.length} ${t('receipt.newCollections', { defaultValue: 'new collections' })}`}</Count>
              <Names>{receipt.collectionsCreated.join(', ')}</Names>
            </Line>
          )}
        </div>
        {!receipt.canUndo && receipt.undoBlockedReason && <Muted>{receipt.undoBlockedReason}</Muted>}
        <StudioDoor
          campaign="receipt-history"
          title={t('receipt.door', { defaultValue: 'The plugin keeps this receipt only while it is open.' })}
          detail={t('receipt.doorDetail', { defaultValue: 'Studio keeps every change: 24 hours on Free, 30 days on Team.' })}
          action={t('receipt.doorAction', { defaultValue: 'Keep the history' })}
        />
      </Stack>
    </Modal>
  );
}
