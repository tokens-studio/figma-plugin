import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { storageTypeSelector } from '@/selectors';
import { useAuthStore } from '@/app/store/useAuthStore';
import { isTokensStudioOAuthType } from '@/utils/is';
import { isActivePlanStatus, isFreePlan } from '@/utils/tokensStudio/organizationAccess';
import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';

// A user on a paid plan whose file syncs with Studio skips the explanation and goes straight to the project's exports.
export function useStudioExportUrl(): string | null {
  const storageType = useSelector(storageTypeSelector);
  const { organizations } = useAuthStore();

  return useMemo(() => {
    if (!isTokensStudioOAuthType(storageType) || !storageType.id) return null;
    const org = organizations.find((o) => o.id === storageType.orgId);
    if (!org || isFreePlan(org) || !isActivePlanStatus(org.subscription?.plan_status)) return null;
    return `https://${TOKENS_STUDIO_APP_URL}/projects/${storageType.id}/exports`;
  }, [storageType, organizations]);
}
