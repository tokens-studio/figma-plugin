import { notifyUI } from './notifiers';
import { ResolvedTypographyObject } from './ResolvedTypographyObject';
import { fontWeightStyleCandidates } from './figmaTransforms/fontWeight';
import {
  getAvailableFontStylesByFamily,
  getOrResolveFontStyle,
  loadFontCached,
} from './listAvailableFonts';

async function getFallbackFonts(family: string, style: string): Promise<FontName[]> {
  const families = family.split(',')
    .map((candidateFontFamily) => candidateFontFamily.replace(/['"]/g, '').trim())
    .filter(Boolean);
  const weightCandidates = fontWeightStyleCandidates(style);
  const availableByFamily = await getAvailableFontStylesByFamily();

  const fontsToTry: FontName[] = [];
  families.forEach((candidateFamily) => {
    const familyStyles = availableByFamily.get(candidateFamily) ?? [];
    // Keep Figma's canonical style string; match aliases case-insensitively.
    weightCandidates.forEach((candidate) => {
      const lowerCandidate = candidate.toLowerCase();
      const match = familyStyles.find((familyStyle) => familyStyle.toLowerCase() === lowerCandidate);
      if (match) {
        fontsToTry.push({ family: candidateFamily, style: match });
      }
    });
  });

  // Installed styles first; candidate loads cover a stale font list.
  if (fontsToTry.length === 0) {
    families.forEach((candidateFamily) => {
      weightCandidates.forEach((candidateStyle) => {
        fontsToTry.push({ family: candidateFamily, style: candidateStyle });
      });
    });
  }

  return fontsToTry;
}

async function resolveAndLoadFont(family: string, style: string): Promise<FontName | null> {
  try {
    await loadFontCached({ family, style });
    return { family, style };
  } catch {
    const fontsToTry = await getFallbackFonts(family, style);

    for (let i = 0; i < fontsToTry.length; i += 1) {
      try {
        await loadFontCached(fontsToTry[i]);
        return fontsToTry[i];
      } catch {
        // Try the next family/style pair.
      }
    }

    return null;
  }
}

export async function setFontStyleOnTarget({ target, value }: { target: BaseNode | TextStyle; value: Pick<ResolvedTypographyObject, 'fontFamily' | 'fontWeight'>; baseFontSize: string }) {
  if (!('fontName' in target)) return;
  const {
    fontFamily, fontWeight,
  } = value;

  const family = fontFamily?.toString() || (target.fontName !== figma.mixed ? target.fontName.family : '');
  const style = fontWeight?.toString() || (target.fontName !== figma.mixed ? target.fontName.style : '');

  try {
    const resolvedFont = await getOrResolveFontStyle(family, style, () => resolveAndLoadFont(family, style));
    if (!resolvedFont) {
      notifyUI(`Error setting font family/weight combination for ${family}/${style}`);
      return;
    }
    if (fontFamily || fontWeight) {
      target.fontName = {
        family: resolvedFont.family,
        style: resolvedFont.style,
      };
    }
  } catch {
    const fontsToTry = await getFallbackFonts(family, style);
    let applied = false;
    for (let i = 0; i < fontsToTry.length; i += 1) {
      try {
        await loadFontCached(fontsToTry[i]);
        target.fontName = {
          family: fontsToTry[i].family,
          style: fontsToTry[i].style,
        };
        applied = true;
        break;
      } catch {
        // Try the next family/style pair.
      }
    }
    if (!applied) {
      notifyUI(`Error setting font family/weight combination for ${family}/${style}`);
    }
  }
}
