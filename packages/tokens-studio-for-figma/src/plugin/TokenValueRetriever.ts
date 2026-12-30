import { ApplyVariablesStylesOrRawValues } from '@/constants/ApplyVariablesStyleOrder';
import { RawVariableReferenceMap } from '@/types/RawVariableReferenceMap';
import { AnyTokenList } from '@/types/tokens';
import { resetFontCaches } from './listAvailableFonts';

const MAX_IMPORT_FAILURES = 3;

export class TokenValueRetriever {
  public tokens: Map<string, any> = new Map();

  public variableReferences: RawVariableReferenceMap = new Map();

  public cachedVariableReferences: Map<string, Variable | null> = new Map();

  private localVariablesByKey: Map<string, Variable> = new Map();

  private inFlightVariableImports: Map<string, Promise<Variable | null>> = new Map();

  private variableImportFailures: Map<string, number> = new Map();

  private localStyleIdCache: Map<string, string | null> = new Map();

  private styleImportPromises: Map<string, Promise<string | null>> = new Map();

  private styleImportFailures: Map<string, number> = new Map();

  private styleReferences: Map<string, string> = new Map();

  private stylePathPrefix?: string | null;

  private ignoreFirstPartForStyles?: boolean;

  public applyVariablesStylesOrRawValue?: ApplyVariablesStylesOrRawValues;

  public createStylesWithVariableReferences?: boolean;

  private getAdjustedTokenName(tokenName: string): [string, string] {
    const withIgnoredFirstPart = this.ignoreFirstPartForStyles && tokenName.split('.').length > 1
      ? tokenName.split('.').slice(1).join('.')
      : tokenName;

    const adjustedTokenName = [this.stylePathPrefix, tokenName].filter((n) => n).join('.');
    const adjustedTokenNameWithIgnoreFirstPart = [this.stylePathPrefix, withIgnoredFirstPart].filter((n) => n).join('.');

    return [adjustedTokenName, adjustedTokenNameWithIgnoreFirstPart];
  }

  public setLocalVariables(localVariables: readonly Variable[]) {
    this.localVariablesByKey.clear();
    for (let i = 0; i < localVariables.length; i += 1) {
      const variable = localVariables[i];
      if (variable?.key) {
        this.localVariablesByKey.set(variable.key, variable);
      }
    }
  }

  public initiate({
    tokens,
    variableReferences,
    localVariables,
    styleReferences,
    stylePathPrefix,
    ignoreFirstPartForStyles = false,
    createStylesWithVariableReferences = false,
    applyVariablesStylesOrRawValue = ApplyVariablesStylesOrRawValues.VARIABLES_STYLES,
  }: { tokens: AnyTokenList,
    variableReferences?: RawVariableReferenceMap,
    localVariables?: readonly Variable[],
    styleReferences?: Map<string,
    string>,
    stylePathPrefix?: string,
    ignoreFirstPartForStyles?: boolean,
    createStylesWithVariableReferences?: boolean,
    applyVariablesStylesOrRawValue?: ApplyVariablesStylesOrRawValues,
  }) {
    this.stylePathPrefix = typeof stylePathPrefix !== 'undefined' ? stylePathPrefix : null;
    this.ignoreFirstPartForStyles = ignoreFirstPartForStyles;
    this.createStylesWithVariableReferences = createStylesWithVariableReferences;
    this.styleReferences = styleReferences || new Map();
    this.variableReferences = variableReferences || new Map();
    this.cachedVariableReferences = new Map();
    this.inFlightVariableImports.clear();
    this.variableImportFailures.clear();
    this.clearStyleImportCache();
    resetFontCaches();
    if (localVariables) {
      this.setLocalVariables(localVariables);
    }
    this.applyVariablesStylesOrRawValue = applyVariablesStylesOrRawValue;

    this.tokens = new Map<string, any>(tokens.map((token) => {
      const variableId = variableReferences?.get(token.name);
      // For styles, we need to ignore the first part of the token name as well as consider theme prefix
      const [adjustedTokenName, adjustedTokenNameWithIgnoreFirstPart] = this.getAdjustedTokenName(token.name);

      const styleId = styleReferences?.get(adjustedTokenName) || styleReferences?.get(adjustedTokenNameWithIgnoreFirstPart) || styleReferences?.get(token.name);
      const finalAdjustedTokenName = styleReferences?.has(adjustedTokenName) ? adjustedTokenName : adjustedTokenNameWithIgnoreFirstPart;

      return [token.name, {
        ...token,
        variableId,
        styleId,
        adjustedTokenName: styleId ? finalAdjustedTokenName : adjustedTokenName,
      }];
    }));
  }

  public get(tokenName: string) {
    return this.tokens.get(tokenName);
  }

  public async getVariableReference(tokenName: string) {
    if (this.cachedVariableReferences.has(tokenName)) {
      return this.cachedVariableReferences.get(tokenName);
    }

    const storedToken = this.tokens.get(tokenName);
    const isUsingReference = storedToken?.rawValue?.startsWith?.('{') && storedToken?.rawValue?.endsWith?.('}');
    const variableMapped = this.variableReferences.get(tokenName)
      || (isUsingReference ? this.variableReferences.get(storedToken.rawValue.slice(1, -1)) : null);
    if (!variableMapped) return false;
    if (typeof variableMapped !== 'string') return null;

    // Fast path: reuse already-fetched local Variable object without importVariableByKeyAsync IPC
    const localVariable = this.localVariablesByKey.get(variableMapped);
    if (localVariable) {
      this.cachedVariableReferences.set(tokenName, localVariable);
      return localVariable;
    }

    let importPromise = this.inFlightVariableImports.get(variableMapped);
    if (!importPromise) {
      importPromise = (async () => {
        try {
          const foundVariable = await figma.variables.importVariableByKeyAsync(variableMapped);
          if (foundVariable) {
            this.variableImportFailures.delete(variableMapped);
            return foundVariable;
          }
        } catch (e) {
          console.log('error importing variable', e);
        }
        const failures = (this.variableImportFailures.get(variableMapped) ?? 0) + 1;
        this.variableImportFailures.set(variableMapped, failures);
        if (failures < MAX_IMPORT_FAILURES) {
          this.inFlightVariableImports.delete(variableMapped);
        }
        return null;
      })();
      this.inFlightVariableImports.set(variableMapped, importPromise);
    }

    const foundVariable = await importPromise;
    if (foundVariable || (this.variableImportFailures.get(variableMapped) ?? 0) >= MAX_IMPORT_FAILURES) {
      this.cachedVariableReferences.set(tokenName, foundVariable);
    }
    return foundVariable;
  }

  public async resolveStyleId(styleId: string): Promise<string | null> {
    if (this.localStyleIdCache.has(styleId)) {
      const cachedLocal = this.localStyleIdCache.get(styleId);
      if (cachedLocal) {
        return cachedLocal;
      }
    } else {
      const localStyle = figma.getStyleById(styleId);
      const resolvedLocalId = localStyle?.id ?? null;
      this.localStyleIdCache.set(styleId, resolvedLocalId);
      if (resolvedLocalId) {
        return resolvedLocalId;
      }
    }

    const styleKeyMatch = styleId.match(/^S:([a-zA-Z0-9_-]+),/);
    if (!styleKeyMatch) {
      return null;
    }

    const styleKey = styleKeyMatch[1];
    let importPromise = this.styleImportPromises.get(styleKey);
    if (!importPromise) {
      importPromise = (async () => {
        try {
          const remoteStyle = await figma.importStyleByKeyAsync(styleKey);
          if (remoteStyle?.id) {
            this.styleImportFailures.delete(styleKey);
            return remoteStyle.id;
          }
        } catch {
          // Handled via bounded retry below
        }
        const failures = (this.styleImportFailures.get(styleKey) ?? 0) + 1;
        this.styleImportFailures.set(styleKey, failures);
        if (failures < MAX_IMPORT_FAILURES) {
          this.styleImportPromises.delete(styleKey);
        }
        return null;
      })();
      this.styleImportPromises.set(styleKey, importPromise);
    }
    return importPromise;
  }

  public clearStyleImportCache() {
    this.localStyleIdCache.clear();
    this.styleImportPromises.clear();
    this.styleImportFailures.clear();
  }

  public getTokens() {
    return this.tokens;
  }

  public clearCache() {
    if (this.cachedVariableReferences) this.cachedVariableReferences.clear();
    if (this.localVariablesByKey) this.localVariablesByKey.clear();
    if (this.inFlightVariableImports) this.inFlightVariableImports.clear();
    if (this.variableImportFailures) this.variableImportFailures.clear();
    this.clearStyleImportCache();
    resetFontCaches();
    if (this.tokens) this.tokens.clear();
    if (this.variableReferences) this.variableReferences.clear();
    if (this.styleReferences) this.styleReferences.clear();
    if (this.stylePathPrefix) this.stylePathPrefix = undefined;
    if (this.ignoreFirstPartForStyles) this.ignoreFirstPartForStyles = undefined;
    if (this.createStylesWithVariableReferences) this.createStylesWithVariableReferences = undefined;
  }
}

const defaultTokenValueRetriever = new TokenValueRetriever();

export { defaultTokenValueRetriever };
