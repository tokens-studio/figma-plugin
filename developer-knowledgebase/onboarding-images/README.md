# Onboarding images

Sources of the images in `packages/tokens-studio-for-figma/src/app/assets/onboardingflow/`, one per step of
`OnboardingFlow.tsx`. They follow the What's New cover style of `studio-on-rails`, whose
`.agents/skills/whats-new-covers` skill describes the style and holds the renderer and fonts.

To change one, edit its HTML, render it from a `studio-on-rails` checkout and scale it to 960 × 480:

```sh
node <studio-on-rails>/.agents/skills/whats-new-covers/render.mjs developer-knowledgebase/onboarding-images/0.html --out <dir>
ffmpeg -i <dir>/0.png -vf scale=960:480:flags=lanczos -c:v libwebp -quality 88 packages/tokens-studio-for-figma/src/app/assets/onboardingflow/0.webp
```
