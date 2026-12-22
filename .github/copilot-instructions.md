# Tokens Studio for Figma - Development Guidelines

## Repository Overview

Tokens Studio for Figma is a plugin for Figma allowing you to define and use design tokens. The repository is a monorepo managed with Yarn workspaces:

- `packages/tokens-studio-for-figma` - Main Figma plugin package
- `developer-knowledgebase` - Technical documentation

### Figma Plugin Architecture

As a Figma plugin, our codebase is split into two main environments:

- **UI (iframe)**: The React-based user interface that runs in a browser-like environment
- **Figma Sandbox**: The code that interacts directly with the Figma document and API

Figma plugins operate on a message-passing architecture between these two environments. The UI sends messages to the sandbox to request operations on the Figma document, and the sandbox responds with results or events.

For anything related to the Figma sandbox environment or using the global `figma` object, always consult the official Figma Plugin API documentation at https://www.figma.com/plugin-docs/. This documentation is essential for understanding the capabilities and limitations when working with Figma's API.

## Development Setup

### Prerequisites

- Node.js 18.x
- Yarn 1.22.x

### Getting Started

1. Install dependencies: `yarn --frozen-lockfile --immutable`
2. Start development: `yarn start` (watches for changes)
3. Build for production: `yarn build`

## Changesets: only for what plugin users notice

Changesets build the plugin's public release notes, so they are written for the
people who use the plugin in Figma, not for people who work in this repo.

**Add a changeset** when a PR changes what a plugin user sees or gets: a feature,
a fix, a changed behaviour or a performance change they can notice.

**Never add one** for internal changes: tests, CI, tooling, refactors with no
visible effect, agent instructions and skills, docs, or dev dependencies.

When you add one:

1. Run `yarn changeset` and select "patch" (maintainers raise it to minor or major if needed).
2. Write the summary for the plugin user: what they can now do or what no longer goes wrong.
3. Commit the generated file with your change.

```
---
"@tokens-studio/figma-plugin": patch
---

Brief description of the change, for the plugin user
```

## Build System

### Core Build Commands

- `yarn build` - Production build
- `yarn build:dev` - Development build
- `yarn build:preview` - Build for browser preview
- `yarn build:cy` - Build with feature flags for Cypress tests
- `yarn start` - Development build with watch mode

### Webpack Configuration

The project uses Webpack with the following key configurations:

- SWC for fast transpilation
- Different entry points for UI and plugin code
- Source maps in development mode
- Environment variables loaded via dotenv-webpack

## Testing

### Unit Tests

- Jest is used as the test framework
- Run tests: `yarn test`
- Run in watch mode: `yarn test:watch`
- With coverage: `yarn test:coverage`

### End-to-end Tests

- Cypress is used for E2E testing
- Start Cypress UI: `yarn cy:open`
- Run headless: `yarn cy:run`
- Serves on localhost:58630

### Running the Plugin in Figma

- Use **design-bridge** to run and test a build in real Figma: see [`.agents/skills/design-bridge/SKILL.md`](../.agents/skills/design-bridge/SKILL.md)
- `tools/figma-bridge/` is the old CDP tool and no longer works with Figma 126.9 and newer

### Performance Testing

- Benchmarking tools available: `yarn benchmark:build` and `yarn benchmark:run`

## Code Style

### Linting & Formatting

- ESLint with Airbnb config: `yarn lint` (auto-fixes issues)
- Without auto-fix: `yarn lint:nofix`
- Prettier: `yarn prettier:format`
- Pre-commit hooks using Husky and lint-staged

### TypeScript

- TypeScript is used throughout the codebase
- Check the tsconfig.json for configuration
- Jest uses ts-jest for TypeScript support

## Architecture

### Plugin Structure

- `src/app` - React UI components
- `src/plugin` - Figma plugin code
- `src/storage` - Storage providers for tokens
- `src/types` - TypeScript type definitions

### State Management

- Redux with Rematch for state management
- React hooks for component state

### Key Technologies

- React 18
- Redux/Rematch
- TypeScript
- SWC for transpilation
- Monaco editor for JSON editing
- Radix UI components

## Environment Configuration

Required environment variables in `.env` files:

```
MIXPANEL_ACCESS_TOKEN=
ENVIRONMENT=development
LICENSE_API_URL=https://licence.tokens.studio
SENTRY_DSN=
SENTRY_AUTH_TOKEN=
SENTRY_SAMPLING=0.1
SENTRY_PROFILE_SAMPLING=0.1
SENTRY_REPLAY_SAMPLING=0
```

## Translation System

- Translation files in `src/i18n/lang/[language]`
- Supports: English, Spanish, French, Hindi, Dutch, Chinese
- Add translations with `yarn translate`
- Uses i18next for internationalization

## API Integrations

- GitHub, GitLab, BitBucket, Azure DevOps - For token storage/sync
- Sentry - Error tracking
- Mixpanel - Analytics

## Common Workflows

## Debugging

- Use console.log in plugin code (visible in Figma's developer console)
- React dev tools for UI debugging
- Performance benchmarking with `yarn benchmark:run`

## Common Issues & Solutions

- "Cannot read property document of undefined" - Clear Figma cache
- Build failures - Check your Node version and dependencies
- Test failures - Check for environment variables and mocks

## Code Patterns to Follow

1. Use functional React components with hooks
2. Strongly type all props and state
3. Follow the existing component structure
4. Keep components small and focused
5. Use appropriate error handling
6. Document complex logic with comments
7. Add a changeset only for a change plugin users notice (see "Changesets" above)
8. For UI components, use @tokens-studio/ui components that we use across the codebase instead of creating from scratch
9. For UI work, use tokens from @tokens-studio/tokens, found in node_modules/@tokens-studio/tokens/dist/css/dark.css and node_modules/@tokens-studio/tokens/dist/css/core.css instead of using raw hex values.


