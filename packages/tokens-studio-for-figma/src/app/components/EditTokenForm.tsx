import * as React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Check } from 'iconoir-react';
import {
  Button, Heading, Textarea, Label, Stack, Checkbox, DropdownMenu,
} from '@tokens-studio/ui';
import { track } from '@/utils/analytics';
import { Dispatch } from '../store';
import useManageTokens from '../store/useManageTokens';
import CompositionTokenForm from './CompositionTokenForm';
import Input from './Input';
import Text from './Text';
import useConfirm from '../hooks/useConfirm';
import useTokens from '../store/useTokens';
import {
  EditTokenObject,
  SingleBorderToken,
  SingleBoxShadowToken,
  SingleDimensionToken,
  SingleToken,
  SingleTypographyToken,
  DeprecatedProperty,
} from '@/types/tokens';
import { TokenGradientValue } from '@/types/values';
import { checkIfAlias, checkIfContainsAlias, getAliasValue } from '@/utils/alias';
import { ResolveTokenValuesResult } from '@/utils/tokenHelpers';
import {
  activeTokenSetSelector, editTokenSelector, themesListSelector, tokensSelector,
  showEditFormSelector,
} from '@/selectors';
import { TokenTypes } from '@/constants/TokenTypes';
import TypographyInput from './TypographyInput';
import DownshiftInput from './DownshiftInput';
import { NodeTokenRefMap } from '@/types/NodeTokenRefMap';
import { UpdateMode } from '@/constants/UpdateMode';
import trimValue from '@/utils/trimValue';
import BoxShadowInput from './BoxShadowInput';
import { EditTokenFormStatus } from '@/constants/EditTokenFormStatus';
import { StyleOptions } from '@/constants/StyleOptions';
import BorderTokenForm from './BorderTokenForm';
import GradientTokenForm from './GradientTokenForm';
import Box from './Box';
import ColorTokenForm from './ColorTokenForm';
import { ColorModifierTypes } from '@/constants/ColorModifierTypes';
import { ColorModifier } from '@/types/Modifier';
import { SearchableMultiSelect } from './SearchableMultiSelect';
import { tokenTypesToCreateVariable } from '@/constants/VariableTypes';
import { ModalOptions } from '@/constants/ModalOptions';
import { normalizeShadowValue } from '@/utils/normalizeShadowValue';
import { TokenInCode } from './StudioPromo/TokenInCode';
import FigmaVariableForm from './FigmaVariableForm';

let lastUsedRenameOption: UpdateMode = UpdateMode.SELECTION;
let lastUsedRenameStyles = false;

type Props = {
  resolvedTokens: ResolveTokenValuesResult[];
};

type Choice = { key: string; label: string; enabled?: boolean; unique?: boolean };

// @TODO this needs to be reviewed from a typings perspective + performance
function EditTokenForm({ resolvedTokens }: Props) {
  const { t } = useTranslation(['tokens', 'errors']);
  const activeTokenSet = useSelector(activeTokenSetSelector);
  const tokens = useSelector(tokensSelector);
  const editToken = useSelector(editTokenSelector);
  const themes = useSelector(themesListSelector);
  const [selectedTokenSets, setSelectedTokenSets] = React.useState<string[]>([activeTokenSet]);
  const {
    editSingleToken, createSingleToken, duplicateSingleToken, renameTokensAcrossSets,
  } = useManageTokens();
  const {
    remapToken, renameStylesFromTokens, renameVariablesFromToken, updateVariablesFromToken,
  } = useTokens();
  const dispatch = useDispatch<Dispatch>();
  const [error, setError] = React.useState<string | null>(null);
  // DTCG shadows use offsetX/offsetY/inset; show them in the x/y/type fields the form edits
  const [internalEditToken, setInternalEditToken] = React.useState<typeof editToken>(() => (
    editToken?.type === TokenTypes.BOX_SHADOW
      ? { ...editToken, value: normalizeShadowValue(editToken.value) } as typeof editToken
      : editToken
  ));
  const { confirm } = useConfirm();
  const isValidDimensionToken = React.useMemo(
    () => internalEditToken.type === TokenTypes.DIMENSION
      && (internalEditToken.value?.endsWith('px')
        || internalEditToken.value?.endsWith('rem')
        || checkIfAlias(internalEditToken as SingleDimensionToken, resolvedTokens)),
    [internalEditToken, resolvedTokens],
  );
  const isValidColorToken = React.useMemo(() => {
    if (internalEditToken?.$extensions?.['studio.tokens']?.modify?.type === ColorModifierTypes.MIX) {
      return !!internalEditToken?.$extensions?.['studio.tokens']?.modify?.color;
    }
    return true;
  }, [internalEditToken]);

  const isValid = React.useMemo(() => {
    if (
      internalEditToken?.type === TokenTypes.COMPOSITION
      && internalEditToken.value
      && (internalEditToken.value.hasOwnProperty('') || Object.keys(internalEditToken.value).length === 0)
    ) {
      return false;
    }
    if (internalEditToken.type === TokenTypes.DIMENSION) {
      return true;
    }
    if (internalEditToken.type === TokenTypes.COLOR) {
      return isValidColorToken;
    }
    if (internalEditToken.type === TokenTypes.GRADIENT) {
      const { value } = internalEditToken;
      // Alias reference is valid; a structured value needs at least 2 non-empty stops.
      if (typeof value === 'string') return Boolean(value) && Boolean(internalEditToken.name) && !error;
      if (!value || typeof value !== 'object') return false;
      const stops = Array.isArray((value as TokenGradientValue).stops) ? (value as TokenGradientValue).stops : [];
      if (stops.length < 2) return false;
      const stopsValid = stops.every((s) => {
        if (typeof s.color === 'string') return s.color.trim().length > 0;
        return s.color != null && typeof s.color === 'object';
      });
      return stopsValid && Boolean(internalEditToken.name) && !error;
    }
    return internalEditToken?.value && internalEditToken.name && !error;
  }, [internalEditToken, error, isValidColorToken]);

  const hasNameThatExistsAlready = React.useMemo(() => {
    const existingToken = resolvedTokens
      .filter((token) => selectedTokenSets.includes(token.internal__Parent ?? ''))
      .find((token) => token.name === internalEditToken?.name);

    if (existingToken) {
      existingToken.description = internalEditToken.description;
    }

    return existingToken;
  }, [internalEditToken, resolvedTokens, selectedTokenSets]);

  const hasAnotherTokenThatStartsWithName = React.useMemo(
    () => resolvedTokens
      .filter((token) => token.internal__Parent === activeTokenSet)
      .filter((token) => token.name !== internalEditToken?.initialName)
      .find((token) => token.name.startsWith(`${internalEditToken?.name}.`)),
    [internalEditToken, resolvedTokens, activeTokenSet],
  );

  const hasCurlyBraces = React.useMemo(() => {
    if (internalEditToken?.name) {
      return internalEditToken.name.includes('{') || internalEditToken.name.includes('}');
    }
    return false;
  }, [internalEditToken]);

  const hasDollarForFirstCharacter = React.useMemo(() => {
    if (internalEditToken?.name) {
      return internalEditToken.name.startsWith('$');
    }
    return false;
  }, [internalEditToken]);

  const hasPriorTokenName = React.useMemo(() => {
    const tokensWithSameParent = resolvedTokens.filter((t) => t.internal__Parent === activeTokenSet);
    if (internalEditToken.status && [EditTokenFormStatus.CREATE, EditTokenFormStatus.DUPLICATE].includes(internalEditToken.status)) {
      // If we are creating a new token, disallow naming it as a prefix of an existing token
      return tokensWithSameParent.find((t) => internalEditToken.name?.startsWith(`${t.name}.`));
    }
    if (internalEditToken?.status === EditTokenFormStatus.EDIT) {
      // If we are editing a token, only disallow the name if it's prefix matches another token and it is not the token we are currently editing
      return tokensWithSameParent.find(
        (t) => internalEditToken.name?.startsWith(`${t.name}.`) && internalEditToken.initialName !== t.name,
      );
    }
    return false;
  }, [internalEditToken, resolvedTokens, activeTokenSet]);

  const nameWasChanged = React.useMemo(
    () => internalEditToken?.initialName !== internalEditToken?.name,
    [internalEditToken],
  );

  const hasEmptyGroups = React.useMemo(() => {
    if (internalEditToken?.name) {
      return internalEditToken.name.includes('..')
        || internalEditToken.name.startsWith('.')
        || internalEditToken.name.endsWith('.');
    }
    return false;
  }, [internalEditToken]);

  React.useEffect(() => {
    if ((internalEditToken?.status !== EditTokenFormStatus.EDIT || nameWasChanged) && hasNameThatExistsAlready) {
      setError(t('tokenNamesMustBeUnique', { ns: 'errors' }));
    }
    if (
      (internalEditToken?.status !== EditTokenFormStatus.EDIT || nameWasChanged)
      && hasAnotherTokenThatStartsWithName
    ) {
      setError(t('mustNotUseNameOfAnotherGroup', { ns: 'errors' }));
    }
    if ((internalEditToken?.status || nameWasChanged) && hasPriorTokenName) {
      setError(t('cantCreateGroupThatSharesNameWithExistingToken', { ns: 'errors' }));
    }
    if ((internalEditToken?.status || nameWasChanged) && hasDollarForFirstCharacter) {
      setError(t('tokenNamesCantStartWithDollar', { ns: 'errors' }));
    }
    if ((internalEditToken?.status || nameWasChanged) && hasCurlyBraces) {
      setError(t('tokenNamesCantContainCurlyBraces', { ns: 'errors' }));
    }
    if ((internalEditToken?.status || nameWasChanged) && hasEmptyGroups) {
      setError(t('tokenNamesCantContainEmptyGroups', { ns: 'errors' }));
    }
  }, [internalEditToken, hasNameThatExistsAlready, nameWasChanged, hasAnotherTokenThatStartsWithName, hasEmptyGroups]);

  const handleChange = React.useCallback(
    (property: string, value: string) => {
      setError(null);
      if (internalEditToken) {
        setInternalEditToken({ ...internalEditToken, [property]: value });
      }
    },
    [internalEditToken],
  );

  const handleNameChange = React.useCallback<React.ChangeEventHandler<HTMLInputElement>>(
    (e) => {
      setError(null);
      if (internalEditToken) {
        setInternalEditToken({ ...internalEditToken, [e.target.name]: e.target.value });
      }
    },
    [internalEditToken],
  );

  const handleBlur = React.useCallback(() => {
    if (internalEditToken.type === TokenTypes.DIMENSION && !isValidDimensionToken) {
      setError(t('valueMustIncludePxOrRem', { ns: 'errors' }));
    }
  }, [internalEditToken, isValidDimensionToken, t]);

  const handleBoxShadowValueChange = React.useCallback(
    (shadow: SingleBoxShadowToken['value']) => {
      setError(null);
      if (internalEditToken?.type === TokenTypes.BOX_SHADOW) {
        setInternalEditToken((prev) => ({ ...prev, value: shadow } as typeof editToken));
      }
    },
    [internalEditToken],
  );

  const handleCompositionChange = React.useCallback(
    (newTokenValue: NodeTokenRefMap) => {
      if (internalEditToken?.type === TokenTypes.COMPOSITION) {
        setInternalEditToken((prev) => ({ ...prev, value: newTokenValue } as EditTokenObject));
      }
    },
    [internalEditToken],
  );

  const handleTypographyValueChange = React.useCallback(
    (property: string, value: string) => {
      if (internalEditToken?.type === TokenTypes.TYPOGRAPHY && typeof internalEditToken?.value !== 'string') {
        if (value) {
          setInternalEditToken({
            ...internalEditToken,
            value: {
              ...internalEditToken.value,
              [property]: value,
            },
          });
        } else if (internalEditToken.value) {
          delete internalEditToken.value[property as keyof typeof internalEditToken.value];
          setInternalEditToken({
            ...internalEditToken,
          });
        }
      }
    },
    [internalEditToken],
  );

  const handleTypographyValueDownShiftInputChange = React.useCallback(
    (newInputValue: string, property: string) => {
      if (internalEditToken?.type === TokenTypes.TYPOGRAPHY && typeof internalEditToken?.value !== 'string') {
        setInternalEditToken({
          ...internalEditToken,
          value: { ...internalEditToken.value, [property]: newInputValue },
        });
      }
    },
    [internalEditToken],
  );

  const setTypographyValue = React.useCallback(
    (newTypographyValue: SingleTypographyToken['value']) => {
      if (internalEditToken?.type === TokenTypes.TYPOGRAPHY && typeof newTypographyValue === 'object') {
        setInternalEditToken({
          ...internalEditToken,
          value: { ...newTypographyValue },
        });
      }
    },
    [internalEditToken],
  );

  const handleBorderValueChange = React.useCallback(
    (property: string, value: string) => {
      if (internalEditToken?.type === TokenTypes.BORDER && typeof internalEditToken?.value !== 'string') {
        setInternalEditToken({
          ...internalEditToken,
          value: {
            ...internalEditToken.value,
            [property]: value,
          },
        });
      }
    },
    [internalEditToken],
  );

  const handleBorderValueDownShiftInputChange = React.useCallback(
    (newInputValue: string, property: string) => {
      if (internalEditToken?.type === TokenTypes.BORDER && typeof internalEditToken?.value !== 'string') {
        setInternalEditToken({
          ...internalEditToken,
          value: { ...internalEditToken.value, [property]: newInputValue },
        });
      }
    },
    [internalEditToken],
  );

  const setBorderValue = React.useCallback(
    (newBorderValue: SingleBorderToken['value']) => {
      if (internalEditToken?.type === TokenTypes.BORDER && typeof newBorderValue === 'object') {
        setInternalEditToken({
          ...internalEditToken,
          value: { ...newBorderValue },
        });
      }
    },
    [internalEditToken],
  );

  const handleGradientValueChange = React.useCallback(
    (newGradientValue: TokenGradientValue) => {
      setError(null);
      if (internalEditToken?.type === TokenTypes.GRADIENT) {
        setInternalEditToken({ ...internalEditToken, value: newGradientValue });
      }
    },
    [internalEditToken],
  );

  const removeColorModify = React.useCallback(() => {
    const newValue = { ...internalEditToken.$extensions?.['studio.tokens'] };
    delete newValue?.modify;
    setInternalEditToken({
      ...internalEditToken,
      $extensions: {
        ...internalEditToken.$extensions,
        'studio.tokens': Object.keys(newValue).length > 0 ? newValue : undefined,
      } as SingleToken['$extensions'],
    });
  }, [internalEditToken]);

  const handleColorModifyChange = React.useCallback(
    (newModify: ColorModifier) => {
      setInternalEditToken({
        ...internalEditToken,
        $extensions: {
          ...internalEditToken.$extensions,
          'studio.tokens': {
            ...internalEditToken.$extensions?.['studio.tokens'],
            modify: newModify,
          },
        } as SingleToken['$extensions'],
      });
    },
    [internalEditToken],
  );

  const removeFigmaVariable = React.useCallback(() => {
    const newExtensions = { ...internalEditToken.$extensions };
    delete newExtensions['com.figma.scopes'];
    delete newExtensions['com.figma.codeSyntax'];
    delete newExtensions['com.figma.hiddenFromPublishing'];
    // Keep variableId and isOverride if they exist
    setInternalEditToken({
      ...internalEditToken,
      $extensions: newExtensions as SingleToken['$extensions'],
    });
  }, [internalEditToken]);

  const handleFigmaVariableChange = React.useCallback(
    (scopes: string[], codeSyntax: Partial<Record<string, string>>, hiddenFromPublishing?: boolean) => {
      const newExtensions = { ...internalEditToken.$extensions };

      // Set or remove scopes in flat format
      if (scopes.length > 0) {
        newExtensions['com.figma.scopes'] = scopes;
      } else {
        delete newExtensions['com.figma.scopes'];
      }

      // Set or remove codeSyntax in flat format
      if (Object.keys(codeSyntax).length > 0) {
        newExtensions['com.figma.codeSyntax'] = codeSyntax;
      } else {
        delete newExtensions['com.figma.codeSyntax'];
      }

      if (typeof hiddenFromPublishing === 'boolean') {
        newExtensions['com.figma.hiddenFromPublishing'] = hiddenFromPublishing;
      } else {
        delete newExtensions['com.figma.hiddenFromPublishing'];
      }

      setInternalEditToken({
        ...internalEditToken,
        $extensions: newExtensions as SingleToken['$extensions'],
      });
    },
    [internalEditToken],
  );

  const handleDownShiftInputChange = React.useCallback(
    (newInputValue: string) => {
      setInternalEditToken({
        ...internalEditToken,
        value: newInputValue,
      } as typeof editToken);
    },
    [internalEditToken],
  );

  const handleDescriptionChange = React.useCallback(
    (value: string) => {
      if (internalEditToken) {
        setInternalEditToken({
          ...internalEditToken,
          description: value,
        });
      }
    },
    [internalEditToken],
  );

  const handleDeprecatedToggle = React.useCallback(
    (isDeprecated: boolean) => {
      if (internalEditToken) {
        if (isDeprecated) {
          setInternalEditToken({
            ...internalEditToken,
            $deprecated: {
              severity: 'warning',
              message: '',
            },
          });
        } else {
          setInternalEditToken({
            ...internalEditToken,
            $deprecated: undefined,
          });
        }
      }
    },
    [internalEditToken],
  );

  const handleDeprecatedChange = React.useCallback(
    (property: keyof DeprecatedProperty, value: string) => {
      if (internalEditToken?.$deprecated) {
        setInternalEditToken({
          ...internalEditToken,
          $deprecated: {
            ...internalEditToken.$deprecated,
            [property]: value,
          },
        });
      }
    },
    [internalEditToken],
  );

  const handleSelectSeverityWarning = React.useCallback(
    () => handleDeprecatedChange('severity', 'warning'),
    [handleDeprecatedChange],
  );

  const handleSelectSeverityError = React.useCallback(
    () => handleDeprecatedChange('severity', 'error'),
    [handleDeprecatedChange],
  );

  const handleDeprecatedMessageChange = React.useCallback(
    (value: string) => handleDeprecatedChange('message', value),
    [handleDeprecatedChange],
  );

  const handleDeprecatedCheckboxChange = React.useCallback(
    (checked: boolean | string) => handleDeprecatedToggle(checked === true),
    [handleDeprecatedToggle],
  );

  const handleReplacementTokenInputChange = React.useCallback(
    (value: string) => handleDeprecatedChange('replacementToken', value),
    [handleDeprecatedChange],
  );

  const handleRemoveAfterInputChange = React.useCallback(
    (value: string) => handleDeprecatedChange('removeAfter', value),
    [handleDeprecatedChange],
  );

  const resolvedValue = React.useMemo(() => {
    if (internalEditToken) {
      return typeof internalEditToken?.value === 'string'
        ? getAliasValue(internalEditToken as SingleToken, resolvedTokens, false)
        : null;
    }
    return null;
  }, [internalEditToken, resolvedTokens]);

  const submitTokenValue = React.useCallback(async ({
    type, value, name, $extensions, $deprecated,
  }: EditTokenObject) => {
    if (internalEditToken && value && name) {
      let oldName: string | undefined;
      if (internalEditToken.initialName !== name && internalEditToken.initialName) {
        oldName = internalEditToken.initialName;
      }
      const trimmedValue = trimValue(value, type);
      const newName = name
        .split('/')
        .map((n) => n.trim())
        .join('.');
      if (internalEditToken.status === EditTokenFormStatus.CREATE) {
        track('Create token', { type: internalEditToken.type, isModifier: !!$extensions?.['studio.tokens']?.modify });
        createSingleToken({
          description: internalEditToken.description ?? internalEditToken.oldDescription,
          parent: activeTokenSet,
          name: newName,
          type,
          value: trimmedValue as SingleToken['value'],
          ...($extensions ? { $extensions } : {}),
          ...($deprecated ? { $deprecated } : {}),
        });
      } else if (internalEditToken.status === EditTokenFormStatus.EDIT) {
        editSingleToken({
          description: internalEditToken.description ?? internalEditToken.oldDescription,
          parent: activeTokenSet,
          name: newName,
          oldName,
          type,
          value: trimmedValue as SingleToken['value'],
          ...($extensions ? { $extensions } : {}),
          ...($deprecated ? { $deprecated } : {}),
        });
        if (themes.length > 0 && tokenTypesToCreateVariable.includes(internalEditToken.type)) {
          updateVariablesFromToken({
            parent: activeTokenSet,
            name: internalEditToken.initialName ?? name,
            type,
            value: resolvedValue,
            rawValue: internalEditToken.value,
            ...($extensions ? { $extensions } : {}),
          });
        }
        // When users change token names the applied tokens on layers are still pointing to the old name, ask user to remap
        if (oldName && oldName !== newName) {
          track('Edit token', { renamed: true, type: internalEditToken.type });
          const choices: Choice[] = [
            {
              key: UpdateMode.SELECTION,
              label: 'Selection',
              unique: true,
              enabled: UpdateMode.SELECTION === lastUsedRenameOption,
            },
            {
              key: UpdateMode.PAGE,
              label: 'Page',
              unique: true,
              enabled: UpdateMode.PAGE === lastUsedRenameOption,
            },
            {
              key: UpdateMode.DOCUMENT,
              label: 'Document',
              unique: true,
              enabled: UpdateMode.DOCUMENT === lastUsedRenameOption,
            },
          ];
          if (themes.length > 0 && tokenTypesToCreateVariable.includes(internalEditToken.type)) {
            choices.push({
              key: ModalOptions.RENAME_VARIABLE,
              label: 'Rename variable',
            });
          }
          if (
            themes.length > 0
            && [TokenTypes.COLOR, TokenTypes.TYPOGRAPHY, TokenTypes.BOX_SHADOW, TokenTypes.GRADIENT].includes(internalEditToken.type)
          ) {
            choices.push({
              key: StyleOptions.RENAME,
              label: 'Rename style',
              enabled: lastUsedRenameStyles,
            });
          }
          const tokenSetsContainsSameToken: string[] = [];
          Object.entries(tokens).forEach(([tokenSet, tokenList]) => {
            if (tokenList.find((token) => token.name === oldName)) {
              tokenSetsContainsSameToken.push(tokenSet);
            }
          });
          if (tokenSetsContainsSameToken.length > 1) {
            choices.push({
              key: ModalOptions.RENAME_ACROSS_SETS,
              label: 'Rename in other sets',
            });
          }
          const confirmData = await confirm({
            text: `Remap all tokens that use ${oldName} to ${newName}?`,
            description: 'This will change all layers that used the old token name. This could take a while.',
            choices,
          });
          if (confirmData && confirmData.result) {
            if (
              confirmData.data.some((data: string) => [UpdateMode.DOCUMENT, UpdateMode.PAGE, UpdateMode.SELECTION].includes(data as UpdateMode))
            ) {
              remapToken(oldName, newName, confirmData.data[0]);
              lastUsedRenameOption = confirmData.data[0] as UpdateMode;
            }
            if (confirmData.data.includes(ModalOptions.RENAME_ACROSS_SETS)) {
              renameTokensAcrossSets(oldName, newName, type, tokenSetsContainsSameToken);
            }
            if (confirmData.data.includes(StyleOptions.RENAME)) {
              renameStylesFromTokens([{ oldName, newName }], activeTokenSet);
              lastUsedRenameStyles = true;
            }
            if (confirmData.data.includes(ModalOptions.RENAME_VARIABLE)) {
              renameVariablesFromToken({ oldName, newName });
            }
          }
        } else {
          track('Edit token', { renamed: false });
        }
      } else if (internalEditToken.status === EditTokenFormStatus.DUPLICATE) {
        oldName = internalEditToken.initialName?.slice(0, internalEditToken.initialName?.lastIndexOf('-copy'));
        duplicateSingleToken({
          description: internalEditToken.description ?? internalEditToken.oldDescription,
          parent: activeTokenSet,
          newName,
          oldName,
          type,
          value: trimmedValue as SingleToken['value'],
          tokenSets: selectedTokenSets,
          ...($extensions ? { $extensions } : {}),
          ...($deprecated ? { $deprecated } : {}),
        });
      }
    }
  }, [
    internalEditToken,
    activeTokenSet,
    selectedTokenSets,
    themes,
    tokens,
    resolvedValue,
    createSingleToken,
    editSingleToken,
    duplicateSingleToken,
    updateVariablesFromToken,
    renameTokensAcrossSets,
    renameStylesFromTokens,
    renameVariablesFromToken,
    remapToken,
    confirm,
  ]);

  const checkAndSubmitTokenValue = React.useCallback(() => {
    if (internalEditToken.type === TokenTypes.DIMENSION && !isValidDimensionToken) {
      setError(t('valueMustIncludePxOrRem', { ns: 'errors' }));
      return;
    }
    if (isValid && internalEditToken) {
      submitTokenValue(internalEditToken);
      dispatch.uiState.setShowEditForm(false);
    }
  }, [dispatch, isValid, internalEditToken, submitTokenValue, isValidDimensionToken, t]);

  const handleFormSubmit = React.useCallback((e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    checkAndSubmitTokenValue();
  }, [checkAndSubmitTokenValue]);

  // Only register the shortcut when this form is actually being used
  const showEditForm = useSelector(showEditFormSelector);

  // Conditionally register the shortcut only when the form is active
  React.useEffect(() => {
    if (showEditForm) {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          checkAndSubmitTokenValue();
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('keydown', handleKeyDown);
      };
    }
    return undefined; // return undefined to avoid eslint error
  }, [showEditForm, checkAndSubmitTokenValue]);

  const handleReset = React.useCallback(() => {
    dispatch.uiState.setShowEditForm(false);
  }, [dispatch]);

  const handleSelectedItemChange = React.useCallback((selectedItems: string[]) => {
    setSelectedTokenSets(selectedItems);
    if (selectedItems.length > 0) setError(null);
  }, []);

  const renderTokenForm = () => {
    if (!internalEditToken) return null;

    switch (internalEditToken.type) {
      case TokenTypes.BOX_SHADOW: {
        return (
          <BoxShadowInput
            handleBoxShadowValueChange={handleBoxShadowValueChange}
            handleBoxShadowAliasValueChange={handleChange}
            resolvedTokens={resolvedTokens}
            internalEditToken={internalEditToken}
            handleDownShiftInputChange={handleDownShiftInputChange}
            onSubmit={checkAndSubmitTokenValue}
          />
        );
      }
      case TokenTypes.TYPOGRAPHY: {
        return (
          <TypographyInput
            internalEditToken={internalEditToken}
            handleTypographyValueChange={handleTypographyValueChange}
            handleTypographyAliasValueChange={handleChange}
            resolvedTokens={resolvedTokens}
            handleTypographyValueDownShiftInputChange={handleTypographyValueDownShiftInputChange}
            handleDownShiftInputChange={handleDownShiftInputChange}
            setTypographyValue={setTypographyValue}
            onSubmit={checkAndSubmitTokenValue}
          />
        );
      }
      case TokenTypes.COMPOSITION: {
        return (
          <CompositionTokenForm
            internalEditToken={internalEditToken}
            setTokenValue={handleCompositionChange}
            resolvedTokens={resolvedTokens}
            onSubmit={checkAndSubmitTokenValue}
          />
        );
      }
      case TokenTypes.BORDER: {
        return (
          <BorderTokenForm
            internalEditToken={internalEditToken}
            resolvedTokens={resolvedTokens}
            handleBorderValueChange={handleBorderValueChange}
            handleBorderValueDownShiftInputChange={handleBorderValueDownShiftInputChange}
            handleBorderAliasValueChange={handleChange}
            handleDownShiftInputChange={handleDownShiftInputChange}
            setBorderValue={setBorderValue}
            onSubmit={checkAndSubmitTokenValue}
          />
        );
      }
      case TokenTypes.GRADIENT: {
        return (
          <GradientTokenForm
            internalEditToken={internalEditToken}
            resolvedTokens={resolvedTokens}
            handleGradientValueChange={handleGradientValueChange}
            handleGradientAliasValueChange={handleChange}
            handleDownShiftInputChange={handleDownShiftInputChange}
            onSubmit={checkAndSubmitTokenValue}
          />
        );
      }
      case TokenTypes.COLOR: {
        return (
          <ColorTokenForm
            internalEditToken={internalEditToken}
            resolvedTokens={resolvedTokens}
            resolvedValue={resolvedValue}
            handleColorChange={handleChange}
            handleColorDownShiftInputChange={handleDownShiftInputChange}
            handleColorModifyChange={handleColorModifyChange}
            handleRemoveColorModify={removeColorModify}
            onSubmit={checkAndSubmitTokenValue}
          />
        );
      }
      default: {
        return (
          <div>
            <DownshiftInput
              value={typeof internalEditToken.value === 'number' ? String(internalEditToken.value) : internalEditToken.value}
              type={internalEditToken.type}
              label={internalEditToken.schema?.property}
              resolvedTokens={resolvedTokens}
              initialName={internalEditToken.initialName}
              handleChange={handleChange}
              handleBlur={handleBlur}
              setInputValue={handleDownShiftInputChange}
              placeholder="Value or {alias}"
              suffix
              onSubmit={checkAndSubmitTokenValue}
            />

            {checkIfContainsAlias(internalEditToken.value) && (
              <Box
                css={{
                  display: 'flex',
                  padding: '$3',
                  marginTop: '$3',
                  fontFamily: '$mono',
                  color: '$fgMuted',
                  backgroundColor: '$bgSubtle',
                  borderColor: '$borderSubtle',
                  borderRadius: '$medium',
                  fontSize: '$xxs',
                  alignItems: 'center',
                }}
              >
                {resolvedValue?.toString()}
              </Box>
            )}
          </div>
        );
      }
    }
  };

  return (
    <form onSubmit={handleFormSubmit}>
      <Stack gap={3} direction="column" justify="start">
        <Input
          required
          full
          label={t('name')}
          value={internalEditToken?.name}
          onChange={handleNameChange}
          type="text"
          autofocus
          name="name"
          error={error}
          placeholder={t('uniqueName')}
        />
        {renderTokenForm()}

        {internalEditToken?.schema?.explainer && (
          <Text muted size="small">
            {internalEditToken.schema.explainer}
          </Text>
        )}
        <Box>
          <Heading size="small">{t('description')}</Heading>
          <Textarea
            key="description"
            value={internalEditToken?.description || ''}
            placeholder={t('optionalDescription')}
            onChange={handleDescriptionChange}
            rows={3}
            css={{ fontSize: '$xsmall', padding: '$3' }}
          />
        </Box>
        <Box>
          <Stack direction="column" gap={2}>
            <Stack direction="row" align="center" gap={2}>
              <Checkbox
                checked={!!internalEditToken?.$deprecated}
                onCheckedChange={handleDeprecatedCheckboxChange}
              />
              <Label>{t('markAsDeprecated')}</Label>
            </Stack>
            {internalEditToken?.$deprecated && (
              <Box
                css={{
                  border: '1px solid $borderDefault',
                  borderRadius: '$medium',
                  padding: '$3',
                  gap: '$2',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <Box>
                  <Label>{t('deprecatedSeverity')}</Label>
                  <DropdownMenu>
                    <DropdownMenu.Trigger asChild>
                      <Button
                        data-testid="deprecated-severity"
                        variant="secondary"
                        asDropdown
                        size="small"
                      >
                        <span>
                          {internalEditToken.$deprecated.severity === 'error'
                            ? t('deprecatedSeverityError')
                            : t('deprecatedSeverityWarning')}
                        </span>
                      </Button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                      <DropdownMenu.Content side="bottom">
                        <DropdownMenu.RadioGroup value={internalEditToken.$deprecated.severity}>
                          <DropdownMenu.RadioItem value="warning" onSelect={handleSelectSeverityWarning}>
                            <DropdownMenu.ItemIndicator>
                              <Check />
                            </DropdownMenu.ItemIndicator>
                            <Box>{t('deprecatedSeverityWarning')}</Box>
                          </DropdownMenu.RadioItem>
                          <DropdownMenu.RadioItem value="error" onSelect={handleSelectSeverityError}>
                            <DropdownMenu.ItemIndicator>
                              <Check />
                            </DropdownMenu.ItemIndicator>
                            <Box>{t('deprecatedSeverityError')}</Box>
                          </DropdownMenu.RadioItem>
                        </DropdownMenu.RadioGroup>
                      </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                  </DropdownMenu>
                </Box>
                <Box>
                  <Label>
                    {t('deprecatedMessage')}
                    {' '}
                    {t('optional')}
                  </Label>
                  <Textarea
                    value={internalEditToken.$deprecated.message}
                    placeholder={t('deprecatedMessagePlaceholder')}
                    onChange={handleDeprecatedMessageChange}
                    rows={2}
                    css={{ fontSize: '$xsmall', padding: '$3' }}
                  />
                </Box>
                <Box>
                  <Label>
                    {t('deprecatedReplacementToken')}
                    {' '}
                    {t('optional')}
                  </Label>
                  <Textarea
                    value={internalEditToken.$deprecated.replacementToken ?? ''}
                    placeholder="{color.brand.primary}"
                    onChange={handleReplacementTokenInputChange}
                    rows={1}
                    css={{ fontSize: '$xsmall', padding: '$3' }}
                  />
                </Box>
                <Box>
                  <Label>
                    {t('deprecatedRemoveAfter')}
                    {' '}
                    {t('optional')}
                  </Label>
                  <Textarea
                    value={internalEditToken.$deprecated.removeAfter ?? ''}
                    placeholder="v3.0 or 2026-06-01"
                    onChange={handleRemoveAfterInputChange}
                    rows={1}
                    css={{ fontSize: '$xsmall', padding: '$3' }}
                  />
                </Box>
              </Box>
            )}
          </Stack>
        </Box>
        <FigmaVariableForm
          internalEditToken={internalEditToken}
          handleFigmaVariableChange={handleFigmaVariableChange}
          handleRemoveFigmaVariable={removeFigmaVariable}
        />
        <TokenInCode token={internalEditToken} resolvedTokens={resolvedTokens} />
        {internalEditToken.status === EditTokenFormStatus.DUPLICATE && (
          <Stack direction="column" gap={2}>
            <Label>{t('selectTokenSets')}</Label>
            <SearchableMultiSelect
              menuItems={Object.keys(tokens)}
              selectedItems={selectedTokenSets}
              handleSelectedItemChange={handleSelectedItemChange}
              searchPlaceholder={t('searchSets') as string}
              data-testid="duplicate-token-sets"
            />
          </Stack>
        )}
        <Stack direction="row" justify="end" gap={3}>
          <Button variant="secondary" type="button" onClick={handleReset}>
            {t('cancel')}
          </Button>
          <Button disabled={!isValid || !!error} variant="primary" type="submit">
            {internalEditToken?.status === EditTokenFormStatus.CREATE && t('create')}
            {internalEditToken?.status === EditTokenFormStatus.EDIT && t('save')}
            {internalEditToken?.status !== EditTokenFormStatus.CREATE
              && internalEditToken?.status !== EditTokenFormStatus.EDIT
              && t('duplicate')}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}

export default EditTokenForm;
