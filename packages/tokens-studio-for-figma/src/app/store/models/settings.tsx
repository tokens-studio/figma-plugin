/* eslint-disable import/prefer-default-export */
import { createModel, RematchRootState } from '@rematch/core';
import i18next from 'i18next';
import { fieldReducer } from './fieldReducer';
import { track } from '@/utils/analytics';
import { RootModel } from '@/types/RootModel';
import { UpdateMode } from '@/constants/UpdateMode';
import { AsyncMessageTypes } from '@/types/AsyncMessages';
import { AsyncMessageChannel } from '@/AsyncMessageChannel';
import { defaultBaseFontSize } from '@/constants/defaultBaseFontSize';
import { setupReplay } from '@/app/sentry';
import { ApplyVariablesStylesOrRawValues } from '@/constants/ApplyVariablesStyleOrder';

type WindowSettingsType = {
  width: number;
  height: number;
  isMinimized: boolean;
};

type TokenModeType = 'object' | 'array';

export interface SettingsState {
  language: string,
  uiWindow?: WindowSettingsType;
  updateMode: UpdateMode;
  updateRemote: boolean;
  updateOnChange?: boolean;
  applyVariablesStylesOrRawValue?: ApplyVariablesStylesOrRawValues;
  tokenType?: TokenModeType;
  inspectDeep: boolean;
  shouldSwapStyles: boolean;
  shouldSwapFigmaModes: boolean;
  shouldUpdateStyles: boolean;
  baseFontSize: string;
  aliasBaseFontSize: string;
  /**
   * Whether the user has opted in for session recording in Sentry
  */
  sessionRecording: boolean;
  storeTokenIdInJsonEditor: boolean;
  /*
   * Export styles and variables options
  */
  variablesColor: boolean;
  variablesString: boolean;
  variablesNumber: boolean;
  variablesBoolean: boolean;
  variablesMotion: boolean;
  stylesColor: boolean;
  stylesTypography: boolean;
  stylesEffect: boolean;
  stylesGradient: boolean;
  ignoreFirstPartForStyles?: boolean;
  prefixStylesWithThemeName?: boolean;
  createStylesWithVariableReferences?: boolean;
  renameExistingStylesAndVariables?: boolean;
  removeStylesAndVariablesWithoutConnection?: boolean;
  exportExtendedCollections?: boolean;
  autoApplyThemeOnDrop?: boolean;
  seenGenericVersionedHeaderMigrationDialog?: boolean;
  seenTermsUpdate2026?: boolean;
  seenTermsUpdate2026Subprocessors?: boolean;
  bitbucketSecurityNoticeViews2026?: number;
}

const setUI = (state: SettingsState) => {
  AsyncMessageChannel.ReactInstance.message({
    type: AsyncMessageTypes.SET_UI,
    ...state,
  });
};

const setField = fieldReducer<SettingsState>();
type SettingsRoot = RematchRootState<RootModel>;

function persistSettings(_payload: unknown, root: SettingsRoot) {
  setUI(root.settings);
}

function saveVariableExportSettings(_payload: unknown, { settings }: SettingsRoot) {
  const {
    ignoreFirstPartForStyles, prefixStylesWithThemeName, createStylesWithVariableReferences,
    renameExistingStylesAndVariables, removeStylesAndVariablesWithoutConnection,
  } = settings;
  AsyncMessageChannel.ReactInstance.message({
    type: AsyncMessageTypes.SET_VARIABLE_EXPORT_SETTINGS,
    settings: JSON.stringify({
      ignoreFirstPartForStyles,
      prefixStylesWithThemeName,
      createStylesWithVariableReferences,
      renameExistingStylesAndVariables,
      removeStylesAndVariablesWithoutConnection,
    }),
  });
}

function persistExportSettings(payload: unknown, root: SettingsRoot) {
  persistSettings(payload, root);
  saveVariableExportSettings(payload, root);
}

export const settings = createModel<RootModel>()({
  state: {
    uiWindow: {
      width: 400,
      height: 600,
      isMinimized: false,
    },
    seenGenericVersionedHeaderMigrationDialog: false,
    seenTermsUpdate2026: false,
    seenTermsUpdate2026Subprocessors: false,
    bitbucketSecurityNoticeViews2026: 0,
    language: 'en',
    sessionRecording: false,
    updateMode: UpdateMode.SELECTION,
    updateRemote: true,
    updateOnChange: false,
    applyVariablesStylesOrRawValue: ApplyVariablesStylesOrRawValues.VARIABLES_STYLES,
    tokenType: 'object',
    ignoreFirstPartForStyles: false,
    prefixStylesWithThemeName: false,
    renameExistingStylesAndVariables: false,
    removeStylesAndVariablesWithoutConnection: false,
    createStylesWithVariableReferences: false,
    exportExtendedCollections: false,
    autoApplyThemeOnDrop: false,
    inspectDeep: false,
    shouldSwapStyles: false,
    shouldSwapFigmaModes: false,
    shouldUpdateStyles: false,
    baseFontSize: defaultBaseFontSize,
    aliasBaseFontSize: defaultBaseFontSize,
    storeTokenIdInJsonEditor: false,
    variablesColor: true,
    variablesString: true,
    variablesNumber: true,
    variablesBoolean: true,
    variablesMotion: true,
    stylesColor: true,
    stylesTypography: true,
    stylesEffect: true,
    stylesGradient: false,
  } as SettingsState,
  reducers: {
    setCreateStylesWithVariableReferences: setField('createStylesWithVariableReferences'),
    setExportExtendedCollections: setField('exportExtendedCollections'),
    setIgnoreFirstPartForStyles: setField('ignoreFirstPartForStyles'),
    setPrefixStylesWithThemeName: setField('prefixStylesWithThemeName'),
    setRemoveStylesAndVariablesWithoutConnection: setField('removeStylesAndVariablesWithoutConnection'),
    setRenameExistingStylesAndVariables: setField('renameExistingStylesAndVariables'),
    setStylesColor: setField('stylesColor'),
    setStylesEffect: setField('stylesEffect'),
    setStylesGradient: setField('stylesGradient'),
    setStylesTypography: setField('stylesTypography'),
    setVariablesBoolean: setField('variablesBoolean'),
    setVariablesColor: setField('variablesColor'),
    setVariablesMotion: setField('variablesMotion'),
    setVariablesNumber: setField('variablesNumber'),
    setVariablesString: setField('variablesString'),
    setSessionRecording(state, payload: boolean) {
      if (payload) {
        // Setup the session recording if it's not already setup
        setupReplay();
      }

      return {
        ...state,
        sessionRecording: payload,
      };
    },
    setInspectDeep: setField('inspectDeep'),
    setLanguage: setField('language'),
    setWindowSize(state, payload: { width: number; height: number }) {
      return {
        ...state,
        uiWindow: {
          isMinimized: state.uiWindow?.isMinimized ?? false,
          width: payload.width,
          height: payload.height,
        },
      };
    },
    setMinimizePluginWindow(state, payload: { isMinimized: boolean; width: number; height: number }) {
      track('Minimized plugin');
      return {
        ...state,
        uiWindow: {
          width: payload.width,
          height: payload.height,
          isMinimized: payload.isMinimized,
        },
      };
    },
    setUISettings(state, payload: SettingsState) {
      // track ui setting to see usage
      track('ignoreFirstPart', { isSet: payload.ignoreFirstPartForStyles });

      if (payload.sessionRecording) {
        // Setup the initial session recording
        setupReplay();
      }

      return {
        ...state,
        ...payload,
      };
    },
    setBaseFontSize: setField('baseFontSize'),
    setAliasBaseFontSize: setField('aliasBaseFontSize'),
    triggerWindowChange(state) {
      setUI(state);
      return state;
    },
    setUpdateMode: setField('updateMode'),
    setUpdateRemote: setField('updateRemote'),
    setUpdateOnChange: setField('updateOnChange'),
    setApplyVariablesStyleOrRawValue: setField('applyVariablesStylesOrRawValue'),
    setShouldSwapStyles: setField('shouldSwapStyles'),
    setShouldUpdateStyles: setField('shouldUpdateStyles'),
    setTokenType: setField('tokenType'),
    setStoreTokenIdInJsonEditorSelector: setField('storeTokenIdInJsonEditor'),
    setAutoApplyThemeOnDrop: setField('autoApplyThemeOnDrop'),
    setShouldSwapFigmaModes: setField('shouldSwapFigmaModes'),
    setSeenTermsUpdate2026: setField('seenTermsUpdate2026'),
    setSeenTermsUpdate2026Subprocessors: setField('seenTermsUpdate2026Subprocessors'),
    setBitbucketSecurityNoticeViews2026: setField('bitbucketSecurityNoticeViews2026'),
    setSeenGenericVersionedHeaderMigrationDialog: setField('seenGenericVersionedHeaderMigrationDialog'),
  },
  effects: () => ({
    setLanguage: (payload: string, rootState) => {
      i18next.changeLanguage(payload);
      setUI(rootState.settings);
    },
    setWindowSize: (payload) => {
      AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.RESIZE_WINDOW,
        width: payload.width,
        height: payload.height,
      });
    },
    setMinimizePluginWindow: (payload) => {
      AsyncMessageChannel.ReactInstance.message({
        type: AsyncMessageTypes.RESIZE_WINDOW,
        width: payload.isMinimized ? 50 : payload.width,
        height: payload.isMinimized ? 50 : payload.height,
      });
    },
    setShouldSwapStyles: persistSettings,
    setShouldSwapFigmaModes: persistSettings,
    setShouldUpdateStyles: persistSettings,
    setUpdateMode: persistSettings,
    setUpdateRemote: persistSettings,
    setUpdateOnChange: persistSettings,
    setApplyVariablesStyleOrRawValue: persistSettings,
    setInspectDeep: persistSettings,
    setUISettings: persistSettings,
    setSessionRecording: persistSettings,
    setBaseFontSize: persistSettings,
    setAliasBaseFontSize: persistSettings,
    setStoreTokenIdInJsonEditorSelector: persistSettings,
    setAutoApplyThemeOnDrop: persistSettings,
    setSeenGenericVersionedHeaderMigrationDialog: persistSettings,
    setSeenTermsUpdate2026: persistSettings,
    setSeenTermsUpdate2026Subprocessors: persistSettings,
    setBitbucketSecurityNoticeViews2026: persistSettings,
    setCreateStylesWithVariableReferences: persistExportSettings,
    setExportExtendedCollections: persistSettings,
    setIgnoreFirstPartForStyles: persistExportSettings,
    setPrefixStylesWithThemeName: persistExportSettings,
    setRemoveStylesAndVariablesWithoutConnection: persistExportSettings,
    setRenameExistingStylesAndVariables: persistExportSettings,
    setStylesTypography: persistSettings,
    setStylesColor: persistSettings,
    setStylesEffect: persistSettings,
    setStylesGradient: persistSettings,
    setVariablesBoolean: persistSettings,
    setVariablesColor: persistSettings,
    setVariablesMotion: persistSettings,
    setVariablesNumber: persistSettings,
    setVariablesString: persistSettings,
    saveVariableExportSettings,
  }),
});
