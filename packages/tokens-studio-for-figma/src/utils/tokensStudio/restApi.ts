import { DeprecatedProperty } from '@/types/tokens/SingleGenericToken';
import { RestTimeoutError } from './RestTimeoutError';

export { RestTimeoutError };

/**
 * An error response from the Studio REST API, with the error object's fields kept so callers can tell
 * refusals apart: a plan limit carries a `code` (e.g. `theme_group_limit_reached`) and a human-readable
 * `detail`, while a name clash carries only a `detail`.
 */
export class RestApiError extends Error {
  status: number;

  code?: string;

  detail?: string;

  // Simple view refusals name the rule they apply in `meta.rule`.
  meta?: Record<string, any>;

  constructor(status: number, detail?: string, code?: string, meta?: Record<string, any>) {
    super(`API error: ${status} ${detail || ''}`);
    this.name = 'RestApiError';
    this.status = status;
    this.detail = detail;
    this.code = code;
    this.meta = meta;
  }
}

const REQUEST_TIMEOUT_MS = 60_000;
// Requests that write many tokens at once.
const BULK_REQUEST_TIMEOUT_MS = 5 * 60_000;

/** True when the API refused because the org's plan has no room left for the entity. */
export function isPlanLimitError(error: unknown): error is RestApiError {
  return error instanceof RestApiError && !!error.code?.endsWith('_limit_reached');
}

/** True when the API refused because an entity of that name already exists. */
export function isNameConflictError(error: unknown): boolean {
  if (error instanceof RestApiError) {
    return error.status === 422 && !error.code && /already exists|already been taken/i.test(error.detail || '');
  }
  return false;
}

interface RestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: any;
  query?: Record<string, string>;
  /** How long to wait for Studio's answer before giving up. */
  timeoutMs?: number;
}

// Converts DTCG $deprecated to the Studio API's flat snake_case fields.
// undefined -> {} (don't touch), null -> nulled fields (clear), object -> populated fields.
function toApiDeprecatedFields(deprecated: DeprecatedProperty | null | undefined) {
  if (deprecated === undefined) return {};
  if (deprecated === null) {
    return {
      deprecated_severity: null as string | null,
      deprecated: null as string | null,
      deprecated_metadata: null as Record<string, string> | null,
    };
  }
  return {
    deprecated_severity: deprecated.severity,
    deprecated: deprecated.message,
    deprecated_metadata: {
      ...(deprecated.replacementToken && { replacement: deprecated.replacementToken }),
      ...(deprecated.removeAfter && { remove_after: deprecated.removeAfter }),
    },
  };
}

async function restRequest(
  authToken: string,
  apiBaseUrl: string,
  endpoint: string,
  options: RestOptions = {},
) {
  const {
    method = 'GET', body, query, timeoutMs = REQUEST_TIMEOUT_MS,
  } = options;
  const url = new URL(`${apiBaseUrl}${endpoint}`);

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      url.searchParams.append(key, value);
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url.toString(), {
      method,
      headers: {
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error(`REST API Request failed [${method} ${url.toString()}]:`, response.status, errorData);
      const apiError = errorData.errors?.[0];
      throw new RestApiError(response.status, apiError?.detail, apiError?.code, apiError?.meta);
    }

    const result = await response.json().catch(() => ({}));
    return result;
  } catch (error) {
    console.error(`REST API Request failed [${method} ${endpoint}]:`, error);
    throw controller.signal.aborted ? new RestTimeoutError() : error;
  } finally {
    clearTimeout(timeout);
  }
}

// Token Set Operations
export async function createTokenSetRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  data: { name: string; type?: string; order_index?: number },
  branch?: string,
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/token_sets`, {
    method: 'POST',
    body: {
      data: {
        type: 'token_sets',
        attributes: data,
      },
    },
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

export async function updateTokenSetRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  tokenSetId: string,
  data: { name?: string; type?: string; order_index?: number },
  branch?: string,
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/token_sets/${tokenSetId}`, {
    method: 'PATCH',
    body: {
      data: {
        type: 'token_sets',
        attributes: {
          name: data.name,
          type: data.type,
          order_index: data.order_index,
        },
      },
    },
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

export async function deleteTokenSetRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  tokenSetId: string,
  branch?: string,
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/token_sets/${tokenSetId}`, {
    method: 'DELETE',
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

// Token Operations
export async function batchCreateTokensRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  tokens: Array<{
    name: string;
    value: any;
    type: string;
    token_set_id: string;
    description?: string;
    $deprecated?: DeprecatedProperty;
  }>,
  changeSetId: string,
) {
  const transformedTokens = tokens.map((token) => ({
    name: token.name,
    value: token.value,
    type: token.type,
    token_set_id: token.token_set_id,
    description: token.description,
    ...toApiDeprecatedFields(token.$deprecated),
  }));

  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/tokens/batch_create`, {
    timeoutMs: BULK_REQUEST_TIMEOUT_MS,
    method: 'POST',
    body: {
      change_set_id: changeSetId,
      tokens: transformedTokens,
    },
  });
}

export async function createTokenRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  data: {
    name: string;
    value: any;
    type: string;
    token_set_id: string;
    description?: string;
    $deprecated?: DeprecatedProperty;
  },
  branch?: string,
  changeSetId?: string,
) {
  const token = {
    name: data.name,
    value: data.value,
    type: data.type,
    token_set_id: data.token_set_id,
    description: data.description,
    ...toApiDeprecatedFields(data.$deprecated),
  };

  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/tokens`, {
    method: 'POST',
    body: { token },
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

export async function updateTokenRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  tokenId: string,
  data: {
    name?: string;
    value?: any;
    type?: string;
    description?: string;
    token_set_id?: string;
    $deprecated?: DeprecatedProperty | null;
  },
  branch?: string,
  changeSetId?: string,
) {
  const token = {
    name: data.name,
    value: data.value,
    type: data.type,
    description: data.description,
    token_set_id: data.token_set_id,
    ...toApiDeprecatedFields(data.$deprecated),
  };

  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/tokens/${tokenId}`, {
    method: 'PATCH',
    body: { token },
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

export async function deleteTokenRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  tokenId: string,
  branch?: string,
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/tokens/${tokenId}`, {
    method: 'DELETE',
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

// Theme Group Operations
export async function createThemeGroupRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  data: {
    name: string;
    options?: any[];
  },
  branch?: string,
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/theme_groups`, {
    method: 'POST',
    body: {
      theme_group: data,
    },
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

export async function updateThemeGroupRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  themeGroupId: string,
  data: {
    name?: string;
    options?: any[];
  },
  branch?: string,
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/theme_groups/${themeGroupId}`, {
    method: 'PATCH',
    body: {
      theme_group: data,
    },
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

export async function deleteThemeGroupRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  themeGroupId: string,
  branch?: string,
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/theme_groups/${themeGroupId}`, {
    method: 'DELETE',
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

// Theme Option Operations
export async function listThemeOptionsRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  themeGroupId: string,
  changeSetId?: string,
): Promise<unknown[]> {
  const result = await restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/theme_options`, {
    query: {
      theme_group_id: themeGroupId,
      ...(changeSetId ? { change_set_id: changeSetId } : {}),
    },
  });
  return Array.isArray(result?.data) ? result.data : [];
}

export async function createThemeOptionRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  data: {
    name: string;
    theme_group_id: string;
    selected_token_sets: Record<string, string>;
    figma_style_references?: Record<string, string>;
    figma_variable_references?: Record<string, string>;
    figma_collection_id?: string;
    figma_mode_id?: string;
  },
  branch?: string,
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/theme_options`, {
    method: 'POST',
    body: {
      theme_option: data,
    },
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

export async function updateThemeOptionRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  themeOptionId: string,
  data: {
    name?: string;
    theme_group_id?: string;
    selected_token_sets?: Record<string, string>;
    figma_style_references?: Record<string, string>;
    figma_variable_references?: Record<string, string>;
    figma_collection_id?: string;
    figma_mode_id?: string;
  },
  branch?: string,
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/theme_options/${themeOptionId}`, {
    method: 'PATCH',
    body: {
      theme_option: data,
    },
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

export async function deleteThemeOptionRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  themeOptionId: string,
  branch?: string,
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/theme_options/${themeOptionId}`, {
    method: 'DELETE',
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

// Simple view (Studio ADR-182). Studio owns a Simple project's token sets: each of these calls writes the
// collection or mode together with its sets.

// A new mode in a Simple view collection, with its own (empty) set `<Collection>/<Mode>`.
export async function createSimpleModeRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  data: { theme_group_id: string; name: string },
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/theme_options`, {
    method: 'POST',
    body: { theme_option: { theme_group_id: data.theme_group_id, name: data.name, create_set: true } },
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

export async function setDefaultModeRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  themeGroupId: string,
  themeOptionId: string,
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/theme_groups/${themeGroupId}`, {
    method: 'PATCH',
    body: { theme_group: { default_theme_option_id: themeOptionId } },
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

export async function reorderThemeOptionsRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  themeGroupId: string,
  orderedIds: string[],
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/theme_options/reorder`, {
    method: 'PATCH',
    body: { theme_group_id: themeGroupId, ordered_ids: orderedIds },
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
  });
}

// "Copy values from mode X": afterwards the mode shows exactly what `fromOptionId` shows.
export async function copyModeValuesRest(
  authToken: string,
  apiBaseUrl: string,
  projectId: string,
  themeOptionId: string,
  fromOptionId: string,
  changeSetId?: string,
) {
  return restRequest(authToken, apiBaseUrl, `/api/v1/projects/${projectId}/theme_options/${themeOptionId}/copy_values`, {
    method: 'POST',
    body: { from_option_id: fromOptionId },
    query: changeSetId ? { change_set_id: changeSetId } : undefined,
    timeoutMs: BULK_REQUEST_TIMEOUT_MS,
  });
}
