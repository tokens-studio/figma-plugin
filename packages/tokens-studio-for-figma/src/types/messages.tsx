import type { BackgroundJob } from '@/app/store/models/uiState';
import type { SelectionGroup } from './SelectionGroup';
import type { SelectionValue } from './SelectionValue';
import type { TokenStore } from './tokens';
import type { UpdateMode } from '@/constants/UpdateMode';
import type { StorageTypeCredentials } from './StorageType';
import { StyleToCreateToken, VariableToCreateToken } from './payloads';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';
import { ApplyVariablesStylesOrRawValues } from '@/constants/ApplyVariablesStyleOrder';
import type { ThemeObjectsList } from './ThemeObjectsList';
import type { FileScanColors } from './FileScan';

export enum MessageFromPluginTypes {
  SELECTION = 'selection',
  NO_SELECTION = 'noselection',
  STYLES = 'styles',
  VARIABLES = 'variables',
  API_PROVIDERS = 'apiProviders',
  UI_SETTINGS = 'uiSettings',
  SHOW_EMPTY_GROUPS = 'show_empty_groups',
  HIDE_DEPRECATED_TOKENS = 'hide_deprecated_tokens',
  START_JOB = 'start_job',
  COMPLETE_JOB = 'complete_job',
  CLEAR_JOBS = 'clear_jobs',
  ADD_JOB_TASKS = 'add_job_tasks',
  COMPLETE_JOB_TASKS = 'complete_job_tasks',
  SET_TOKENS = 'set_tokens',
  NOTIFY_EXCEPTION = 'notify_exception',
  TRACK_FROM_PLUGIN = 'track_from_plugin',
  RENAME_COLLECTIONS_AND_MODES = 'rename_collections_and_modes',
  INSTANCES_CREATED = 'INSTANCES_CREATED',
  FILE_SCAN_PROGRESS = 'file_scan_progress',
}

export type NoSelectionFromPluginMessage = { type: MessageFromPluginTypes.NO_SELECTION };
export type SelectionFromPluginMessage = {
  type: MessageFromPluginTypes.SELECTION;
  selectionValues: SelectionGroup[];
  mainNodeSelectionValues: SelectionValue[];
  selectedNodes: number;
};
export type UiSettingsFromPluginMessage = {
  type: MessageFromPluginTypes.UI_SETTINGS;
  settings: {
    uiWindow: {
      width: number;
      height: number;
      isMinimized: boolean;
    };
    language: string,
    sessionRecording:boolean;
    updateMode: UpdateMode;
    updateRemote: boolean;
    updateOnChange: boolean;
    applyVariablesStylesOrRawValue: ApplyVariablesStylesOrRawValues;
    shouldUpdateStyles: boolean;
    variablesColor: boolean;
    variablesString: boolean;
    variablesNumber: boolean;
    variablesBoolean: boolean;
    variablesMotion: boolean;
    stylesColor: boolean;
    stylesTypography: boolean;
    stylesEffect: boolean;
    stylesGradient: boolean;
    ignoreFirstPartForStyles: boolean;
    createStylesWithVariableReferences: boolean;
    prefixStylesWithThemeName: boolean;
    renameExistingStylesAndVariables: boolean;
    removeStylesAndVariablesWithoutConnection: boolean;
    exportExtendedCollections: boolean;
    inspectDeep: boolean;
    shouldSwapStyles: boolean;
    shouldSwapFigmaModes: boolean;
    baseFontSize: string;
    aliasBaseFontSize: string;
    storeTokenIdInJsonEditor: boolean;
    tokenFormat: TokenFormatOptions;
    seenGenericVersionedHeaderMigrationDialog?: boolean;
    seenTermsUpdate2026?: boolean;
    seenTermsUpdate2026Subprocessors?: boolean;
    bitbucketSecurityNoticeViews2026?: number;
  };
};

export type ShowEmptyGroupsFromPluginMessage = {
  type: MessageFromPluginTypes.SHOW_EMPTY_GROUPS;
  showEmptyGroups: boolean;
};
export type HideDeprecatedTokensFromPluginMessage = {
  type: MessageFromPluginTypes.HIDE_DEPRECATED_TOKENS;
  hideDeprecatedTokens: boolean;
};
export type ApiProvidersFromPluginMessage = {
  type: MessageFromPluginTypes.API_PROVIDERS;
  providers: StorageTypeCredentials[];
};
export type StylesFromPluginMessage = {
  type: MessageFromPluginTypes.STYLES;
  values?: Record<string, StyleToCreateToken[]>;
};

export type VariablesFromPluginMessage = {
  type: MessageFromPluginTypes.VARIABLES;
  values?: Record<string, VariableToCreateToken[]>;
  themes?: ThemeObjectsList;
};

export type StartJobFromPluginMessage = {
  type: MessageFromPluginTypes.START_JOB;
  job: BackgroundJob;
};
export type CompleteJobFromPluginMessage = {
  type: MessageFromPluginTypes.COMPLETE_JOB;
  name: string;
};
export type ClearJobsFromPluginMessage = {
  type: MessageFromPluginTypes.CLEAR_JOBS;
};
export type AddJobTasksFromPluginMessage = {
  type: MessageFromPluginTypes.ADD_JOB_TASKS;
  name: string;
  count: number;
  expectedTimePerTask?: number;
};
export type CompleteJobTasksFromPluginMessage = {
  type: MessageFromPluginTypes.COMPLETE_JOB_TASKS;
  name: string;
  count: number;
  timePerTask?: number;
};

export type SetTokensFromPluginMessage = {
  type: MessageFromPluginTypes.SET_TOKENS;
  values: TokenStore;
};

export type NotifyExceptionFromPluginMessage = {
  type: MessageFromPluginTypes.NOTIFY_EXCEPTION;
  error: string;
  opts?: Record<string, unknown>;
};

export type TrackFromPluginMessage = {
  type: MessageFromPluginTypes.TRACK_FROM_PLUGIN;
  title: string;
  opts?: Record<string, unknown>;
};

export type RenameCollectionsAndModesMessage = {
  type: MessageFromPluginTypes.RENAME_COLLECTIONS_AND_MODES;
  renamedCollections: [string, string][];
};

export type FileScanProgressMessage = {
  type: MessageFromPluginTypes.FILE_SCAN_PROGRESS;
  scanId: string;
  colors: FileScanColors;
};

export type InstancesCreatedMessage = {
  type: MessageFromPluginTypes.INSTANCES_CREATED;
  count: number;
};

export type PostToUIMessage =
  | NoSelectionFromPluginMessage
  | SelectionFromPluginMessage
  | UiSettingsFromPluginMessage
  | ShowEmptyGroupsFromPluginMessage
  | HideDeprecatedTokensFromPluginMessage
  | ApiProvidersFromPluginMessage
  | StylesFromPluginMessage
  | VariablesFromPluginMessage
  | StartJobFromPluginMessage
  | CompleteJobFromPluginMessage
  | ClearJobsFromPluginMessage
  | AddJobTasksFromPluginMessage
  | CompleteJobTasksFromPluginMessage
  | SetTokensFromPluginMessage
  | NotifyExceptionFromPluginMessage
  | RenameCollectionsAndModesMessage
  | InstancesCreatedMessage
  | FileScanProgressMessage
  | TrackFromPluginMessage;
