import { studioApiErrorFromResponse } from './StudioApiError';

export interface ServerResolveOptions {
  apiBaseUrl: string;
  projectId: string;
  changeSetId: string;
  authToken: string;
  /** { [themeGroupName]: themeOptionName } — maps active theme selections to server format */
  themeSelections: Record<string, string>;
  /** Array of active token set names */
  activeSets?: string[];
}

/**
 * Fetches server-side resolved tokens from the Studio gRPC-backed REST endpoint.
 *
 *   GET /api/v1/projects/:project_id/resolved_tokens
 *       ?change_set_id=<id>&<themeGroup>=<themeName>&...
 *
 * The server returns a flat delta: only the tokens whose values are affected by the
 * active theme selections. These are merged on top of the locally-resolved full list
 * in `updateSources.tsx`.
 *
 * Throws when Studio could not be reached, refused the request (StudioApiError) or could not
 * resolve the project, so a caller that must not write wrong values can stop.
 *
 * @param options  - Connection context and theme selections
 */
export async function requestServerResolvedTokens(
  options: ServerResolveOptions,
): Promise<Record<string, string>> {
  const {
    apiBaseUrl, projectId, changeSetId, authToken, themeSelections, activeSets,
  } = options;

  // Build query string: change_set_id + each theme selection as a flat param
  // e.g. ?change_set_id=abc&color-scheme=blue&foundation=base
  const params = new URLSearchParams({
    change_set_id: changeSetId,
    t: Date.now().toString(), // Cache buster
  });
  Object.entries(themeSelections).forEach(([group, option]) => {
    params.set(group, option);
  });
  activeSets?.forEach((set) => {
    params.append('set', set);
  });

  const response = await fetch(
    `${apiBaseUrl}/api/v1/projects/${projectId}/resolved_tokens?${params.toString()}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json',
      },
    },
  );

  if (!response.ok) {
    throw await studioApiErrorFromResponse(response, 'Tokens Studio could not resolve the tokens');
  }

  // Server returns: { data: { "token.name": "value", ... }, meta: { errors, ... } }
  const json = await response.json();

  // A resolver outage is answered with 200, no values and this error.
  const resolutionError = json?.meta?.errors?.resolution_error;
  if (resolutionError) {
    throw new Error(`Tokens Studio could not resolve the tokens: ${resolutionError}`);
  }

  if (!json?.data || typeof json.data !== 'object' || Array.isArray(json.data)) {
    throw new Error('Tokens Studio sent no resolved values.');
  }

  return json.data;
}

/**
 * The same request for callers that show values while the user works: returns null on any error so
 * they fall back to local resolution silently.
 */
export async function fetchServerResolvedTokens(
  options: ServerResolveOptions,
): Promise<Record<string, string> | null> {
  try {
    return await requestServerResolvedTokens(options);
  } catch (error) {
    return null;
  }
}
