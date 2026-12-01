# Contributing to Likha Web

Likha Web (formerly Silex Vibe) is Likha's AGPLv3 fork of Silex. Preserve notices and attribute upstream work. Keep changes incremental and compatible with the retained GrapesJS project engine where practical. No AI product functionality, paywalls, subscriptions or paid infrastructure without the maintainer's explicit approval.

Use Node 24+ and pnpm 10.34.4 (or `npm run` if `pnpm` is unavailable). Follow [development instructions](devs/guides/DEVELOPMENT.md). Test changes with `pnpm typecheck`, `pnpm lint`, `pnpm test --runInBand`, `pnpm test:platform`, and `pnpm build`; record browser/device checks separately. Never call automated verification a human review, or report a deployment before a provider confirms it. Make conventional, descriptive commits on focused feature branches.

Never commit secrets, personal project files, runtime data or generated build output. Review imports, export contents, authorization and save-failure behavior whenever those areas change. Discuss architecture and schema migrations before adding infrastructure or destructive data changes.

The [original Silex contributor policy](devs/upstream/CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) remain relevant when submitting upstream. In particular, upstream requires a contributor's manual browser testing before pushing contributions upstream. This fork does not imply upstream maintainer endorsement.
