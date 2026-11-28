# portfolio-api

Small public NestJS API behind a developer's portfolio site: system status, contact form and GitHub activity.

## Commands

- `pnpm db:up` starts the local Postgres (docker compose, port 5433); `pnpm db:down` stops it.
- `pnpm test` runs unit tests.
- `pnpm test:e2e` runs the end-to-end tests.

Environment variables are documented in `.env.example`; copy it to `.env` to run locally.
