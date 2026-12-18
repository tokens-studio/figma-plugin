import { RefreshError } from '../../../services/RefreshError';
import { StudioApiError } from '@/utils/tokensStudio/StudioApiError';
import { RestApiError } from '@/utils/tokensStudio/restApi';
import { ErrorCategory } from '@/types/ErrorCategory';

// Errors from syncing with Tokens Studio, and how the plugin words them. Nothing here reads the plugin's stores,
// so any module can import it.

export const SIGN_IN_REQUIRED = 'signInRequired';
export const VARIABLES_SOURCE_OF_TRUTH = 'variables_source_of_truth';
const PLAN_REQUIRED_CODES = ['plan_does_not_include_feature'];

export class StudioSignInRequiredError extends Error {
  constructor() {
    super('Not signed in to Tokens Studio');
    Object.setPrototypeOf(this, StudioSignInRequiredError.prototype);
    this.name = 'StudioSignInRequiredError';
  }
}

/** Studio answered 401: it no longer accepts the access token. Reads throw StudioApiError, writes RestApiError. */
export function isStudioUnauthorized(error: unknown): boolean {
  return (error instanceof StudioApiError || error instanceof RestApiError) && error.status === 401;
}

export type StudioSyncErrorDescription = {
  type: ErrorCategory;
  header: string;
  message: string;
  code?: string;
};

/** Turns a failed Tokens Studio sync into what the user should read and do next. */
export function describeStudioSyncError(error: unknown): StudioSyncErrorDescription {
  const header = 'Could not load tokens from Tokens Studio';

  if (
    error instanceof StudioSignInRequiredError
    || (error instanceof RefreshError && error.kind === 'fatal')
    || isStudioUnauthorized(error)
  ) {
    return {
      type: 'credential',
      header: 'Your Tokens Studio sign-in has ended',
      message: 'Sign in to Tokens Studio again to keep syncing this file.',
      code: SIGN_IN_REQUIRED,
    };
  }
  if (error instanceof RefreshError) {
    return {
      type: 'connectivity',
      header,
      message: 'Could not renew your Tokens Studio sign-in. Check your connection and try again.',
    };
  }
  if (error instanceof StudioApiError && error.code === VARIABLES_SOURCE_OF_TRUTH) {
    return {
      type: 'other',
      header: 'This project syncs Figma variables',
      message: 'This project syncs Figma variables, it cannot be pulled as tokens.',
      code: VARIABLES_SOURCE_OF_TRUTH,
    };
  }
  if (error instanceof StudioApiError && error.code && PLAN_REQUIRED_CODES.includes(error.code)) {
    return {
      type: 'other',
      header,
      message: error.message,
      code: error.code,
    };
  }
  return {
    type: error instanceof StudioApiError && error.status >= 500 ? 'connectivity' : 'other',
    header,
    message: error instanceof Error ? error.message : 'Could not load project data.',
  };
}
