import React, { useCallback } from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { DropdownMenu, IconButton } from '@tokens-studio/ui';

import { FileZipIcon } from '@primer/octicons-react';
import { apiSelector, editProhibitedSelector } from '@/selectors';
import FileLoadModal from './modals/FileLoadModal';
import PresetLoadModal from './modals/PresetLoadModal';
import ExportModal from './modals/ExportModal';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';
import { ExportToCodeDialog } from './ExportToCode/ExportToCodeDialog';
import { StudioBadge } from './ExportToCode/exportToCodeStyles';
import { useStudioExportUrl } from './ExportToCode/useStudioExportUrl';
import { track } from '@/utils/analytics';

export default function ToolsDropdown() {
  const editProhibited = useSelector(editProhibitedSelector);

  const { t } = useTranslation(['tokens']);

  const [fileLoadModalVisible, showFileLoadModal] = React.useState(false);
  const [presetLoadModalVisible, showPresetLoadModal] = React.useState(false);
  const [exportModalVisible, showExportModal] = React.useState(false);
  const [codeStepsVisible, showCodeSteps] = React.useState(false);
  const studioExportUrl = useStudioExportUrl();

  const handleCloseExportModal = useCallback(() => {
    showExportModal(false);
  }, []);

  const handleCloseFileLoadModal = useCallback(() => {
    showFileLoadModal(false);
  }, []);

  const handleClosePresetLoadModal = useCallback(() => {
    showPresetLoadModal(false);
  }, []);

  const api = useSelector(apiSelector);
  const isTokensStudioOAuth = api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH;

  const handleShowFileLoadModal = useCallback(() => {
    if (isTokensStudioOAuth && api?.id) {
      window.open(`https://${TOKENS_STUDIO_APP_URL}/projects/${api.id}/tokens/import`, '_blank');
    } else {
      showFileLoadModal(true);
    }
  }, [isTokensStudioOAuth, api?.id]);

  const handleShowPresetLoadModal = useCallback(() => {
    showPresetLoadModal(true);
  }, []);

  const handleShowExportModal = useCallback(() => {
    showExportModal(true);
  }, []);

  // A paid user whose file syncs with Studio goes straight to the project's exports; everyone else sees the steps.
  const handleExportToCode = useCallback(() => {
    track('Export To Code Clicked', { source: 'menu', direct: !!studioExportUrl });
    if (studioExportUrl) {
      window.open(studioExportUrl, '_blank');
    } else {
      showCodeSteps(true);
    }
  }, [studioExportUrl]);

  const handleShowCodeStepsFromModal = useCallback(() => {
    showExportModal(false);
    showCodeSteps(true);
  }, []);

  const handleCloseCodeSteps = useCallback(() => {
    showCodeSteps(false);
  }, []);

  return (
    <>
      <DropdownMenu>
        <DropdownMenu.Trigger asChild>
          <IconButton tooltip={t('load_export')} aria-label={t('load_export')} size="small" icon={<FileZipIcon />} />
        </DropdownMenu.Trigger>

        <DropdownMenu.Portal>
          <DropdownMenu.Content side="top">
            <DropdownMenu.Item disabled={!isTokensStudioOAuth && editProhibited} onSelect={handleShowFileLoadModal}>
              {t('loadFromFile')}
            </DropdownMenu.Item>
            <DropdownMenu.Item disabled={editProhibited || isTokensStudioOAuth} onSelect={handleShowPresetLoadModal}>
              {t('loadFromPreset')}
            </DropdownMenu.Item>
            <DropdownMenu.Item onSelect={handleShowExportModal}>
              {t('exportToFile')}
            </DropdownMenu.Item>
            <DropdownMenu.Separator />
            <DropdownMenu.Item onSelect={handleExportToCode} data-testid="export-to-code-menu-item">
              <span style={{ flexGrow: 1, marginRight: 8 }}>
                {t('exportToCode.menuItem', { defaultValue: 'Export to CSS, TypeScript, Swift…' })}
              </span>
              <StudioBadge>STUDIO</StudioBadge>
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu>
      {exportModalVisible && <ExportModal onClose={handleCloseExportModal} onShowCodeSteps={handleShowCodeStepsFromModal} />}
      {codeStepsVisible && <ExportToCodeDialog onClose={handleCloseCodeSteps} />}
      {fileLoadModalVisible && <FileLoadModal onClose={handleCloseFileLoadModal} />}
      {presetLoadModalVisible && <PresetLoadModal onClose={handleClosePresetLoadModal} />}
    </>
  );
}
