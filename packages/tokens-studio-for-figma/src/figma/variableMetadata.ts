import { TokenTypes } from '@/constants/TokenTypes';
import type { CodeSyntax, SingleToken, VariableScope as SourceScope } from '@/types/tokens';
import { FIGMA_PLATFORMS, normalizeVariableScopes, getCodeSyntaxValue } from '@/utils/figma/variableMetadata';

type Platform = typeof FIGMA_PLATFORMS[number]['figma'];
type Metadata = Pick<Variable, 'resolvedType' | 'codeSyntax' | 'description' | 'scopes' | 'hiddenFromPublishing'>;
type Change =
  | { field: 'description'; value: string }
  | { field: 'hiddenFromPublishing'; value: boolean }
  | { field: 'scopes'; value: VariableScope[] }
  | { field: 'syntax'; platform: Platform; value: string };

// Plan against a read-only Figma snapshot. Omitted metadata belongs to the user.
// Only a complete export can prove that a platform is absent in every mode.
export function planVariableMetadata(actual: Metadata, token: SingleToken, provided?: ReadonlySet<string>) {
  const changes: Change[] = [];
  if (token.description && actual.description !== token.description) changes.push({ field: 'description', value: token.description });
  const hidden = token.$extensions?.['com.figma.hiddenFromPublishing'];
  if (typeof hidden === 'boolean' && hidden !== actual.hiddenFromPublishing) changes.push({ field: 'hiddenFromPublishing', value: hidden });
  const scopes = token.$extensions?.['com.figma.scopes'] as SourceScope[] | undefined;
  const implicitFontStyle = token.type === TokenTypes.FONT_WEIGHTS && actual.resolvedType === 'STRING';
  if (Array.isArray(scopes) || implicitFontStyle) {
    const desired: VariableScope[] = Array.isArray(scopes) ? normalizeVariableScopes(scopes) : ['FONT_STYLE'];
    const value = desired.map((scope) => (actual.resolvedType === 'STRING' && scope === 'FONT_WEIGHT' ? 'FONT_STYLE' : scope));
    const current = actual.scopes ?? [];
    if (value.length !== current.length || value.some((scope) => !current.includes(scope))) changes.push({ field: 'scopes', value });
  }
  const syntax = (token.$extensions?.['com.figma.codeSyntax'] ?? {}) as CodeSyntax;
  let explicit = changes.length > 0;
  for (const { key, figma: platform } of FIGMA_PLATFORMS) {
    const desired = getCodeSyntaxValue(syntax, key);
    const current = actual.codeSyntax?.[platform] ?? '';
    if (desired !== undefined) {
      const value = typeof desired === 'string' ? desired.trim() : '';
      if (value !== current) {
        changes.push({ field: 'syntax', platform, value });
        explicit = true;
      }
    } else if (current && provided && !provided.has(key.toLowerCase())
      && !Object.keys(syntax).some((name) => name.toLowerCase() === key.toLowerCase())) {
      changes.push({ field: 'syntax', platform, value: '' });
    }
  }
  return { action: changes.length ? 'update' : 'keep', changes, explicit } as const;
}

export function applyVariableMetadata(variable: Variable, plan: ReturnType<typeof planVariableMetadata>) {
  for (const change of plan.changes) {
    switch (change.field) {
      case 'description': variable.description = change.value; break;
      case 'scopes': variable.scopes = change.value; break;
      case 'hiddenFromPublishing': variable.hiddenFromPublishing = change.value; break;
      case 'syntax':
        if (change.value) variable.setVariableCodeSyntax(change.platform, change.value);
        else variable.removeVariableCodeSyntax(change.platform);
        break;
      default: throw new Error('Unsupported variable metadata');
    }
  }
}
