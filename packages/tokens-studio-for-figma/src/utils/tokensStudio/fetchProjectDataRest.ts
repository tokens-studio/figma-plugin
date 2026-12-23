import { normalizeTokenType } from './normalizeTokenType';
import { AnyTokenSet } from '@/types/tokens';
import { ThemeObjectsList, ThemeObject } from '@/types';
import { parseBranchesFromResponse } from './fetchBranchesListRest';
import { studioApiErrorFromResponse } from './StudioApiError';
import { buildSimpleCollections, readThemesSimpleViewActive } from './simpleView';
import type { StudioSimpleView } from '@/types/StudioSimpleView';

// Types derived from REST endpoints

interface RestTokenSet {
  id: string;
  name: string;
  type?: string;
  is_dynamic: boolean;
  tokens?: any;
  order_index?: number;
}

interface RestThemeOption {
  id: string;
  name: string;
  theme_group_id: string;
  selected_token_sets: Record<string, string>;
  figmaStyleReferences?: Record<string, string>;
  figmaVariableReferences?: Record<string, string>;
  figmaCollectionId?: string;
  figmaModeId?: string;
}

export type ProjectData = {
  tokens: AnyTokenSet | null;
  themes: ThemeObjectsList;
  tokenSets: Record<string, { id: string; isDynamic: boolean }>;
  themeGroups: Record<string, { id: string }>;
  tokenSetOrder: string[];
  hasExceededPaginationLimit?: boolean;
  /** The change_set_id for the resolved branch — used for server-side token resolution */
  changeSetId: string;
  /** Whether the project is in Studio's Simple view, read again on every pull, with its collections and modes. */
  simpleView: StudioSimpleView;
  /** False when Studio refuses the user's writes to this project (no `projects:write`). */
  canEdit: boolean;
};

/**
 * Whether the user may change the project, from the permissions Studio sends with it. True when Studio sends none:
 * a write it refuses is still taken back out.
 */
export function readCanEditProject(project: unknown): boolean {
  return (project as any)?.data?.meta?.permissions?.can_update !== false;
}

// The project itself, for `themes_simple_view_active` and the user's permissions. A failed read fails the pull like
// any other read: taking it as "not Simple" would show a Simple project's sets and themes as Advanced, with writes
// Studio then refuses.
async function fetchProject(apiBaseUrl: string, projectId: string, headers: HeadersInit) {
  const res = await fetch(`${apiBaseUrl}/api/v1/projects/${projectId}`, { headers });
  if (!res.ok) throw await studioApiErrorFromResponse(res, 'Failed to fetch project');
  const project = await res.json();
  return { themesSimpleViewActive: readThemesSimpleViewActive(project), canEdit: readCanEditProject(project) };
}

function transformTokenValue(token: any): unknown {
  const value = token.attributes?.value;
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && value.hex) return value.hex;
  return value;
}

async function fetchAllPages(url: string, headers: HeadersInit, resourceName: string) {
  let allData: any[] = [];
  let currentPage = 1;
  let totalPages = 1;
  let meta: any = {};

  do {
    const separator = url.includes('?') ? '&' : '?';
    const pageUrl = `${url}${separator}page=${currentPage}`;
    const res = await fetch(pageUrl, { headers });

    if (!res.ok) {
      throw await studioApiErrorFromResponse(res, `Failed to fetch ${resourceName}`);
    }

    const json = await res.json();
    if (json.data && Array.isArray(json.data)) {
      allData = [...allData, ...json.data];
    }
    meta = json.meta || meta;

    if (json.meta?.pagination) {
      totalPages = json.meta.pagination.total_pages || 1;
      currentPage += 1;
    } else {
      break;
    }
  } while (currentPage <= totalPages);

  return { data: allData, meta };
}

export async function fetchProjectDataRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  branchName: string = 'main',
): Promise<ProjectData> {
  const headers = {
    Authorization: `Bearer ${authToken}`,
    'Content-Type': 'application/json',
  };

  // 1. Fetch branches to find change_set_id for main
  const branchesRes = await fetch(`${apiBaseUrl}/api/v1/projects/${projectId}/branches`, { headers });
  if (!branchesRes.ok) throw await studioApiErrorFromResponse(branchesRes, 'Failed to fetch branches');
  const branchesData = await branchesRes.json();

  const branches = parseBranchesFromResponse(branchesData);

  const branch = branches.find((b) => b.name === branchName) || branches.find((b) => b.is_default) || branches[0];
  if (!branch) throw new Error(`Branch ${branchName} not found`);
  const changeSetId = branch.change_set_id;

  const branchQuery = `change_set_id=${encodeURIComponent(changeSetId)}`;

  // 2. Fetch all required data concurrently
  const [tokensRes, tokenSetsData, themeGroupsData, themeOptionsData, project] = await Promise.all([
    fetch(`${apiBaseUrl}/api/v1/projects/${projectId}/tokens?${branchQuery}&per_page=10000`, { headers }),
    fetchAllPages(`${apiBaseUrl}/api/v1/projects/${projectId}/token_sets?${branchQuery}&per_page=100`, headers, 'token sets'),
    fetchAllPages(`${apiBaseUrl}/api/v1/projects/${projectId}/theme_groups?${branchQuery}&per_page=100`, headers, 'theme groups'),
    fetchAllPages(`${apiBaseUrl}/api/v1/projects/${projectId}/theme_options?${branchQuery}&per_page=1000`, headers, 'theme options'),
    fetchProject(apiBaseUrl, projectId, headers),
  ]);

  const handleFetchResponse = async (res: Response, resourceName: string) => {
    if (!res.ok) {
      throw await studioApiErrorFromResponse(res, `Failed to fetch ${resourceName}`);
    }
    return res.json();
  };

  const tokensData = await handleFetchResponse(tokensRes, 'tokens');

  const hasExceededPaginationLimit = tokensData?.meta?.pagination?.total_items > 10000
    || (tokensData?.data && tokensData.data.length >= 10000);

  // Parse token sets
  const tokenSets: RestTokenSet[] = [];
  if (tokenSetsData.data && Array.isArray(tokenSetsData.data)) {
    tokenSetsData.data.forEach((item: any) => {
      const setName = item.attributes?.name || item.id;

      tokenSets.push({
        id: item.id,
        name: setName,
        type: item.attributes?.type,
        is_dynamic: item.attributes?.is_dynamic || false,
        order_index: item.attributes?.order_index || 0,
      });
    });
  }

  const tokensBySetId: Record<string, any[]> = {};
  if (tokensData.data && Array.isArray(tokensData.data)) {
    tokensData.data.forEach((token: any) => {
      const setId = token.attributes?.token_set_id;
      if (!tokensBySetId[setId]) tokensBySetId[setId] = [];
      tokensBySetId[setId].push(token);
    });
  }

  const tokens: AnyTokenSet = {};
  const tokenSetsMap: Record<string, { id: string; isDynamic: boolean }> = {};
  const themeGroupsMap: Record<string, { id: string }> = {};
  const tokenSetIdToName: Record<string, string> = {};

  // Sort by order_index and transform
  const sortedSets = tokenSets.sort((a, b) => (Number(a.order_index) > Number(b.order_index) ? 1 : -1));
  const tokenSetOrder = sortedSets.map((s) => s.name);

  sortedSets.forEach((set) => {
    const setTokens = tokensBySetId[set.id] || [];
    const transformedTokens: any[] = [];
    setTokens.forEach((token: any) => {
      const tokenName = token.attributes?.name;
      if (tokenName) {
        const rawExtensions = token.attributes?.$extensions || token.attributes?.extensions || {};
        const $extensions = { ...rawExtensions };

        // Flatten nested 'com.figma' from REST API to flat keys expected by the plugin,
        // but preserve the nested object for consumers that still read $extensions['com.figma'].
        if ($extensions['com.figma'] && typeof $extensions['com.figma'] === 'object') {
          const figmaExt = $extensions['com.figma'];
          if (figmaExt.scopes !== undefined) $extensions['com.figma.scopes'] = figmaExt.scopes;
          if (figmaExt.codeSyntax !== undefined) $extensions['com.figma.codeSyntax'] = figmaExt.codeSyntax;
          if (figmaExt.hiddenFromPublishing !== undefined) $extensions['com.figma.hiddenFromPublishing'] = figmaExt.hiddenFromPublishing;
        }

        if (token.attributes?.scopes || token.attributes?.scope) {
          $extensions['com.figma.scopes'] = token.attributes.scopes || token.attributes.scope;
        }

        if (token.attributes?.syntaxes) {
          $extensions['com.figma.codeSyntax'] = token.attributes.syntaxes;
        }

        // Construct $deprecated object from API fields: deprecated_severity indicates deprecation
        let $deprecated = null;
        if (token.attributes?.deprecated_severity) {
          $deprecated = {
            severity: token.attributes.deprecated_severity,
            message: token.attributes.deprecated || '',
            ...(token.attributes.deprecated_metadata?.replacement && {
              replacementToken: token.attributes.deprecated_metadata.replacement,
            }),
            ...(token.attributes.deprecated_metadata?.remove_after && {
              removeAfter: token.attributes.deprecated_metadata.remove_after,
            }),
          };
        }

        const transformedToken: any = {
          name: tokenName,
          value: transformTokenValue(token),
          type: normalizeTokenType(token.attributes?.type),
          $extensions: {
            ...$extensions,
            id: token.id,
          },
        };

        if (token.attributes?.description) {
          transformedToken.description = token.attributes.description;
        }

        if ($deprecated) {
          transformedToken.$deprecated = $deprecated;
        }

        transformedTokens.push(transformedToken);
      }
    });
    tokens[set.name] = transformedTokens as any;
    tokenSetsMap[set.name] = { id: set.id, isDynamic: set.is_dynamic };
    tokenSetIdToName[set.id] = set.name;
  });

  // Parse theme options
  const themeOptions: RestThemeOption[] = [];
  if (themeOptionsData.data && Array.isArray(themeOptionsData.data)) {
    themeOptionsData.data.forEach((item: any) => {
      const rawStyleRefs = item.attributes?.figma_style_references || [];
      const figmaStyleReferences: Record<string, string> = {};
      if (Array.isArray(rawStyleRefs)) {
        rawStyleRefs.forEach((ref: any) => {
          if (ref && ref.name && ref.figma_key) {
            let key = ref.figma_key;
            if (key.startsWith('S:')) key = key.substring(2);
            if (key.endsWith(',')) key = key.slice(0, -1);
            figmaStyleReferences[ref.name] = `S:${key},`;
          }
        });
      } else if (rawStyleRefs && typeof rawStyleRefs === 'object') {
        Object.entries(rawStyleRefs).forEach(([name, key]) => {
          let k = String(key);
          if (k.startsWith('S:')) k = k.substring(2);
          if (k.endsWith(',')) k = k.slice(0, -1);
          figmaStyleReferences[name] = `S:${k},`;
        });
      }

      const rawVarRefs = item.attributes?.figma_variable_references || [];
      const figmaVariableReferences: Record<string, string> = {};
      if (Array.isArray(rawVarRefs)) {
        rawVarRefs.forEach((ref: any) => {
          if (ref && ref.name && ref.figma_key) {
            figmaVariableReferences[ref.name] = ref.figma_key;
          }
        });
      } else if (rawVarRefs && typeof rawVarRefs === 'object') {
        Object.entries(rawVarRefs).forEach(([name, key]) => {
          figmaVariableReferences[name] = String(key);
        });
      }

      const option = {
        id: item.id,
        name: item.attributes?.name || item.id,
        theme_group_id: item.relationships?.theme_group?.data?.id || '',
        selected_token_sets: item.attributes?.selected_token_sets || {},
        figmaStyleReferences,
        figmaVariableReferences,
        figmaCollectionId: item.attributes?.figma_collection_id || undefined,
        figmaModeId: item.attributes?.figma_mode_id || undefined,
      };
      themeOptions.push(option);
    });
  }

  const optionsByGroupId: Record<string, RestThemeOption[]> = {};
  themeOptions.forEach((opt) => {
    if (!optionsByGroupId[opt.theme_group_id]) optionsByGroupId[opt.theme_group_id] = [];
    optionsByGroupId[opt.theme_group_id].push(opt);
  });

  // Parse theme groups
  const themes: ThemeObjectsList = [];
  if (themeGroupsData.data && Array.isArray(themeGroupsData.data)) {
    themeGroupsData.data.forEach((group: any) => {
      const { id } = group;
      const name = group.attributes?.name || id;
      themeGroupsMap[name] = { id };

      // Parse theme group variable references
      const rawVarRefs = group.attributes?.figma_variable_references || [];
      const groupVarReferences: Record<string, string> = {};
      if (Array.isArray(rawVarRefs)) {
        rawVarRefs.forEach((ref: any) => {
          if (ref && ref.name && ref.figma_key) {
            groupVarReferences[ref.name] = ref.figma_key;
          }
        });
      } else if (rawVarRefs && typeof rawVarRefs === 'object') {
        Object.entries(rawVarRefs).forEach(([k, v]) => {
          groupVarReferences[k] = String(v);
        });
      }

      const options = optionsByGroupId[id] || [];

      options.forEach((opt) => {
        const selectedTokenSetsByName: Record<string, string> = {};

        Object.entries(opt.selected_token_sets || {}).forEach(([setId, status]) => {
          const setName = tokenSetIdToName[setId];
          if (setName) {
            selectedTokenSetsByName[setName] = (status as string).toLowerCase();
          }
        });

        const themeObj: ThemeObject = {
          id: opt.id,
          name: opt.name,
          group: name,
          selectedTokenSets: selectedTokenSetsByName as any,
        };

        if (opt.figmaStyleReferences !== undefined) themeObj.$figmaStyleReferences = opt.figmaStyleReferences;

        // Inherit figma variable references from group + combine with any on option
        themeObj.$figmaVariableReferences = {
          ...groupVarReferences,
          ...(opt.figmaVariableReferences || {}),
        };

        if (opt.figmaCollectionId !== undefined) themeObj.$figmaCollectionId = opt.figmaCollectionId;
        if (opt.figmaModeId !== undefined) themeObj.$figmaModeId = opt.figmaModeId;

        themes.push(themeObj);
      });
    });
  }

  const { themesSimpleViewActive, canEdit } = project;
  const simpleView: StudioSimpleView = {
    projectId,
    active: themesSimpleViewActive,
    collections: themesSimpleViewActive
      ? buildSimpleCollections(themeGroupsData.data || [], themeOptionsData.data || [], tokenSetIdToName)
      : [],
  };

  return {
    tokens,
    themes,
    tokenSets: tokenSetsMap,
    themeGroups: themeGroupsMap,
    tokenSetOrder,
    changeSetId,
    hasExceededPaginationLimit,
    simpleView,
    canEdit,
  };
}
