import { TOKENS_STUDIO_APP_URL } from '@/constants/TokensStudio';

export type StudioSection = 'exports' | 'docs' | 'mcp-cli' | 'releases' | 'branches' | 'activity' | 'tokens';

const withCampaign = (url: string, campaign: string) => {
  const params = new URLSearchParams({
    ref: 'figma-plugin', utm_source: 'figma-plugin', utm_medium: 'journey', utm_campaign: campaign,
  });
  return `${url}?${params.toString()}`;
};

export const registerUrl = (campaign: string) => withCampaign(`https://${TOKENS_STUDIO_APP_URL}/register`, campaign);
export const newProjectUrl = (campaign: string) => withCampaign(`https://${TOKENS_STUDIO_APP_URL}/projects/new`, campaign);
export const contactUrl = (campaign: string) => withCampaign('https://tokens.studio/contact', campaign);
export const pricingUrl = (campaign: string) => withCampaign('https://tokens.studio/pricing', campaign);

// The page of this file's project, or the project list when the file has no project.
export function sectionUrl(section: StudioSection, campaign: string, projectId?: string) {
  const path = projectId ? `projects/${projectId}/${section}` : 'projects';
  return withCampaign(`https://${TOKENS_STUDIO_APP_URL}/${path}`, campaign);
}
