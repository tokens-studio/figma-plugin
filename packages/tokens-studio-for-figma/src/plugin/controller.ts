import 'regenerator-runtime/runtime';
import * as asyncHandlers from './asyncMessageHandlers';
import { defaultWorker } from './Worker';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { sendSelectionChange } from './sendSelectionChange';
import { init } from '@/utils/plugin';
import { sendDocumentChange } from './sendDocumentChange';
import { performCodeGen } from './performCodeGen';

AsyncMessageChannel.PluginInstance.connect();
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.CREDENTIALS, asyncHandlers.credentials);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.CHANGED_TABS, asyncHandlers.changedTabs);
AsyncMessageChannel.PluginInstance.handle(
  AsyncMessageTypes.REMOVE_SINGLE_CREDENTIAL,
  asyncHandlers.removeSingleCredential,
);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_STORAGE_TYPE, asyncHandlers.setStorageType);
AsyncMessageChannel.PluginInstance.handle(
  AsyncMessageTypes.SET_ONBOARDINGEXPLAINERSETS,
  asyncHandlers.setOnboardingExplainerSets,
);
AsyncMessageChannel.PluginInstance.handle(
  AsyncMessageTypes.SET_ONBOARDINGEXPLAINEREXPORTSETS,
  asyncHandlers.setOnboardingExplainerExportSets,
);

AsyncMessageChannel.PluginInstance.handle(
  AsyncMessageTypes.SET_ONBOARDINGEXPLAINERSYNCPROVIDERS,
  asyncHandlers.setOnboardingExplainerSyncProviders,
);
AsyncMessageChannel.PluginInstance.handle(
  AsyncMessageTypes.SET_ONBOARDINGEXPLAINERINSPECT,
  asyncHandlers.setOnboardingExplainerInspect,
);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_NODE_DATA, asyncHandlers.setNodeData);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.REMOVE_TOKENS_BY_VALUE, asyncHandlers.removeTokensByValue);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.REMAP_TOKENS, asyncHandlers.remapTokens);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.BULK_REMAP_TOKENS, asyncHandlers.bulkRemapTokens);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.GOTO_NODE, asyncHandlers.gotoNode);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SELECT_NODES, asyncHandlers.selectNodes);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.PULL_STYLES, asyncHandlers.pullStyles);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.PULL_VARIABLES, asyncHandlers.pullVariables);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.NOTIFY, asyncHandlers.notify);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.RESIZE_WINDOW, asyncHandlers.resizeWindow);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.CANCEL_OPERATION, asyncHandlers.cancelOperation);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_SHOW_EMPTY_GROUPS, asyncHandlers.setShowEmptyGroups);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_HIDE_DEPRECATED_TOKENS, asyncHandlers.setHideDeprecatedTokens);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_UI, asyncHandlers.setUi);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.CREATE_ANNOTATION, asyncHandlers.createAnnotation);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.CREATE_LIVING_DOCUMENTATION, asyncHandlers.createLivingDocumentation);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.CREATE_STYLES, asyncHandlers.createStyles);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.RENAME_STYLES, asyncHandlers.renameStyles);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.REMOVE_STYLES, asyncHandlers.removeStyles);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.UPDATE, asyncHandlers.update);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_LICENSE_KEY, asyncHandlers.setLicenseKey);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_INITIAL_LOAD, asyncHandlers.setInitialLoad);
AsyncMessageChannel.PluginInstance.handle(
  AsyncMessageTypes.ATTACH_LOCAL_STYLES_TO_THEME,
  asyncHandlers.attachLocalStylesToTheme,
);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.RESOLVE_STYLE_INFO, asyncHandlers.resolveStyleInfo);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_NONE_VALUES_ON_NODE, asyncHandlers.setNoneValuesOnNode);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.GET_FIGMA_FONTS, asyncHandlers.getFigmaFonts);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.GET_AVAILABLE_VARIABLE_COLLECTIONS, asyncHandlers.getAvailableVariableCollections);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.CHECK_FIGMA_ENTERPRISE, asyncHandlers.checkFigmaEnterprise);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.REMOVE_STYLES_WITHOUT_CONNECTION, asyncHandlers.removeStylesWithoutConnection);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_AUTH_DATA, asyncHandlers.setAuthData);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.CREATE_LOCAL_VARIABLES, asyncHandlers.createLocalVariables);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.CREATE_LOCAL_VARIABLES_WITHOUT_MODES, asyncHandlers.createLocalVariablesWithoutModes);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.RESOLVE_VARIABLE_INFO, asyncHandlers.resolveVariableInfo);
AsyncMessageChannel.PluginInstance.handle(
  AsyncMessageTypes.ATTACH_LOCAL_VARIABLES_TO_THEME,
  asyncHandlers.attachLocalVariablesToTheme,
);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.RENAME_VARIABLES, asyncHandlers.renameVariables);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.REMOVE_VARIABLES, asyncHandlers.removeVariables);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.UPDATE_VARIABLES, asyncHandlers.updateVariables);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_USED_EMAIL, asyncHandlers.setUsedEmail);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.PREVIEW_REQUEST_STARTUP, asyncHandlers.previewRequestStartup);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_VARIABLE_EXPORT_SETTINGS, asyncHandlers.setVariableExportSettings);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_SELECTED_EXPORT_THEMES, asyncHandlers.setSelectedExportThemes);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.TAKE_FIGMA_SNAPSHOT, asyncHandlers.takeFigmaSnapshotHandler);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.GET_FIGMA_WRITE_RECEIPT, asyncHandlers.getFigmaWriteReceiptHandler);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.UNDO_FIGMA_WRITE, asyncHandlers.undoFigmaWriteHandler);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.GET_EXPORT_RECORD, asyncHandlers.getExportRecordHandler);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_EXPORT_RECORD, asyncHandlers.setExportRecordHandler);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.RECORD_TOKEN_CHANGES, asyncHandlers.recordTokenChangesHandler);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.GET_TOKEN_CHANGES, asyncHandlers.getTokenChangesHandler);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.MARK_TOKEN_CHANGES_SEEN, asyncHandlers.markTokenChangesSeenHandler);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.FORGET_MY_TOKEN_CHANGES, asyncHandlers.forgetMyTokenChangesHandler);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SCAN_FILE, asyncHandlers.scanFileHandler);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.SET_OAUTH_TOKENS, asyncHandlers.setOAuthTokens);
AsyncMessageChannel.PluginInstance.handle(AsyncMessageTypes.GET_OAUTH_TOKENS, asyncHandlers.getOAuthTokens);
AsyncMessageChannel.PluginInstance.handle(
  AsyncMessageTypes.SET_ACTIVE_ORGANIZATION_ID,
  asyncHandlers.setActiveOrganizationId,
);

figma.on('close', () => {
  defaultWorker.stop();
});

figma.on('selectionchange', () => {
  sendSelectionChange();
});

figma.on('documentchange', (event: DocumentChangeEvent) => {
  sendDocumentChange(event);
});

figma.codegen.on('generate', (event: any): CodegenResult[] => performCodeGen(event));

init();
