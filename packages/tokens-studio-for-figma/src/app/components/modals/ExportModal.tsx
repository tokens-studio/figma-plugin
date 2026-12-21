import React from 'react';
import { useTranslation } from 'react-i18next';
import { ToggleGroup, Box, Stack } from '@tokens-studio/ui';
import { ExportProviderType } from '@/constants/ExportProviderType';
import Modal from '../Modal';
import SingleFileExport from '../ExportProvider/SingleFileExport';
import MultiFilesExport from '../ExportProvider/MultiFilesExport';
import { ExportCodeTab } from '../ExportToCode/ExportCodeTab';
import { StudioBadge } from '../ExportToCode/exportToCodeStyles';

const CODE_MODE = 'code';

type Props = {
  onClose: () => void
  onShowCodeSteps: () => void
};

export default function ExportModal({ onClose, onShowCodeSteps }: Props) {
  const { t } = useTranslation(['tokens']);
  const [exportMode, setExportMode] = React.useState<string>(ExportProviderType.MULTIPLE);

  const handleModeChange = React.useCallback((mode: string) => {
    if (mode) {
      setExportMode(mode);
    }
  }, []);

  let content: React.ReactNode;
  if (exportMode === CODE_MODE) {
    content = <ExportCodeTab onClose={onClose} onShowSteps={onShowCodeSteps} />;
  } else if (exportMode === ExportProviderType.SINGLE) {
    content = <SingleFileExport onClose={onClose} />;
  } else {
    content = <MultiFilesExport onClose={onClose} />;
  }

  return (
    <Modal size="large" isOpen close={onClose} title="Export tokens">
      <Stack gap={4} direction="column">
        <Box>
          <ToggleGroup type="single" value={exportMode} onValueChange={handleModeChange}>
            <ToggleGroup.Item iconOnly={false} value={ExportProviderType.SINGLE}>Single file</ToggleGroup.Item>
            <ToggleGroup.Item iconOnly={false} value={ExportProviderType.MULTIPLE}>Multiple files</ToggleGroup.Item>
            <ToggleGroup.Item iconOnly={false} value={CODE_MODE} data-testid="export-mode-code">
              {t('exportToCode.codeMode')}
              <StudioBadge css={{ marginLeft: '$2' }}>STUDIO</StudioBadge>
            </ToggleGroup.Item>
          </ToggleGroup>
        </Box>
        {content}
      </Stack>
    </Modal>
  );
}
