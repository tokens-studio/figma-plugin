import type { StudioSimpleCollection, StudioSimpleView } from '@/types/StudioSimpleView';
import { RestApiError } from './restApi';
import { studioText } from './studioText';

/**
 * Studio's `themes_simple_view_active` from a project response (`GET /api/v1/projects/:id`, or one row of
 * `GET /api/v1/projects`). Studio sends the field only while its `themes_simple_view` flag is on for the
 * project, so anything but an explicit `true` means the project is not in Simple view.
 */
export function readThemesSimpleViewActive(project: unknown): boolean {
  if (!project || typeof project !== 'object') return false;
  const record = project as Record<string, any>;
  const source = record.data && typeof record.data === 'object' && !Array.isArray(record.data) ? record.data : record;
  const value = source.attributes?.themes_simple_view_active ?? source.themes_simple_view_active;
  return value === true;
}

type RawGroup = { id: string; attributes?: Record<string, any> };
type RawOption = { id: string; attributes?: Record<string, any>; relationships?: Record<string, any> };

const byOrderIndex = (a: { attributes?: Record<string, any> }, b: { attributes?: Record<string, any> }) => (
  Number(a.attributes?.order_index ?? 0) - Number(b.attributes?.order_index ?? 0)
);

/**
 * The collections and modes of a Simple view project, from the theme group and option lists Studio returns.
 * `tokenSetIdToName` maps a set id to its name, so each mode knows its own set in the plugin's tree.
 */
export function buildSimpleCollections(
  groups: RawGroup[],
  options: RawOption[],
  tokenSetIdToName: Record<string, string>,
): StudioSimpleCollection[] {
  return [...groups].sort(byOrderIndex).map((group) => {
    const modes = options
      .filter((option) => option.relationships?.theme_group?.data?.id === group.id)
      .sort(byOrderIndex)
      .map((option) => {
        const tokenSetId: string | undefined = option.attributes?.own_token_set_id || undefined;
        return {
          id: option.id,
          name: option.attributes?.name || option.id,
          ...(tokenSetId ? { tokenSetId } : {}),
          ...(tokenSetId && tokenSetIdToName[tokenSetId] ? { tokenSetName: tokenSetIdToName[tokenSetId] } : {}),
        };
      });
    const defaultModeId: string | undefined = group.attributes?.effective_default_theme_option_id
      || group.attributes?.default_theme_option_id
      || modes[0]?.id;
    return {
      id: group.id,
      name: group.attributes?.name || group.id,
      ...(defaultModeId ? { defaultModeId } : {}),
      modes,
    };
  });
}

/** The collection and mode whose own set is `tokenSetName`, if any. */
export function findModeBySetName(view: StudioSimpleView | null | undefined, tokenSetName: string) {
  if (!view) return null;
  for (const collection of view.collections) {
    const mode = collection.modes.find((m) => m.tokenSetName === tokenSetName);
    if (mode) return { collection, mode };
  }
  return null;
}

/** The mode with this id in a project in Simple view, if any. */
export function findModeById(view: StudioSimpleView | null | undefined, modeId: string) {
  if (!view?.active) return null;
  return view.collections.flatMap((collection) => collection.modes).find((mode) => mode.id === modeId) ?? null;
}

/** Whether the set holds the values of a collection's default mode. */
export function isDefaultModeSet(view: StudioSimpleView | null | undefined, tokenSetName: string): boolean {
  const match = findModeBySetName(view, tokenSetName);
  return !!match && match.mode.id === match.collection.defaultModeId;
}

/**
 * The collection a folder of the set tree stands for: each of that collection's modes has its set directly in
 * the folder, as `<folder>/<mode>`. A parent folder (`Brand` above `Brand/Colors`) stands for no collection.
 */
export function findCollectionByFolder(view: StudioSimpleView | null | undefined, folderPath: string) {
  if (!view) return null;
  return view.collections.find((collection) => (
    collection.modes.length > 0
    && collection.modes.every((mode) => mode.tokenSetName === `${folderPath}/${mode.name}`)
  )) ?? null;
}

// The refusal codes Studio answers a Simple view project with. See Studio's Themes::SimpleWriteRules.
export const SIMPLE_VIEW_REFUSAL_CODES = [
  'project_in_simple_mode',
  'simple_view_requires_create_set',
  'simple_view_mode_starts_empty',
  'project_not_in_simple_view',
  'simple_view_required',
] as const;

// The rules of Studio's `project_in_simple_mode` refusal (its `meta.rule`) that the plugin words itself.
const RULES = [
  'token_set_create', 'token_set_rename', 'token_set_reorder', 'token_set_delete', 'theme_option_selection',
  'theme_option_create', 'theme_group_create', 'theme_delete', 'token_move', 'value_without_token',
] as const;
type SimpleViewRule = typeof RULES[number];

/** The plugin's sentence for a Simple view rule (Studio's `meta.rule`), for refusing before Studio is asked. */
export function simpleViewRuleMessage(rule: SimpleViewRule | string): string {
  return studioText((RULES as readonly string[]).includes(rule) ? `simpleView.rules.${rule}` : 'simpleView.rules.other');
}

export type SimpleViewRefusal = {
  /** What to tell the user. */
  message: string;
  /** The plugin's copy of the project no longer matches Studio, so pull it again. */
  reload: boolean;
};

/** The plugin's own wording for a Simple view refusal from Studio; null for any other error. */
export function describeSimpleViewRefusal(error: unknown): SimpleViewRefusal | null {
  if (!(error instanceof RestApiError) || !error.code) return null;
  switch (error.code) {
    case 'project_in_simple_mode': {
      const rule = typeof error.meta?.rule === 'string' ? error.meta.rule : '';
      return {
        message: simpleViewRuleMessage(rule),
        reload: true,
      };
    }
    case 'simple_view_requires_create_set':
      return {
        message: studioText('simpleView.refusals.requiresCreateSet'),
        reload: true,
      };
    case 'simple_view_mode_starts_empty':
      return {
        message: studioText('simpleView.refusals.modeStartsEmpty'),
        reload: false,
      };
    case 'project_not_in_simple_view':
    case 'simple_view_required':
      return {
        message: studioText('simpleView.refusals.notInSimpleView'),
        reload: true,
      };
    default:
      return null;
  }
}
