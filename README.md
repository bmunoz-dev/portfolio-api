# portfolio-api

The public API behind my developer portfolio. It powers the live status indicator, the contact form, the GitHub activity panel and the hero profile content on the site. Built with NestJS, TypeORM and Postgres.

Interactive docs (Swagger UI) are served at `/docs`, the OpenAPI JSON at `/docs-json`.

## Endpoints

| Method | Path | Purpose | Responses |
| --- | --- | --- | --- |
| GET | `/status` | Service health: version, uptime and per-dependency state (database, GitHub). | `200` (`status` is `ONLINE` or `DEGRADED`), `429` |
| POST | `/contact` | Validates and stores a message, then emails the owner. | `202`, `400` validation, `429` (3 per 10 min per IP), `503` |
| GET | `/activity` | GitHub contribution calendar for the last 112 days. | `200` (`stale: true` if serving an old snapshot), `429`, `503` |
| GET | `/activity/projects` | My commits per project over the last 112 days: per day, by type, and the lines they added by area and language. Never returns a commit message or hash. | `200` (`stale: true` if a project could not be refreshed), `429`, `503` |
| GET | `/profile/:section` | Hero content for one section (`whoami`, `stack`, `availability`, `drops`) in the requested language (`lang=es\|en`, default `en`). | `200`, `400`, `404`, `429` |

Full request and response schemas live in [`/docs`](http://localhost:3001/docs) when running locally.

## Architecture

```mermaid
flowchart LR
  FE[Portfolio frontend] --> STATUS[status module]
  FE --> CONTACT[contact module]
  FE --> ACTIVITY[activity module]
  FE --> PROFILE[profile module]
  STATUS --> HI[health indicators]
  HI -->|SELECT 1| PG[(Postgres)]
  HI -->|last sync| ACTIVITY
  CONTACT -->|store message| PG
  CONTACT -->|MAILER port| RESEND[Resend]
  ACTIVITY -->|snapshot cache| PG
  ACTIVITY -->|GITHUB_CLIENT port| GH[GitHub GraphQL]
```

## Design decisions

- **Ports and adapters for external services.** Resend and GitHub sit behind `MAILER` and `GITHUB_CLIENT` ports, so services and e2e tests run against fakes with no network.
- **Honest degradation.** `/status` returns `DEGRADED` when a dependency fails rather than faking `ONLINE`; the database check has a 1.5 s timeout so a hung connection cannot hang the endpoint.
- **Snapshot cache with stale fallback.** GitHub data is stored in Postgres and refreshed every 6 hours, concurrent refreshes are deduplicated, and a failed refresh serves the last snapshot marked `stale`. The cache is warmed on boot.
- **Abuse controls on the contact form.** A honeypot field, a per-IP throttle, and only a SHA-256 hash of the IP is stored.
- **Explicit migration registry.** Migrations are listed as classes in `src/database/migrations/index.ts` instead of glob-loaded, which works identically under Vitest (TypeScript) and in `dist` (JavaScript). They run automatically on boot.
- **Profile content lives in code and is duplicated in the frontend.** The hero text is served from validated TypeScript constants (the app refuses to start if they are invalid); the frontend keeps the same content as a fallback, so edit both together.
- **Feature-module layout.** Each feature (`status`, `contact`, `activity`, `profile`) owns its controller, service, DTOs and entities; shared concerns live in `common`, `config` and `database`.

## Local setup

Requires Node 22, pnpm and Docker.

```bash
pnpm i
cp .env.example .env   # then fill in the values
pnpm db:up             # Postgres 17 on localhost:5433
pnpm start:dev
```

The API listens on `http://localhost:3001`.

## Tests

```bash
pnpm test        # unit tests (Vitest)
pnpm db:up && pnpm test:e2e   # end-to-end tests against the portfolio_test database
pnpm lint        # oxlint
```

## Environment variables

| Name | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string. |
| `CORS_ORIGIN` | yes | Comma-separated list of allowed browser origins. |
| `RESEND_API_KEY` | yes | Resend API key used to email contact messages. |
| `CONTACT_TO_EMAIL` | yes | Where contact messages are delivered. |
| `CONTACT_FROM_EMAIL` | yes | Sender address (must be allowed by Resend). |
| `GITHUB_USERNAME` | yes | GitHub user whose activity is shown. |
| `GITHUB_TOKEN` | yes | GitHub token for the GraphQL and REST APIs. No scopes needed: a fine-grained token with public read-only access is enough while the project repositories are public. |
| `COMMIT_AUTHOR_EMAILS` | no | Comma-separated author emails whose commits count as mine in `/activity/projects`. |
| `COMMIT_AUTHOR_LOGINS` | no | Comma-separated GitHub logins whose commits also count as mine, on top of `GITHUB_USERNAME` (catches noreply and squash-merge commits). |
| `NODE_ENV` | no | `development` (default), `test` or `production`. |
| `PORT` | no | HTTP port, default `3001`. |
| `APP_VERSION` | no | Reported version; defaults to the `package.json` version. |
| `REPO_URL` | no | Source link shown in the OpenAPI description. |
| `TRUST_PROXY` | no | Number of reverse-proxy hops to trust for the client IP. |

## Docker

```bash
docker build -t portfolio-api .
docker run --rm -p 3001:3001 --env-file .env \
  -e DATABASE_URL=postgres://portfolio:portfolio@host.docker.internal:5433/portfolio \
  --add-host host.docker.internal:host-gateway portfolio-api
```

The image is multi-stage on `node:22-alpine`, runs as a non-root user and honours `PORT`.

## Deploy notes

- **Database:** a Neon Postgres instance; set `DATABASE_URL` to its connection string. Migrations run on boot.
- **Runtime:** the container fits Cloud Run or Fly.io with scale-to-zero.
- **`TRUST_PROXY=1`:** set it behind the platform proxy. Without it every visitor shares the proxy's IP and therefore one rate-limit bucket.
- **`CORS_ORIGIN`:** set it to the frontend URL.
- **`REPO_URL` and `APP_VERSION`:** set them to the repository link and release version you want shown in `/docs` and `/status`.
