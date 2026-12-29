import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Heading, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import Modal from '../Modal';
import { useFigmaWriteStore } from '@/app/store/useFigmaWriteStore';
import { useUndoFigmaWrite } from '@/app/hooks/useUndoFigmaWrite';
import type { FigmaWriteItem, FigmaWriteUndoResult } from '@/types/FigmaWriteReceipt';
import { StudioDoor } from '../StudioDoor';
import { solidButtonCss } from '../upsellStyles';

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

const CheckCircle = styled('div', {
  width: '32px',
  height: '32px',
  borderRadius: '50%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: '$successBg',
  color: '$successFg',
});

const SyncState = styled('div', {
  display: 'flex',
  alignItems: 'center',
  gap: '$2',
  fontSize: '$small',
  color: '$fgMuted',
});

const SyncDot = styled('span', {
  width: '8px',
  height: '8px',
  borderRadius: '50%',
  backgroundColor: '$successFg',
});

const Muted = styled('div', {
  fontSize: '$small',
  color: '$fgMuted',
});

const MAX_NAMES = 4;

function names(list: string[]) {
  const shown = list.slice(0, MAX_NAMES).join(', ');
  return list.length > MAX_NAMES ? `${shown} +${list.length - MAX_NAMES}` : shown;
}

function ReceiptLine({ label, items }: { label: string; items: FigmaWriteItem[] }) {
  if (items.length === 0) return null;
  return (
    <Line>
      <Count>{label}</Count>
      <Names>{names(items.map((i) => i.name))}</Names>
    </Line>
  );
}

type UndoOutcome = { result: FigmaWriteUndoResult | null };

// What the last export did to the file, with Undo. The plugin keeps one receipt: the last one.
export function FigmaWriteReceiptDialog() {
  const { t } = useTranslation(['manageStylesAndVariables']);
  const lastWrite = useFigmaWriteStore((s) => s.lastWrite);
  const open = useFigmaWriteStore((s) => s.receiptOpen);
  const undoLastWrite = useUndoFigmaWrite();
  const [undoing, setUndoing] = React.useState(false);
  const [undone, setUndone] = React.useState<UndoOutcome | null>(null);

  const close = React.useCallback(() => {
    useFigmaWriteStore.getState().setReceiptOpen(false);
    setUndone(null);
  }, []);

  const handleUndo = React.useCallback(async () => {
    setUndoing(true);
    try {
      setUndone({ result: await undoLastWrite() });
    } catch (e) {
      console.error('Could not undo the export', e);
      setUndone({ result: null });
    } finally {
      setUndoing(false);
    }
  }, [undoLastWrite]);

  if (!open) return null;

  if (undone) {
    const { result } = undone;
    return (
      <Modal size="large" isOpen close={close} title={t('receipt.title')} showClose>
        <Stack direction="column" gap={3} data-testid="figma-write-undone">
          <Heading size="medium">{result ? t('receipt.undone') : t('receipt.undoGone')}</Heading>
          {result && result.failed.length > 0 && (
            <Muted>{t('receipt.undoFailed', { names: names(result.failed) })}</Muted>
          )}
          <Stack direction="row" justify="end">
            <Button variant="primary" onClick={close} css={solidButtonCss}>{t('receipt.done')}</Button>
          </Stack>
        </Stack>
      </Modal>
    );
  }

  if (!lastWrite) return null;
  const { receipt } = lastWrite;
  const nothing = receipt.created.length + receipt.updated.length + receipt.removed.length === 0;
  const time = new Date(receipt.finishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const collections = Array.from(new Set([...receipt.created, ...receipt.updated, ...receipt.removed]
    .map((item) => item.collection).filter((name): name is string => Boolean(name))));
  const when = collections.length > 0
    ? `${t('receipt.collections', { count: collections.length, names: names(collections.map((c) => `"${c}"`)) })} · ${t('receipt.at', { time })}`
    : t('receipt.at', { time });

  return (
    <Modal
      size="large"
      isOpen
      close={close}
      title={t('receipt.title')}
      showClose
      footer={(
        <Stack direction="row" gap={3} justify="between" align="center">
          <SyncState>
            <SyncDot />
            {t('receipt.inSync')}
          </SyncState>
          <Stack direction="row" gap={3}>
            {receipt.canUndo && !nothing && (
              <Button variant="invisible" onClick={handleUndo} loading={undoing} data-testid="figma-write-undo">
                {t('receipt.undo')}
              </Button>
            )}
            <Button variant="primary" onClick={close} css={solidButtonCss}>{t('receipt.done')}</Button>
          </Stack>
        </Stack>
      )}
    >
      <Stack direction="column" gap={3} data-testid="figma-write-receipt">
        <CheckCircle aria-hidden>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3.5 8.3L6.5 11.2L12.5 4.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </CheckCircle>
        <Heading size="medium">{nothing ? t('receipt.nothing') : t('receipt.upToDate')}</Heading>
        <Muted>{when}</Muted>
        <div>
          <ReceiptLine label={t('receipt.created', { count: receipt.created.length })} items={receipt.created} />
          <ReceiptLine label={t('receipt.updated', { count: receipt.updated.length })} items={receipt.updated} />
          <ReceiptLine label={t('receipt.removed', { count: receipt.removed.length })} items={receipt.removed} />
          {receipt.collectionsCreated.length > 0 && (
            <Line>
              <Count>{t('receipt.newCollections', { count: receipt.collectionsCreated.length })}</Count>
              <Names>{names(receipt.collectionsCreated)}</Names>
            </Line>
          )}
        </div>
        {!nothing && receipt.undoBlockedReason && (
          <Muted data-testid="figma-write-undo-blocked">{t(`receipt.undoBlocked.${receipt.undoBlockedReason}`)}</Muted>
        )}
        <StudioDoor
          campaign="receipt-history"
          title={t('receipt.door')}
          detail={t('receipt.doorDetail')}
          action={t('receipt.doorAction')}
        />
      </Stack>
    </Modal>
  );
}
