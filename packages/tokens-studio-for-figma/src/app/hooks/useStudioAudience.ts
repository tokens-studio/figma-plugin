import { useSelector } from 'react-redux';
import { storageTypeSelector } from '@/selectors';
import { useAuthStore } from '@/app/store/useAuthStore';
import { Audience, useStudioPromoStore } from '@/app/store/useStudioPromoStore';
import { isActivePlanStatus, isFreePlan } from '@/utils/tokensStudio/organizationAccess';
import { isTokensStudioOAuthType } from '@/utils/is';
import type { Organization } from '@/types/oauth';

const ORGANIZATION_PLANS = ['organization', 'organisation', 'enterprise'];

export function getAudience(isAuthenticated: boolean, org: Organization | null): Audience {
  if (!isAuthenticated) return 'anonymous';
  if (!org || isFreePlan(org) || !isActivePlanStatus(org.subscription?.plan_status)) return 'free';
  return ORGANIZATION_PLANS.includes((org.subscription?.current_plan ?? '').toLowerCase()) ? 'organization' : 'team';
}

// `synced` is true when this file's tokens already live in a Studio project.
export function useStudioAudience(): { audience: Audience; synced: boolean; projectId?: string } {
  const storageType = useSelector(storageTypeSelector);
  const { isAuthenticated, activeOrganization } = useAuthStore();
  const override = useStudioPromoStore((state) => state.audienceOverride);

  if (override) return { audience: override, synced: override === 'team' || override === 'organization' };
  const projectId = isTokensStudioOAuthType(storageType) ? storageType.id : undefined;
  return { audience: getAudience(isAuthenticated, activeOrganization), synced: !!projectId, projectId };
}
