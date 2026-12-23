# wwolf-timesaver

Pre-version of `@werewolf-manager`: a single-device moderator assistant that improves the flow of offline Werewolf games.

Phase 1 is a Vue 3 interaction prototype with a configurable 6–15-player board using the five currently supported roles. That single-identity mode is a scripted demo that keeps its state in memory only.

The dual-identity mode runs a full match on a fixed 7-person, 13-card board with its own rules engine. Its rules are in [docs/dual-identity-requirements-template.md](docs/dual-identity-requirements-template.md). Every step is saved to the browser's `localStorage`, so a match can be resumed after a reload. There is no backend, and nothing is uploaded.

## Commands

```bash
npm install
npm run dev
npm run lint
npm run test
npm run typecheck
npm run build
npm run format
```

See [docs/development-plan.md](docs/development-plan.md) for the implementation phases and unresolved rule-document conflicts.
