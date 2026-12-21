import React from 'react';
import { Button } from '@tokens-studio/ui';
import { CloudUpload } from 'iconoir-react';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import { useStudioPromoStore } from '@/app/store/useStudioPromoStore';

// Says where the tokens live when nothing else does, and offers the way out.
export function LocalOnlyStatus() {
  const { synced } = useStudioAudience();
  const open = useStudioPromoStore((state) => state.open);
  const handleClick = React.useCallback(() => open('move', 'footer'), [open]);
  if (synced) return null;
  return (
    <Button size="small" variant="invisible" icon={<CloudUpload />} onClick={handleClick} data-testid="local-only-status">
      Only in this file
    </Button>
  );
}
