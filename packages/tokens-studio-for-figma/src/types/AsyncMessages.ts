import { UpdateMode } from '@/constants/UpdateMode';
import type { SettingsState } from '@/app/store/models/settings';
import type { Properties } from '@/constants/Properties';
import type { TokenTypes } from '@/constants/TokenTypes';
import type { NodeInfo } from './NodeInfo';
import type { NodeTokenRefMap } from './NodeTokenRefMap';
import type { PullStyleOptions } from './PullStylesOptions';
import type { PullVariablesOptions } from './PullVariablesOptions';
import type { ThemeObjectsList } from './ThemeObjectsList';
import type { AnyTokenList } from './tokens';
import type { UsedTokenSetsMap } from './UsedTokenSetsMap';
import type { StorageProviderType, StorageType, StorageTypeCredentials } from './StorageType';
import type { Direction } from '@/constants/Direction';
import type { SelectionValue } from './SelectionValue';
import type { startup } from '@/utils/plugin';
import type { ThemeObject } from './ThemeObject';
import { DeleteTokenPayload } from './payloads';
import { TokensToRenamePayload } from '@/app/store/useTokens';
import { AuthData } from './Auth';
import { LocalVariableInfo } from '@/plugin/createLocalVariablesInPlugin';
import { ResolvedVariableInfo } from '@/plugin/asyncMessageHandlers';
import { RenameVariableToken } from '@/app/store/models/reducers/tokenState';
import { UpdateTokenVariablePayload } from './payloads/UpdateTokenVariablePayload';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';
import { ExportTokenSet } from './ExportTokenSet';
import type { VariableCollectionInfo } from './VariableCollectionSelection';
import { OAuthTokens } from './oauth';
import type {
  ExportRecord, FigmaWriteReceipt, FigmaWriteUndoResult,
} from './FigmaWriteReceipt';
import type { TokenChangesSinceSeen, TokenFingerprints } from './TokenChangeLog';
import type { FileScan } from './FileScan';

export enum AsyncMessageTypes {
  // the below messages are going from UI to plugin
  CREATE_STYLES = 'async/create-styles',
  RENAME_STYLES = 'async/rename-styles',
  REMOVE_STYLES = 'async/remove-styles',
  CREDENTIALS = 'async/credentials',
  CHANGED_TABS = 'async/changed-tabs',
  SET_ONBOARDINGEXPLAINERSETS = 'async/set-onboardingExplainerSets',
  SET_ONBOARDINGEXPLAINEREXPORTSETS = 'async/set-onboardingExplainerExportSets',
  SET_ONBOARDINGEXPLAINERSYNCPROVIDERS = 'async/set-onboardingExplainerSyncProviders',
  SET_ONBOARDINGEXPLAINERINSPECT = 'async/set-onboardingExplainerInspect',
  REMOVE_SINGLE_CREDENTIAL = 'async/remove-single-credential',
  SET_STORAGE_TYPE = 'async/set-storage-type',
  SET_NODE_DATA = 'async/set-node-data',
  REMOVE_TOKENS_BY_VALUE = 'async/remove-tokens-by-value',
  REMAP_TOKENS = 'async/remap-tokens',
  BULK_REMAP_TOKENS = 'async/bulk-remap-tokens',
  GOTO_NODE = 'async/goto-node',
  SELECT_NODES = 'async/select-nodes',
  PULL_STYLES = 'async/pull-styles',
  PULL_VARIABLES = 'async/pull-variables',
  NOTIFY = 'async/notify',
  CANCEL_OPERATION = 'async/cancel-operation',
  RESIZE_WINDOW = 'async/resize-window',
  SET_SHOW_EMPTY_GROUPS = 'async/set-show-empty-groups',
  SET_HIDE_DEPRECATED_TOKENS = 'async/set-hide-deprecated-tokens',
  SET_UI = 'async/set-ui',
  CREATE_ANNOTATION = 'async/create-annotation',
  UPDATE = 'async/update',
  UPDATE_CHECK_FOR_CHANGES = 'async/update-check-for-changes',
  SET_LICENSE_KEY = 'async/set-license-key',
  ATTACH_LOCAL_STYLES_TO_THEME = 'async/attach-local-styles-to-theme',
  RESOLVE_STYLE_INFO = 'async/resolve-style-info',
  SET_NONE_VALUES_ON_NODE = 'async/set-none-values-on-node',
  SET_AUTH_DATA = 'async/set-auth-data',
  SET_USED_EMAIL = 'async/set-used-email',
  REMOVE_RELAUNCH_DATA = 'async/remove-relaunch-data',
  SET_VARIABLE_EXPORT_SETTINGS = 'async/set-variable-export-settings',
  SET_SELECTED_EXPORT_THEMES = 'async/set-selected-export-themes',
  CREATE_LIVING_DOCUMENTATION = 'async/create-living-documentation',
  SET_OAUTH_TOKENS = 'async/set-oauth-tokens',
  GET_OAUTH_TOKENS = 'async/get-oauth-tokens',
  SET_ACTIVE_ORGANIZATION_ID = 'async/set-active-organization-id',
  TAKE_FIGMA_SNAPSHOT = 'async/take-figma-snapshot',
  GET_FIGMA_WRITE_RECEIPT = 'async/get-figma-write-receipt',
  UNDO_FIGMA_WRITE = 'async/undo-figma-write',
  GET_EXPORT_RECORD = 'async/get-export-record',
  SET_EXPORT_RECORD = 'async/set-export-record',
  RECORD_TOKEN_CHANGES = 'async/record-token-changes',
  GET_TOKEN_CHANGES = 'async/get-token-changes',
  MARK_TOKEN_CHANGES_SEEN = 'async/mark-token-changes-seen',
  FORGET_MY_TOKEN_CHANGES = 'async/forget-my-token-changes',
  SCAN_FILE = 'async/scan-file',
  // the below messages are going from plugin to UI
  STARTUP = 'async/startup',
  GET_THEME_INFO = 'async/get-theme-info',
  GET_FIGMA_FONTS = 'async/get-figma-fonts',
  REMOVE_STYLES_WITHOUT_CONNECTION = 'async/remove-styles-without-connection',
  CREATE_LOCAL_VARIABLES = 'async/create-local-variables',
  CREATE_LOCAL_VARIABLES_WITHOUT_MODES = 'async/create-local-variables-without-modes',
  RESOLVE_VARIABLE_INFO = 'async/resolve-variable-info',
  ATTACH_LOCAL_VARIABLES_TO_THEME = 'async/attach-local-variables-to-theme',
  RENAME_VARIABLES = 'async/rename-variables',
  REMOVE_VARIABLES = 'async/remove-variables',
  UPDATE_VARIABLES = 'async/update-variables',
  SET_INITIAL_LOAD = 'async/set-initial-load',
  PREVIEW_REQUEST_STARTUP = 'async/preview-request-startup',
  GET_AVAILABLE_VARIABLE_COLLECTIONS = 'async/get-available-variable-collections',
  CHECK_FIGMA_ENTERPRISE = 'async/check-figma-enterprise',
}

export type AsyncMessage<T extends AsyncMessageTypes, P = unknown> = P & { type: T };

export type CredentialsAsyncMessage = AsyncMessage<AsyncMessageTypes.CREDENTIALS, {
  credential: StorageTypeCredentials;
}>;
export type CredentialsAsyncMessageResult = AsyncMessage<AsyncMessageTypes.CREDENTIALS>;

export type ChangedTabsAsyncMessage = AsyncMessage<AsyncMessageTypes.CHANGED_TABS, { requiresSelectionValues: boolean; }>;
export type ChangedTabsAsyncMessageResult = AsyncMessage<AsyncMessageTypes.CHANGED_TABS>;

export type SetOnboardingExplainerSetsAsyncMessage = AsyncMessage<AsyncMessageTypes.SET_ONBOARDINGEXPLAINERSETS, { onboardingExplainerSets: boolean; }>;
export type SetOnboardingExplainerSetsAsyncMessageResult = AsyncMessage<AsyncMessageTypes.SET_ONBOARDINGEXPLAINERSETS>;

export type SetOnboardingExplainerExportSetsAsyncMessage = AsyncMessage<AsyncMessageTypes.SET_ONBOARDINGEXPLAINEREXPORTSETS, { onboardingExplainerExportSets: boolean; }>;
export type SetOnboardingExplainerExportSetsAsyncMessageResult = AsyncMessage<AsyncMessageTypes.SET_ONBOARDINGEXPLAINEREXPORTSETS>;

export type SetOnboardingExplainerSyncProvidersAsyncMessage = AsyncMessage<AsyncMessageTypes.SET_ONBOARDINGEXPLAINERSYNCPROVIDERS, { onboardingExplainerSyncProviders: boolean; }>;
export type SetOnboardingExplainerSyncProvidersAsyncMessageResult = AsyncMessage<AsyncMessageTypes.SET_ONBOARDINGEXPLAINERSYNCPROVIDERS>;

export type SetOnboardingExplainerInspectAsyncMessage = AsyncMessage<AsyncMessageTypes.SET_ONBOARDINGEXPLAINERINSPECT, { onboardingExplainerInspect: boolean; }>;
export type SetOnboardingExplainerInspectAsyncMessageResult = AsyncMessage<AsyncMessageTypes.SET_ONBOARDINGEXPLAINERINSPECT>;

export type RemoveSingleCredentialAsyncMessage = AsyncMessage<AsyncMessageTypes.REMOVE_SINGLE_CREDENTIAL, { context: StorageTypeCredentials; }>;
export type RemoveSingleCredentialAsyncMessageResult = AsyncMessage<AsyncMessageTypes.REMOVE_SINGLE_CREDENTIAL>;

export type SetStorageTypeAsyncMessage = AsyncMessage<AsyncMessageTypes.SET_STORAGE_TYPE, { storageType: StorageType; }>;
export type SetStorageTypeAsyncMessageResult = AsyncMessage<AsyncMessageTypes.SET_STORAGE_TYPE>;

export type SetNodeDataAsyncMessage = AsyncMessage<AsyncMessageTypes.SET_NODE_DATA, { values: NodeTokenRefMap; tokens: AnyTokenList; settings: SettingsState; }>;
export type SetNodeDataAsyncMessageResult = AsyncMessage<AsyncMessageTypes.SET_NODE_DATA>;

export type RemoveTokensByValueAsyncMessage = AsyncMessage<AsyncMessageTypes.REMOVE_TOKENS_BY_VALUE, {
  tokensToRemove: { nodes: NodeInfo[]; property: Properties }[];
}>;
export type RemoveTokensByValueAsyncMessageResult = AsyncMessage<AsyncMessageTypes.REMOVE_TOKENS_BY_VALUE>;

export type SetNoneValuesOnNodeAsyncMessage = AsyncMessage<AsyncMessageTypes.SET_NONE_VALUES_ON_NODE, {
  tokensToSet: { nodes: NodeInfo[]; property: Properties }[];
  tokens: AnyTokenList
}>;
export type SetNoneValuesOnNodeAsyncMessageResult = AsyncMessage<AsyncMessageTypes.SET_NONE_VALUES_ON_NODE>;

export type RemapTokensAsyncMessage = AsyncMessage<AsyncMessageTypes.REMAP_TOKENS, {
  oldName: string;
  newName: string;
  updateMode: UpdateMode;
  category?: Properties | TokenTypes;
  tokens?: AnyTokenList;
  settings?: SettingsState;
}>;
export type RemapTokensMessageAsyncResult = AsyncMessage<AsyncMessageTypes.REMAP_TOKENS>;

export type BulkRemapTokensAsyncMessage = AsyncMessage<AsyncMessageTypes.BULK_REMAP_TOKENS, {
  oldName: string;
  newName: string;
  updateMode: UpdateMode;
  useRegex: boolean;
}>;
export type BulkRemapTokensMessageAsyncResult = AsyncMessage<AsyncMessageTypes.BULK_REMAP_TOKENS>;

export type GotoNodeAsyncMessage = AsyncMessage<AsyncMessageTypes.GOTO_NODE, {
  id: string;
}>;
export type GotoNodeMessageAsyncResult = AsyncMessage<AsyncMessageTypes.GOTO_NODE>;

export type SelectNodesAsyncMessage = AsyncMessage<AsyncMessageTypes.SELECT_NODES, { ids: string[] }>;
export type SelectNodesMessageAsyncResult = AsyncMessage<AsyncMessageTypes.SELECT_NODES>;

export type PullStylesAsyncMessage = AsyncMessage<AsyncMessageTypes.PULL_STYLES, { styleTypes: PullStyleOptions; }>;
export type PullStylesAsyncMessageResult = AsyncMessage<AsyncMessageTypes.PULL_STYLES>;

export type PullVariablesAsyncMessage = AsyncMessage<AsyncMessageTypes.PULL_VARIABLES, {
  options: PullVariablesOptions;
  themes: ThemeObjectsList;
  proUser: boolean;
}>;
export type PullVariablesMessageResult = AsyncMessage<AsyncMessageTypes.PULL_VARIABLES>;

export type NotifyAsyncMessage = AsyncMessage<AsyncMessageTypes.NOTIFY, {
  msg: string;
  opts: {
    error?: boolean
  };
}>;
export type NotifyAsyncMessageResult = AsyncMessage<AsyncMessageTypes.NOTIFY>;

export type ResizeWindowAsyncMessage = AsyncMessage<AsyncMessageTypes.RESIZE_WINDOW, {
  width: number;
  height: number;
}>;
export type ResizeWindowAsyncMessageResult = AsyncMessage<AsyncMessageTypes.RESIZE_WINDOW>;

export type CancelOperationAsyncMessage = AsyncMessage<AsyncMessageTypes.CANCEL_OPERATION>;
export type CancelOperationAsyncMessageResult = AsyncMessage<AsyncMessageTypes.CANCEL_OPERATION>;

export type SetShowEmptyGroupsAsyncMessage = AsyncMessage<AsyncMessageTypes.SET_SHOW_EMPTY_GROUPS, { showEmptyGroups: boolean; }>;
export type SetShowEmptyGroupsAsyncMessageResult = AsyncMessage<AsyncMessageTypes.SET_SHOW_EMPTY_GROUPS>;

export type SetHideDeprecatedTokensAsyncMessage = AsyncMessage<AsyncMessageTypes.SET_HIDE_DEPRECATED_TOKENS, { hideDeprecatedTokens: boolean; }>;
export type SetHideDeprecatedTokensAsyncMessageResult = AsyncMessage<AsyncMessageTypes.SET_HIDE_DEPRECATED_TOKENS>;

export type SetUiAsyncMessage = AsyncMessage<AsyncMessageTypes.SET_UI, SettingsState>;
export type SetUiAsyncMessageResult = AsyncMessage<AsyncMessageTypes.SET_UI>;

export type CreateAnnotationAsyncMessage = AsyncMessage<AsyncMessageTypes.CREATE_ANNOTATION, {
  tokens: SelectionValue;
  direction: Direction;
}>;
export type CreateAnnotationAsyncMessageResult = AsyncMessage<AsyncMessageTypes.CREATE_ANNOTATION>;

export type CreateLivingDocumentationAsyncMessage = AsyncMessage<AsyncMessageTypes.CREATE_LIVING_DOCUMENTATION, {
  tokenSet: string;
  startsWith: string;
  applyTokens: boolean;
  resolvedTokens: AnyTokenList;
  useRegex?: boolean;
}>;
export type CreateLivingDocumentationAsyncMessageResult = AsyncMessage<AsyncMessageTypes.CREATE_LIVING_DOCUMENTATION>;

export type CreateStylesAsyncMessage = AsyncMessage<AsyncMessageTypes.CREATE_STYLES, {
  tokens: AnyTokenList;
  sourceTokens: AnyTokenList;
  settings: SettingsState;
  selectedTheme?: ThemeObject;
}>;
export type CreateStylesAsyncMessageResult = AsyncMessage<AsyncMessageTypes.CREATE_STYLES, {
  styleIds: Record<string, string>;
}>;

export type RenameStylesAsyncMessage = AsyncMessage<AsyncMessageTypes.RENAME_STYLES, {
  tokensToRename: TokensToRenamePayload[];
  parent: string;
  settings: Partial<SettingsState>;
}>;
export type RenameStylesAsyncMessageResult = AsyncMessage<AsyncMessageTypes.RENAME_STYLES, {
  styleIds: string[];
}>;

export type RemoveStylesAsyncMessage = AsyncMessage<AsyncMessageTypes.REMOVE_STYLES, {
  token: DeleteTokenPayload;
  settings: Partial<SettingsState>;
}>;
export type RemoveStylesAsyncMessageResult = AsyncMessage<AsyncMessageTypes.REMOVE_STYLES, {
  styleIds: string[];
}>;

export type UpdateAsyncMessage = AsyncMessage<AsyncMessageTypes.UPDATE, {
  tokenValues: Record<string, AnyTokenList>;
  tokens: AnyTokenList | null;
  themes: ThemeObjectsList
  compressedTokens: string;
  compressedThemes: string;
  updatedAt: string;
  settings: SettingsState;
  usedTokenSet: UsedTokenSetsMap;
  activeTheme: Record<string, string>;
  checkForChanges?: boolean
  shouldSwapStyles?: boolean;
  collapsedTokenSets: string[];
  tokenFormat: TokenFormatOptions;
  storageProvider: StorageProviderType;
  storageSize: number;
}>;
export type UpdateAsyncMessageResult = AsyncMessage<AsyncMessageTypes.UPDATE, {
  nodes: number
}>;

export type UpdateCheckForChangesAsyncMessage = AsyncMessage<AsyncMessageTypes.UPDATE_CHECK_FOR_CHANGES, {
  checkForChanges: boolean;
}>;
export type UpdateCheckForChangesAsyncMessageResult = AsyncMessage<AsyncMessageTypes.UPDATE_CHECK_FOR_CHANGES>;

export type SetLicenseKeyMessage = AsyncMessage<AsyncMessageTypes.SET_LICENSE_KEY, {
  licenseKey: string | null
}>;
export type SetLicenseKeyMessageResult = AsyncMessage<AsyncMessageTypes.SET_LICENSE_KEY>;

export type SetInitialLoadMessage = AsyncMessage<AsyncMessageTypes.SET_INITIAL_LOAD, {
  initialLoad: boolean | null
}>;
export type SetInitialLoadMessageResult = AsyncMessage<AsyncMessageTypes.SET_INITIAL_LOAD>;

export type AttachLocalStylesToTheme = AsyncMessage<AsyncMessageTypes.ATTACH_LOCAL_STYLES_TO_THEME, {
  theme: ThemeObject
  tokens: Record<string, AnyTokenList>
  category: 'typography' | 'colors' | 'effects' | 'gradients' | 'all'
  settings?: Partial<SettingsState>
}>;
export type AttachLocalStylesToThemeResult = AsyncMessage<AsyncMessageTypes.ATTACH_LOCAL_STYLES_TO_THEME, ThemeObject>;

export type ResolveStyleInfo = AsyncMessage<AsyncMessageTypes.RESOLVE_STYLE_INFO, {
  styleIds: string[]
}>;
export type ResolveStyleInfoResult = AsyncMessage<AsyncMessageTypes.RESOLVE_STYLE_INFO, {
  resolvedValues: {
    id: string
    key?: string
    name?: string
  }[];
}>;

export type GetThemeInfoMessage = AsyncMessage<AsyncMessageTypes.GET_THEME_INFO>;
export type GetThemeInfoMessageResult = AsyncMessage<AsyncMessageTypes.GET_THEME_INFO, {
  activeTheme: Record<string, string>
  themes: ThemeObjectsList
}>;

export type StartupMessage = AsyncMessage<AsyncMessageTypes.STARTUP, (
  ReturnType<typeof startup> extends Promise<infer V> ? V : unknown
) & {
  oauthTokens?: OAuthTokens | null;
  activeOrganizationId?: string | null;
}>;
export type StartupMessageResult = AsyncMessage<AsyncMessageTypes.STARTUP>;

export type GetFigmaFontsMessage = AsyncMessage<AsyncMessageTypes.GET_FIGMA_FONTS>;
export type GetFigmaFontsMessageResult = AsyncMessage<AsyncMessageTypes.GET_FIGMA_FONTS, {
  fonts: Array<Font>
}>;

export type GetAvailableVariableCollectionsMessage = AsyncMessage<AsyncMessageTypes.GET_AVAILABLE_VARIABLE_COLLECTIONS>;
export type GetAvailableVariableCollectionsMessageResult = AsyncMessage<AsyncMessageTypes.GET_AVAILABLE_VARIABLE_COLLECTIONS, {
  collections: VariableCollectionInfo[]
}>;

export type CheckFigmaEnterpriseMessage = AsyncMessage<AsyncMessageTypes.CHECK_FIGMA_ENTERPRISE>;
export type CheckFigmaEnterpriseMessageResult = AsyncMessage<AsyncMessageTypes.CHECK_FIGMA_ENTERPRISE, {
  isFigmaEnterprise: boolean;
}>;

export type RemoveStylesWithoutConnectionMessage = AsyncMessage<AsyncMessageTypes.REMOVE_STYLES_WITHOUT_CONNECTION, {
  usedStyleIds: string[]
}>;
export type RemoveStylesWithoutConnectionResult = AsyncMessage<AsyncMessageTypes.REMOVE_STYLES_WITHOUT_CONNECTION, {
  countOfRemovedStyles: number
}>;
export type SetAuthDataMessage = AsyncMessage<AsyncMessageTypes.SET_AUTH_DATA, {
  auth: AuthData | null
}>;
export type SetAuthDataMessageResult = AsyncMessage<AsyncMessageTypes.SET_AUTH_DATA>;

export type SetOAuthTokensMessage = AsyncMessage<AsyncMessageTypes.SET_OAUTH_TOKENS, {
  oauthTokens: OAuthTokens | null;
}>;
export type SetOAuthTokensMessageResult = AsyncMessage<AsyncMessageTypes.SET_OAUTH_TOKENS>;

export type GetOAuthTokensMessage = AsyncMessage<AsyncMessageTypes.GET_OAUTH_TOKENS>;
export type GetOAuthTokensMessageResult = AsyncMessage<AsyncMessageTypes.GET_OAUTH_TOKENS, {
  oauthTokens: OAuthTokens | null;
}>;

export type SetActiveOrganizationIdMessage = AsyncMessage<AsyncMessageTypes.SET_ACTIVE_ORGANIZATION_ID, {
  activeOrganizationId: string | null;
}>;
export type SetActiveOrganizationIdMessageResult = AsyncMessage<AsyncMessageTypes.SET_ACTIVE_ORGANIZATION_ID>;

export type SetUsedEmailMessage = AsyncMessage<AsyncMessageTypes.SET_USED_EMAIL, {
  email: string | undefined
}>;

export type SetUsedEmailMessageResult = AsyncMessage<AsyncMessageTypes.SET_USED_EMAIL>;

export type CreateLocalVariablesAsyncMessage = AsyncMessage<AsyncMessageTypes.CREATE_LOCAL_VARIABLES, {
  tokens: Record<string, AnyTokenList>;
  settings: SettingsState,
  selectedThemes?: string[]
  // Keyed by theme.id — one flat delta per mode, so multi-mode export writes
  // per-mode values instead of clobbering every mode with the active theme.
  serverResolvedTokens?: Record<string, Record<string, string>> | null;
}>;
export type CreateLocalVariablesAsyncMessageResult = AsyncMessage<AsyncMessageTypes.CREATE_LOCAL_VARIABLES, {
  variableIds: Record<string, LocalVariableInfo>
  totalVariables: number
}>;

export type CreateLocalVariablesWithoutModesAsyncMessage = AsyncMessage<AsyncMessageTypes.CREATE_LOCAL_VARIABLES_WITHOUT_MODES, {
  tokens: Record<string, AnyTokenList>;
  settings: SettingsState,
  selectedSets: ExportTokenSet[]
  serverResolvedTokens?: Record<string, string> | null;
}>;
export type CreateLocalVariablesWithoutModesAsyncMessageResult = AsyncMessage<AsyncMessageTypes.CREATE_LOCAL_VARIABLES_WITHOUT_MODES, {
  variableIds: Record<string, LocalVariableInfo>
  totalVariables: number
}>;

export type ResolveVariableInfo = AsyncMessage<AsyncMessageTypes.RESOLVE_VARIABLE_INFO, {
  variableIds: string[]
}>;
export type ResolveVariableInfoResult = AsyncMessage<AsyncMessageTypes.RESOLVE_VARIABLE_INFO, {
  resolvedValues: Record<string, ResolvedVariableInfo>;
}>;

export type AttachLocalVariablesToTheme = AsyncMessage<AsyncMessageTypes.ATTACH_LOCAL_VARIABLES_TO_THEME, {
  theme: ThemeObject
  tokens: Record<string, AnyTokenList>
}>;
export type AttachLocalVariablesToThemeResult = AsyncMessage<AsyncMessageTypes.ATTACH_LOCAL_VARIABLES_TO_THEME, {
  variableInfo: LocalVariableInfo | null
}>;

export type RenameVariablesAsyncMessage = AsyncMessage<AsyncMessageTypes.RENAME_VARIABLES, {
  tokens: {
    oldName: string;
    newName: string;
  }[]
}>;
export type RenameVariablesAsyncMessageResult = AsyncMessage<AsyncMessageTypes.RENAME_VARIABLES, {
  renameVariableToken: RenameVariableToken[];
}>;

export type RemoveVariablesAsyncMessage = AsyncMessage<AsyncMessageTypes.REMOVE_VARIABLES, {
  variableKeys: string[];
}>;
export type RemoveVariablesAsyncMessageResult = AsyncMessage<AsyncMessageTypes.REMOVE_VARIABLES, {
  variableKeys: string[];
}>;

export type UpdateVariablesAsyncMessage = AsyncMessage<AsyncMessageTypes.UPDATE_VARIABLES, {
  payload: UpdateTokenVariablePayload
}>;
export type UpdateVariablesAsyncMessageResult = AsyncMessage<AsyncMessageTypes.UPDATE_VARIABLES>;

export type RemoveRelaunchDataMessage = AsyncMessage<
AsyncMessageTypes.REMOVE_RELAUNCH_DATA,
{
  area: UpdateMode;
}
>;
export type RemoveRelaunchDataMessageResult = AsyncMessage<AsyncMessageTypes.REMOVE_RELAUNCH_DATA>;

export type SetVariableExportSettingsMessage = AsyncMessage<AsyncMessageTypes.SET_VARIABLE_EXPORT_SETTINGS, {
  settings: string;
}>;
export type SetVariableExportSettingsMessageResult = AsyncMessage<AsyncMessageTypes.SET_VARIABLE_EXPORT_SETTINGS>;

export type SetSelectedExportThemesMessage = AsyncMessage<AsyncMessageTypes.SET_SELECTED_EXPORT_THEMES, {
  themes: string;
}>;
export type SetSelectedExportThemesMessageResult = AsyncMessage<AsyncMessageTypes.SET_SELECTED_EXPORT_THEMES>;

export type PreviewRequestStartupAsyncMessage = AsyncMessage<AsyncMessageTypes.PREVIEW_REQUEST_STARTUP>;
export type PreviewRequestStartupAsyncMessageResult = AsyncMessage<AsyncMessageTypes.PREVIEW_REQUEST_STARTUP>;

export type TakeFigmaSnapshotMessage = AsyncMessage<AsyncMessageTypes.TAKE_FIGMA_SNAPSHOT>;
export type TakeFigmaSnapshotMessageResult = AsyncMessage<AsyncMessageTypes.TAKE_FIGMA_SNAPSHOT, { snapshotId: string }>;

export type GetFigmaWriteReceiptMessage = AsyncMessage<AsyncMessageTypes.GET_FIGMA_WRITE_RECEIPT, { snapshotId: string }>;
export type GetFigmaWriteReceiptMessageResult = AsyncMessage<AsyncMessageTypes.GET_FIGMA_WRITE_RECEIPT, { receipt: FigmaWriteReceipt | null }>;

export type UndoFigmaWriteMessage = AsyncMessage<AsyncMessageTypes.UNDO_FIGMA_WRITE, {
  snapshotId: string;
  // The export record from before the write, put back with the file.
  previousRecord: ExportRecord | null;
}>;
export type UndoFigmaWriteMessageResult = AsyncMessage<AsyncMessageTypes.UNDO_FIGMA_WRITE, { result: FigmaWriteUndoResult | null }>;

export type GetExportRecordMessage = AsyncMessage<AsyncMessageTypes.GET_EXPORT_RECORD>;
export type GetExportRecordMessageResult = AsyncMessage<AsyncMessageTypes.GET_EXPORT_RECORD, { record: ExportRecord | null }>;

export type SetExportRecordMessage = AsyncMessage<AsyncMessageTypes.SET_EXPORT_RECORD, { record: ExportRecord }>;
export type SetExportRecordMessageResult = AsyncMessage<AsyncMessageTypes.SET_EXPORT_RECORD>;

export type RecordTokenChangesMessage = AsyncMessage<AsyncMessageTypes.RECORD_TOKEN_CHANGES, {
  fingerprints: TokenFingerprints;
  // False for a pull or a loaded example: those change tokens, but the person didn't edit them.
  isEdit: boolean;
}>;
export type RecordTokenChangesMessageResult = AsyncMessage<AsyncMessageTypes.RECORD_TOKEN_CHANGES>;

export type GetTokenChangesMessage = AsyncMessage<AsyncMessageTypes.GET_TOKEN_CHANGES>;
export type GetTokenChangesMessageResult = AsyncMessage<AsyncMessageTypes.GET_TOKEN_CHANGES, { changes: TokenChangesSinceSeen }>;

export type MarkTokenChangesSeenMessage = AsyncMessage<AsyncMessageTypes.MARK_TOKEN_CHANGES_SEEN>;
export type MarkTokenChangesSeenMessageResult = AsyncMessage<AsyncMessageTypes.MARK_TOKEN_CHANGES_SEEN>;

export type ForgetMyTokenChangesMessage = AsyncMessage<AsyncMessageTypes.FORGET_MY_TOKEN_CHANGES>;
export type ForgetMyTokenChangesMessageResult = AsyncMessage<AsyncMessageTypes.FORGET_MY_TOKEN_CHANGES>;

export type ScanFileMessage = AsyncMessage<AsyncMessageTypes.SCAN_FILE>;
export type ScanFileMessageResult = AsyncMessage<AsyncMessageTypes.SCAN_FILE, { scan: FileScan }>;

export type AsyncMessages =
  | TakeFigmaSnapshotMessage
  | GetFigmaWriteReceiptMessage
  | UndoFigmaWriteMessage
  | GetExportRecordMessage
  | SetExportRecordMessage
  | RecordTokenChangesMessage
  | GetTokenChangesMessage
  | MarkTokenChangesSeenMessage
  | ForgetMyTokenChangesMessage
  | ScanFileMessage
  | CreateStylesAsyncMessage
  | RenameStylesAsyncMessage
  | RemoveStylesAsyncMessage
  | CredentialsAsyncMessage
  | ChangedTabsAsyncMessage
  | RemoveSingleCredentialAsyncMessage
  | SetStorageTypeAsyncMessage
  | SetOnboardingExplainerSetsAsyncMessage
  | SetOnboardingExplainerExportSetsAsyncMessage
  | SetOnboardingExplainerInspectAsyncMessage
  | SetOnboardingExplainerSyncProvidersAsyncMessage
  | SetNodeDataAsyncMessage
  | RemoveTokensByValueAsyncMessage
  | RemapTokensAsyncMessage
  | BulkRemapTokensAsyncMessage
  | GotoNodeAsyncMessage
  | SelectNodesAsyncMessage
  | PullStylesAsyncMessage
  | PullVariablesAsyncMessage
  | NotifyAsyncMessage
  | ResizeWindowAsyncMessage
  | CancelOperationAsyncMessage
  | SetShowEmptyGroupsAsyncMessage
  | SetHideDeprecatedTokensAsyncMessage
  | SetUiAsyncMessage
  | CreateAnnotationAsyncMessage
  | CreateLivingDocumentationAsyncMessage
  | UpdateAsyncMessage
  | UpdateCheckForChangesAsyncMessage
  | GetThemeInfoMessage
  | SetLicenseKeyMessage
  | SetInitialLoadMessage
  | StartupMessage
  | AttachLocalStylesToTheme
  | ResolveStyleInfo
  | SetNoneValuesOnNodeAsyncMessage
  | GetFigmaFontsMessage
  | GetAvailableVariableCollectionsMessage
  | CheckFigmaEnterpriseMessage
  | SetAuthDataMessage
  | SetUsedEmailMessage
  | CreateLocalVariablesAsyncMessage
  | CreateLocalVariablesWithoutModesAsyncMessage
  | ResolveVariableInfo
  | AttachLocalVariablesToTheme
  | RenameVariablesAsyncMessage
  | RemoveVariablesAsyncMessage
  | UpdateVariablesAsyncMessage
  | PreviewRequestStartupAsyncMessage
  | RemoveRelaunchDataMessage
  | RemoveStylesWithoutConnectionMessage
  | SetVariableExportSettingsMessage
  | SetSelectedExportThemesMessage
  | SetOAuthTokensMessage
  | GetOAuthTokensMessage
  | SetActiveOrganizationIdMessage;

export type AsyncMessageResults =
  | TakeFigmaSnapshotMessageResult
  | GetFigmaWriteReceiptMessageResult
  | UndoFigmaWriteMessageResult
  | GetExportRecordMessageResult
  | SetExportRecordMessageResult
  | RecordTokenChangesMessageResult
  | GetTokenChangesMessageResult
  | MarkTokenChangesSeenMessageResult
  | ForgetMyTokenChangesMessageResult
  | ScanFileMessageResult
  | CreateStylesAsyncMessageResult
  | RenameStylesAsyncMessageResult
  | RemoveStylesAsyncMessageResult
  | CredentialsAsyncMessageResult
  | ChangedTabsAsyncMessageResult
  | RemoveSingleCredentialAsyncMessageResult
  | SetStorageTypeAsyncMessageResult
  | SetOnboardingExplainerSetsAsyncMessageResult
  | SetOnboardingExplainerExportSetsAsyncMessageResult
  | SetOnboardingExplainerSyncProvidersAsyncMessageResult
  | SetOnboardingExplainerInspectAsyncMessageResult
  | SetNodeDataAsyncMessageResult
  | RemoveTokensByValueAsyncMessageResult
  | RemapTokensMessageAsyncResult
  | BulkRemapTokensMessageAsyncResult
  | GotoNodeMessageAsyncResult
  | SelectNodesMessageAsyncResult
  | PullStylesAsyncMessageResult
  | PullVariablesMessageResult
  | NotifyAsyncMessageResult
  | ResizeWindowAsyncMessageResult
  | CancelOperationAsyncMessage
  | SetShowEmptyGroupsAsyncMessageResult
  | SetHideDeprecatedTokensAsyncMessageResult
  | SetUiAsyncMessageResult
  | CreateAnnotationAsyncMessageResult
  | CreateLivingDocumentationAsyncMessageResult
  | UpdateAsyncMessageResult
  | UpdateCheckForChangesAsyncMessageResult
  | GetThemeInfoMessageResult
  | SetLicenseKeyMessageResult
  | SetInitialLoadMessageResult
  | StartupMessageResult
  | AttachLocalStylesToThemeResult
  | ResolveStyleInfoResult
  | SetNoneValuesOnNodeAsyncMessageResult
  | GetFigmaFontsMessageResult
  | GetAvailableVariableCollectionsMessageResult
  | CheckFigmaEnterpriseMessageResult
  | SetAuthDataMessageResult
  | SetUsedEmailMessageResult
  | CreateLocalVariablesAsyncMessageResult
  | CreateLocalVariablesWithoutModesAsyncMessageResult
  | ResolveVariableInfoResult
  | AttachLocalVariablesToThemeResult
  | RenameVariablesAsyncMessageResult
  | RemoveVariablesAsyncMessageResult
  | UpdateVariablesAsyncMessageResult
  | PreviewRequestStartupAsyncMessageResult
  | RemoveRelaunchDataMessageResult
  | RemoveStylesWithoutConnectionResult
  | SetVariableExportSettingsMessageResult
  | SetSelectedExportThemesMessageResult
  | SetOAuthTokensMessageResult
  | GetOAuthTokensMessageResult
  | SetActiveOrganizationIdMessageResult;

export type AsyncMessagesMap = {
  [K in AsyncMessageTypes]: Extract<AsyncMessages, { type: K }>
};
export type AsyncMessageResultsMap = {
  [K in AsyncMessageTypes]: Extract<AsyncMessageResults, { type: K }>
};
