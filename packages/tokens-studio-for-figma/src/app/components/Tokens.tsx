/* eslint-disable jsx-a11y/label-has-associated-control */
import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Check, Filter } from 'iconoir-react';
import { AnimatePresence, motion } from 'framer-motion';
import { ToggleGroup, IconButton, DropdownMenu } from '@tokens-studio/ui';
import { mergeTokenGroups, mergeServerResolvedTokens } from '@/utils/tokenHelpers';
import TokenListing from './TokenListing';
import TokensBottomBar from './TokensBottomBar';
import ToggleEmptyButton from './ToggleEmptyButton';
import { mappedTokens } from './createTokenObj';
import { Dispatch, RootState } from '../store';
import TokenSetSelector from './TokenSetSelector';
import TokenFilter from './TokenFilter';
import EditTokenFormModal from './EditTokenFormModal';
import JSONEditor from './JSONEditor';
import Box from './Box';
import IconListing from '@/icons/listing.svg';
import useTokens from '../store/useTokens';
import AttentionIcon from '@/icons/attention.svg';
import { TokensContext } from '@/context';
import {
  activeTokenSetSelector, aliasBaseFontSizeSelector, baseFontSizeSelector, hasUnsavedChangesSelector, manageThemesModalOpenSelector, scrollPositionSetSelector, showEditFormSelector, tokenFilterSelector, tokensSelector, tokenTypeSelector, usedTokenSetSelector, hideDeprecatedTokensSelector,
} from '@/selectors';
import { ThemeSelector } from './ThemeSelector';
import { ManageThemesModal } from './ManageThemesModal';
import { activeTokensTabSelector } from '@/selectors/activeTokensTabSelector';
import { stringTokensSelector } from '@/selectors/stringTokensSelector';
import { getAliasValue } from '@/utils/alias';
import SidebarIcon from '@/icons/sidebar.svg';
import { defaultTokenResolver } from '@/utils/TokenResolver';
import { tokenFormatSelector } from '@/selectors/tokenFormatSelector';
import { IconJson } from '@/icons';
import { storageTypeSelector } from '@/selectors/storageTypeSelector';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { TokenTypes } from '@/constants/TokenTypes';

const StatusToast = ({ open, error }: { open: boolean; error: string | null }) => {
  const [isOpen, setOpen] = React.useState(open);
  React.useEffect(() => {
    setOpen(open);
  }, [open]);

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}>
          <Box
            css={{
              position: 'absolute',
              bottom: 0,
              right: 0,
              left: 0,
              padding: '$3',
            }}
          >
            <Box
              css={{
                background: '$dangerBg',
                border: '1px solid $dangerBorder',
                color: '$dangerFg',
                fontSize: '$xsmall',
                fontWeight: '$sansBold',
                padding: '$3 $4',
                paddingLeft: 0,
                boxShadow: '$contextMenu',
                borderRadius: '$medium',
                display: 'flex',
                gap: '$2',
                width: '100%',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                wordBreak: 'break-word',
              }}
            >
              <Box css={{ flexShrink: 0 }}>
                <AttentionIcon />
              </Box>
              {error}
            </Box>
          </Box>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};

function Tokens({ isActive }: { isActive: boolean }) {
  const tokens = useSelector(tokensSelector);
  const tokenFormat = useSelector(tokenFormatSelector);
  const activeTokenSet = useSelector(activeTokenSetSelector);
  const activeTokensTab = useSelector(activeTokensTabSelector);
  const usedTokenSet = useSelector(usedTokenSetSelector);
  const stringTokens = useSelector(stringTokensSelector);
  const showEditForm = useSelector(showEditFormSelector);
  const manageThemesModalOpen = useSelector(manageThemesModalOpenSelector);
  const scrollPositionSet = useSelector(scrollPositionSetSelector);
  const hideDeprecatedTokens = useSelector(hideDeprecatedTokensSelector);
  const tokenFilter = useSelector(tokenFilterSelector);
  const aliasBaseFontSize = useSelector(aliasBaseFontSizeSelector);
  const baseFontSize = useSelector(baseFontSizeSelector);
  const hasUnsavedChanges = useSelector(hasUnsavedChangesSelector);
  const serverResolvedTokens = useSelector((state: RootState) => state.tokenState.serverResolvedTokens);
  const storageType = useSelector(storageTypeSelector);
  const dispatch = useDispatch<Dispatch>();
  const { t } = useTranslation(['tokens']);
  const [tokenSetsVisible, setTokenSetsVisible] = React.useState(true);
  const { getStringTokens } = useTokens();
  const tokenDiv = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (tokenDiv.current) {
      tokenDiv.current.addEventListener('scroll', () => {}, false);
    }
  }, []);

  React.useEffect(() => {
    if (scrollPositionSet && tokenDiv.current && typeof tokenDiv.current.scrollTo === 'function') {
      tokenDiv.current.scrollTo(0, scrollPositionSet[activeTokenSet]);
    }
  }, [activeTokenSet]);

  const resolvedTokens = React.useMemo(
    () => mergeServerResolvedTokens(
      defaultTokenResolver.setTokens(mergeTokenGroups(tokens, usedTokenSet, {}, activeTokenSet)),
      serverResolvedTokens,
    ),
    [tokens, usedTokenSet, activeTokenSet, serverResolvedTokens],
  );

  const tokenType = useSelector(tokenTypeSelector);

  const [error, setError] = React.useState<string | null>(null);

  const handleChangeJSON = React.useCallback((val: string) => {
    setError(null);
    dispatch.tokenState.setStringTokens(val);
  }, [dispatch.tokenState]);

  const memoizedTokens = React.useMemo(() => {
    if (tokens[activeTokenSet]) {
      const mapped = mappedTokens(tokens[activeTokenSet], tokenFilter).sort((a, b) => {
        if (b[1].values) {
          return 1;
        }
        if (a[1].values) {
          return -1;
        }
        return 0;
      });
      return mapped
        // Gradient tokens are only supported on the Tokens Studio platform, so
        // creating them is limited to the Studio provider. Sets that already
        // contain gradient tokens still display them for any provider.
        .filter(([key, { values }]) => (
          key !== TokenTypes.GRADIENT
          || storageType?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH
          || Boolean(values)
        ))
        .map(([key, { values, isPro, ...schema }]) => ({
          key,
          values,
          schema,
          isPro,
        }));
    }
    return [];
  }, [tokens, activeTokenSet, tokenFilter, storageType]);

  const handleToggleTokenSetsVisibility = React.useCallback(() => {
    setTokenSetsVisible(!tokenSetsVisible);
  }, [tokenSetsVisible]);

  const [activeTokensTabToggleState, setActiveTokensTabToggleState] = React.useState<'list' | 'json'>(activeTokensTab);

  const handleSetTokensTab = React.useCallback((tab: 'list' | 'json') => {
    if (tab === 'list' || tab === 'json') {
      setActiveTokensTabToggleState(tab);
      dispatch.uiState.setActiveTokensTab(tab);
    }
  }, [dispatch.uiState]);

  const handleToggleHideDeprecated = React.useCallback(() => {
    dispatch.uiState.toggleHideDeprecatedTokens(null);
  }, [dispatch]);

  const tokensContextValue = React.useMemo(() => ({
    resolvedTokens,
  }), [resolvedTokens]);

  const serializedTokens = React.useMemo(() => {
    if (activeTokensTab !== 'json') {
      return null;
    }
    return getStringTokens();
    // @README getStringTokens intentionally omitted to avoid re-running on unrelated hook identity changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTokensTab, tokens, activeTokenSet, tokenFormat, tokenType]);

  const lastSyncedSourceRef = React.useRef<{
    tokens: typeof tokens;
    activeTokenSet: typeof activeTokenSet;
    tokenFormat: typeof tokenFormat;
    tokenType: typeof tokenType;
  } | null>(null);

  React.useEffect(() => {
    const sourceChanged = !lastSyncedSourceRef.current
      || lastSyncedSourceRef.current.tokens !== tokens
      || lastSyncedSourceRef.current.activeTokenSet !== activeTokenSet
      || lastSyncedSourceRef.current.tokenFormat !== tokenFormat
      || lastSyncedSourceRef.current.tokenType !== tokenType;

    if (activeTokensTab !== 'json') {
      if (sourceChanged) {
        lastSyncedSourceRef.current = null;
        if (hasUnsavedChanges) {
          dispatch.tokenState.setHasUnsavedChanges(false);
        }
      }
      return;
    }

    if (sourceChanged && serializedTokens !== null) {
      lastSyncedSourceRef.current = {
        tokens,
        activeTokenSet,
        tokenFormat,
        tokenType,
      };
      setError(null);
      if (stringTokens !== serializedTokens) {
        dispatch.tokenState.setStringTokens(serializedTokens);
      }
      if (hasUnsavedChanges) {
        dispatch.tokenState.setHasUnsavedChanges(false);
      }
      return;
    }

    if (serializedTokens !== null) {
      const nextHasUnsavedChanges = serializedTokens !== stringTokens;
      if (nextHasUnsavedChanges !== hasUnsavedChanges) {
        dispatch.tokenState.setHasUnsavedChanges(nextHasUnsavedChanges);
      }
    }
  }, [
    activeTokensTab,
    tokens,
    activeTokenSet,
    tokenFormat,
    tokenType,
    serializedTokens,
    stringTokens,
    hasUnsavedChanges,
    dispatch.tokenState,
  ]);

  React.useEffect(() => {
    const newBaseFontSize = String(getAliasValue(aliasBaseFontSize, resolvedTokens));
    if (newBaseFontSize !== baseFontSize) {
      dispatch.settings.setBaseFontSize(newBaseFontSize);
    }
  }, [resolvedTokens, aliasBaseFontSize, baseFontSize, dispatch.settings]);

  const saveScrollPositionSet = React.useCallback((tokenSet: string) => {
    if (tokenDiv.current) {
      dispatch.uiState.setScrollPositionSet({ ...scrollPositionSet, [tokenSet]: tokenDiv.current?.scrollTop });
    }
  }, [dispatch, scrollPositionSet]);

  if (!isActive) return null;

  return (
    <TokensContext.Provider value={tokensContextValue}>
      <Box
        css={{
          flexGrow: 1,
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          overflow: 'hidden',
        }}
      >
        <Box
          css={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            padding: '$2',
            gap: '$2',
            borderBottom: '1px solid',
            borderColor: '$borderMuted',
          }}
        >
          <IconButton
            onClick={handleToggleTokenSetsVisibility}
            icon={<SidebarIcon />}
            tooltipSide="bottom"
            size="small"
            variant="invisible"
            tooltip={tokenSetsVisible ? 'Collapse sidebar' : 'Expand sidebar'}
          />
          <TokenFilter />
          <ThemeSelector />
          <Box
            css={{
              display: 'flex',
              gap: '$2',
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <DropdownMenu>
              <DropdownMenu.Trigger asChild>
                <IconButton
                  icon={<Filter />}
                  tooltip="Filter"
                  variant="invisible"
                  size="small"
                />
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content side="bottom">
                  <DropdownMenu.CheckboxItem
                    checked={hideDeprecatedTokens}
                    onCheckedChange={handleToggleHideDeprecated}
                    css={{ display: 'flex', alignItems: 'center', gap: '$2' }}
                  >
                    <DropdownMenu.ItemIndicator>
                      <Check />
                    </DropdownMenu.ItemIndicator>
                    {t('hideDeprecatedTokens')}
                  </DropdownMenu.CheckboxItem>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu>

            <ToggleGroup
              size="small"
              type="single"
              value={activeTokensTabToggleState}
              onValueChange={handleSetTokensTab}
            >
              <ToggleGroup.Item value="list">
                <IconListing />
              </ToggleGroup.Item>
              <ToggleGroup.Item value="json">
                <IconJson />
              </ToggleGroup.Item>
            </ToggleGroup>
          </Box>
        </Box>
        <Box
          css={{
            display: 'flex',
            flexDirection: 'row',
            flexGrow: 1,
            borderBottom: '1px solid',
            borderColor: '$borderMuted',
            height: '100%',
            overflow: 'hidden',
          }}
        >
          {tokenSetsVisible && (
            <TokenSetSelector saveScrollPositionSet={saveScrollPositionSet} />
          )}
          <Box
            css={{
              flexGrow: 1,
              display: 'flex',
              flexDirection: 'column',
              height: '100%',
              overflow: 'hidden',
            }}
          >
            {activeTokensTab === 'json' ? (
              <Box css={{ position: 'relative', height: '100%' }}>
                <JSONEditor stringTokens={stringTokens} handleChange={handleChangeJSON} />
                <StatusToast
                  open={Boolean(error)}
                  error={error}
                />
              </Box>
            ) : (
              <Box ref={tokenDiv} css={{ width: '100%', paddingBottom: '$6' }} className="content scroll-container">
                {memoizedTokens.map(({
                  key, values, isPro, schema,
                }) => (
                  <div key={key}>
                    <TokenListing
                      tokenKey={key}
                      label={schema.label || key}
                      schema={schema}
                      values={values}
                      isPro={isPro}
                    />
                  </div>
                ))}
                <ToggleEmptyButton />
                {showEditForm && <EditTokenFormModal resolvedTokens={resolvedTokens} />}
              </Box>
            )}
          </Box>
          {manageThemesModalOpen && <ManageThemesModal />}
        </Box>
        <TokensBottomBar handleError={setError} />
      </Box>
    </TokensContext.Provider>
  );
}

export default Tokens;
