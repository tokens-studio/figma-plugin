import React from 'react';
import { Button, Heading, Stack } from '@tokens-studio/ui';
import { styled } from '@/stitches.config';
import Modal from '../Modal';
import { useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import { Fine, Intro, StudioBadge } from './kit';

const Paths = styled('div', { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '$3' });
const Path = styled('div', {
  padding: '$4',
  borderRadius: '$medium',
  border: '1px solid $borderSubtle',
  backgroundColor: '$bgSubtle',
  variants: { studio: { true: { backgroundColor: '$studioBg', borderColor: '$studioBorder' } } },
});
const Steps = styled('ol', {
  margin: '$3 0 0', paddingLeft: '$5', listStyle: 'decimal', fontSize: '$xsmall', lineHeight: 1.7,
});

// Right after a JSON download, the next thing is turning it into code. Show what that takes both ways.
export function AfterExport({ file, onClose }: { file: string; onClose: () => void }) {
  const open = useStudioPromoStore((state) => state.open);
  const handleStudio = React.useCallback(() => {
    onClose();
    open('move', 'after-export');
  }, [onClose, open]);

  return (
    <Modal
      size="large"
      isOpen
      showClose
      close={onClose}
      title="Export tokens"
      footer={(
        <Stack direction="row" justify="end" gap={3}>
          <Button variant="secondary" onClick={onClose}>Done</Button>
          <Button variant="primary" onClick={handleStudio} data-testid="after-export-studio">Set up in Studio</Button>
        </Stack>
      )}
    >
      <Stack direction="column" gap={4} data-testid="after-export">
        <Heading size="large">{`${file} is downloaded`}</Heading>
        <Intro>Using it in code? Here is what’s left to do:</Intro>
        <Paths>
          <Path>
            <Heading size="small">With this file</Heading>
            <Steps>
              <li>Add it to your repository</li>
              <li>Set up a script that turns it into code</li>
              <li>Run the script</li>
              <li>Export again after every change</li>
            </Steps>
          </Path>
          <Path studio>
            <Stack direction="row" gap={2} align="center">
              <Heading size="small">With</Heading>
              <StudioBadge>STUDIO</StudioBadge>
            </Stack>
            <Steps>
              <li>Sync this file with a project</li>
              <li>Pick your formats once</li>
              <li>Pull the finished code files</li>
            </Steps>
          </Path>
        </Paths>
        <Fine>Studio is free for one project.</Fine>
      </Stack>
    </Modal>
  );
}
