import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { LicenseStatus } from '@/constants/LicenseStatus';
import { licenseKeySelector } from '@/selectors/licenseKeySelector';
import { licenseKeyErrorSelector } from '@/selectors/licenseKeyErrorSelector';
import { licenseStatusSelector } from '@/selectors/licenseStatusSelector';
import { useAuthStore } from '@/app/store/useAuthStore';
import { isActivePlanStatus, isFreePlan } from '@/utils/tokensStudio/organizationAccess';

/**
 * Whether to offer Studio plans to this user. Every upsell in the plugin asks this hook, so that no one who already
 * pays sees one: not with a valid licence key, and not as a member of any org on an active paid plan.
 *
 * Not `useIsProUser`: that needs an editor seat in the active org, so viewers in a paid org would be pitched.
 */
export function useShowStudioUpsell(): boolean {
  const licenseKey = useSelector(licenseKeySelector);
  const licenseKeyError = useSelector(licenseKeyErrorSelector);
  const licenseStatus = useSelector(licenseStatusSelector);
  const {
    isLoading, oauthTokens, user, organizations,
  } = useAuthStore();

  return useMemo(() => {
    // Until both are known, say no: an offer that flashes at a paying customer is worse than a late one. Tokens without
    // a user mean the account is still being fetched, or that the fetch failed and the plan is unknown.
    const licenceLoading = licenseStatus === LicenseStatus.UNKNOWN || licenseStatus === LicenseStatus.VERIFYING;
    const accountLoading = isLoading || Boolean(oauthTokens && !user);
    if (licenceLoading || accountLoading) return false;

    if (licenseKey && !licenseKeyError) return false;
    return !organizations.some((org) => !isFreePlan(org) && isActivePlanStatus(org.subscription?.plan_status));
  }, [licenseKey, licenseKeyError, licenseStatus, isLoading, oauthTokens, user, organizations]);
}
