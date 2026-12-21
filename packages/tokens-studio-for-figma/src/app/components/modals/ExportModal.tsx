import React from 'react';
import { ToggleGroup, Box, Stack } from '@tokens-studio/ui';
import { ExportProviderType } from '@/constants/ExportProviderType';
import Modal from '../Modal';
import SingleFileExport from '../ExportProvider/SingleFileExport';
import MultiFilesExport from '../ExportProvider/MultiFilesExport';
import { CodePreview } from '../StudioPromo/CodePreview';
import { AfterExport } from '../StudioPromo/AfterExport';
import { useStudioAudience } from '@/app/hooks/useStudioAudience';
import { StudioBadge } from '../StudioPromo/kit';

const CODE_MODE = 'code';

type Props = {
  onClose: () => void;
  initialMode?: ExportProviderType | typeof CODE_MODE;
};

export default function ExportModal({ onClose, initialMode }: Props) {
  const { synced } = useStudioAudience();
  // Code is what most exports are for, so it comes first until the file syncs with Studio.
  const [exportMode, setExportMode] = React.useState<string>(initialMode ?? (synced ? ExportProviderType.MULTIPLE : CODE_MODE));
  const [exportedFile, setExportedFile] = React.useState<string | null>(null);

  const handleExported = React.useCallback(() => {
    if (synced) onClose();
    else setExportedFile(exportMode === ExportProviderType.SINGLE ? 'tokens.json' : 'tokens.zip');
  }, [exportMode, onClose, synced]);

  const handleModeChange = React.useCallback((mode: string) => {
    if (mode) {
      setExportMode(mode);
    }
  }, []);

  if (exportedFile) return <AfterExport file={exportedFile} onClose={onClose} />;

  return (
    <Modal size="large" isOpen close={onClose} title="Export tokens">
      <Stack gap={4} direction="column">
        <Box>
          <ToggleGroup type="single" value={exportMode} onValueChange={handleModeChange}>
            <ToggleGroup.Item iconOnly={false} value={ExportProviderType.SINGLE}>Single file</ToggleGroup.Item>
            <ToggleGroup.Item iconOnly={false} value={ExportProviderType.MULTIPLE}>Multiple files</ToggleGroup.Item>
            <ToggleGroup.Item iconOnly={false} value={CODE_MODE} data-testid="export-mode-code">
              Code
              <StudioBadge css={{ marginLeft: '$2' }}>STUDIO</StudioBadge>
            </ToggleGroup.Item>
          </ToggleGroup>
        </Box>
        {exportMode === ExportProviderType.SINGLE && <SingleFileExport onClose={onClose} onExported={handleExported} />}
        {exportMode === ExportProviderType.MULTIPLE && <MultiFilesExport onClose={onClose} onExported={handleExported} />}
        {exportMode === CODE_MODE && <CodePreview onClose={onClose} campaign="export" closeLabel="Cancel" />}
      </Stack>
    </Modal>
  );
}
