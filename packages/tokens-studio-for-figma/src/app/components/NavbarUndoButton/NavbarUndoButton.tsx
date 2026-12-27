import React, { useSyncExternalStore } from 'react';
import { IconButton } from '@tokens-studio/ui';
import IconUndo from '@/icons/undo.svg';
import { styled } from '@/stitches.config';
import { UndoableEnhancerState } from '@/app/enhancers/undoableEnhancer/UndoableEnhancerState';
import Stack from '../Stack';

const StyledUndoIcon = styled(IconUndo, {
  width: '12px',
  height: '12px',
});

function subscribe(listener: () => void) {
  const { $e } = UndoableEnhancerState;
  $e.on('actionsHistoryChanged', listener);
  $e.on('actionsHistoryPointerChanged', listener);
  return () => {
    $e.off('actionsHistoryChanged', listener);
    $e.off('actionsHistoryPointerChanged', listener);
  };
}

function undo() {
  UndoableEnhancerState.undo();
}

function redo() {
  UndoableEnhancerState.redo();
}

export const NavbarUndoButton = () => {
  const current = useSyncExternalStore(subscribe, () => UndoableEnhancerState.current);
  const next = useSyncExternalStore(subscribe, () => UndoableEnhancerState.next);
  if (!current && !next) return null;
  return (
    <Stack direction="row" align="center" css={{ marginLeft: 'auto' }}>
      {current && (
        <IconButton
          size="small"
          variant="invisible"
          icon={<StyledUndoIcon />}
          tooltip={`Undo "${current.label}"`}
          aria-label={`Undo ${current.label}`}
          onClick={undo}
        />
      )}
      {next && (
        <IconButton
          size="small"
          variant="invisible"
          icon={<StyledUndoIcon css={{ transform: 'scaleX(-1)' }} />}
          tooltip={`Redo "${next.label}"`}
          aria-label={`Redo ${next.label}`}
          onClick={redo}
        />
      )}
    </Stack>
  );
};
