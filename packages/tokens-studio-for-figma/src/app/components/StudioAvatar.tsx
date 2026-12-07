import React from 'react';
import { styled } from '@/stitches.config';
import { generateAvatar } from '@/utils/tokensStudio/generatedAvatar';
import type { Organization, Project } from '@/types/oauth';

// Studio draws an org without an image from its id.
export const organizationAvatarSeed = (org: Organization) => org.avatarSeed || org.id;

// Studio sends a seed for every project; one without a stored seed draws from its id without dashes.
export const projectAvatarSeed = (project: Project) => project.avatarSeed || project.id.replace(/-/g, '');

const Frame = styled('span', {
  position: 'relative',
  display: 'block',
  flexShrink: 0,
  overflow: 'hidden',
});

const Image = styled('img', {
  display: 'block',
  width: '100%',
  height: '100%',
  objectFit: 'cover',
});

const GeneratedFrame = styled('span', {
  position: 'relative',
  display: 'block',
  width: '100%',
  height: '100%',
  borderRadius: 'inherit',
  // A translucent hairline over the artwork, in a shade of the avatar's own colors.
  '&::after': {
    content: '""',
    position: 'absolute',
    inset: 0,
    borderRadius: 'inherit',
    boxShadow: 'inset 0 0 0 1px var(--generated-avatar-edge)',
    pointerEvents: 'none',
  },
});

/** The brand-shape artwork Studio generates for a seed. Decorative: the element around it names it. */
export function GeneratedAvatar({ seed }: { seed: string }) {
  const avatar = React.useMemo(() => generateAvatar(seed), [seed]);
  return (
    <GeneratedFrame
      data-testid="generated-avatar"
      data-seed={seed}
      style={{ '--generated-avatar-edge': avatar.edge } as React.CSSProperties}
    >
      <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" focusable="false" style={{ display: 'block' }}>
        <rect width="100" height="100" fill={avatar.background} />
        <path
          d={avatar.shape.d}
          fill={avatar.shape.fill}
          fillRule={avatar.shape.fillRule}
          transform={avatar.shape.transform}
        />
      </svg>
    </GeneratedFrame>
  );
}

type Props = {
  /** The org's logo or the project's image. Without one, or when it fails to load, the generated avatar shows. */
  src?: string;
  seed: string;
  size: number;
  radius?: string;
};

/** An org or project avatar the way Studio draws it. */
export function StudioAvatar({
  src, seed, size, radius = '4px',
}: Props) {
  const [failed, setFailed] = React.useState(false);
  const handleError = React.useCallback(() => setFailed(true), []);

  React.useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <Frame css={{ width: size, height: size, borderRadius: radius }}>
      {src && !failed ? <Image src={src} alt="" onError={handleError} /> : <GeneratedAvatar seed={seed} />}
    </Frame>
  );
}
