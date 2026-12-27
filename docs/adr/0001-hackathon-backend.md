# Hosted components for the hackathon backend

Updated 2026-12-27 after the request to integrate online components.

## Decision

Keep the FastAPI application and its Python document pipelines. Use official SDK integrations for hosted components, with independently configurable providers.

- Private artifact storage uses boto3 and the S3 protocol. Cloudflare R2, Supabase Storage, and AWS S3 can use the same adapter.
- Background orchestration uses Inngest Cloud. The application persists job envelopes before submitting events and retries unsent events from an outbox after restart.
- Error monitoring uses Sentry. Request bodies, request headers, user data, breadcrumbs, local variables, and exception messages are removed from reported error events.
- The API can run on Render using the supplied Blueprint and a persistent disk.

The implementation includes local development adapters. Hosted modes are activated through configuration after account credentials are supplied. No cloud resources have been provisioned.

```mermaid
flowchart LR
    Client[Expo app] --> API[FastAPI]
    API --> Records[SQLite records and job outbox]
    API --> Events[Inngest Cloud]
    Events -->|signed callback| API
    API --> Pipelines[Import, comic, audio pipelines]
    Pipelines --> Sarvam[Sarvam APIs]
    Pipelines --> Working[Working files on persistent disk]
    Working --> Objects[Private R2, Supabase Storage, or S3 bucket]
    API -->|temporary signed media link| Client
    Client --> Objects
    API --> Monitoring[Sentry]
```

## Options considered

| Need | Services researched | Decision and implications |
| --- | --- | --- |
| File storage | Cloudflare R2, Supabase Storage, AWS S3 | One S3 adapter supports these three services. Content-addressed object keys preserve versions. Downloads use five-minute signed URLs. |
| Background work | Inngest, Upstash Workflow, Celery with Redis, Temporal, Supabase Queues | Inngest has an official Python/FastAPI integration, signed callbacks, step persistence, retries, and hosted orchestration. It still executes the Python pipeline on the API host. |
| Database | Supabase Postgres, Firebase Firestore, existing SQLite | SQLite currently holds relational records and the outbox on the persistent volume. A full Postgres migration remains separate work. Supabase is the preferred next step for a shared application because the domain is relational and the project already has a pgvector reader. |
| Hosting | Render, Railway | Render Blueprint prepared. A persistent disk stores SQLite, the artifact index, outbox, and working files. Railway volumes offer an alternative with additional mount-permission configuration. |
| Monitoring | Sentry | Official Python SDK provides FastAPI error reporting, configured to omit document content. |

## Failure behavior

- Each accepted job has a persistent envelope and stable event ID. If cloud event submission fails, the outbox retries it. Event payloads contain only the job ID.
- Local execution and duplicate callback deliveries use the same dispatcher. Completed job IDs are skipped. A successful generation is checkpointed before artifact upload, so an upload retry can reuse generated output.
- Inngest retries unexpected execution failures twice. Its failure callback marks unfinished generation as failed. If generation already succeeded, the API's recovery loop retries publication from disk. Startup also rechecks unfinished deliveries using the original event ID. Provider failures already handled by the existing pipeline remain visible as terminal failed jobs for the user to retry. A crash between an external paid request and the local checkpoint can repeat that request. Exactly-once provider billing is not guaranteed.
- Startup marks legacy interrupted jobs as failed, then restores queued status for resumable persisted envelopes.
- Pipelines execute one job at a time because their provider adapters currently hold shared fallback state. The API process owns one persistent volume, enforced by a process lock.
- Objects are uploaded before their index entries are committed. Failed uploads can be retried. Private media redirects are never publicly cached. Cached source files can be restored from the artifact index.
- `/ready` tests local database and filesystem writes. `/v1/health/infrastructure` reports selected adapters and outstanding jobs. Neither endpoint certifies cloud credentials or provider availability.

## Deployment configuration

Install dependencies with `uv sync --extra cloud --extra dev`. Docker supports `--build-arg INSTALL_CLOUD=true`; the Render Blueprint sets the corresponding build environment variable.

Set server-side environment variables using the host's secret settings.

| Integration | Configuration |
| --- | --- |
| R2 | `ARTIFACT_BACKEND=s3`, bucket, account endpoint, `S3_REGION=auto`, access key and secret |
| Supabase Storage | `ARTIFACT_BACKEND=s3`, bucket, S3 endpoint and region copied from the project, S3 access key and secret |
| AWS S3 | `ARTIFACT_BACKEND=s3`, bucket and region, IAM role or access key credentials |
| Inngest | `JOB_BACKEND=inngest`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`; sync the public API's `/api/inngest` endpoint in Inngest Cloud |
| Sentry | `SENTRY_DSN` and `AKSHARA_ENV` |
| API host | `AKSHARA_STORAGE_DIR=/app/data`, `SARVAM_API_KEY`, specific frontend `CORS_ORIGINS`; one Uvicorn worker |

Set bucket CORS for the deployed frontend to allow GET/HEAD and expose Range-related response headers when using web audio. Keep the bucket private. Run a real upload, comic, and audio request after configuration to confirm object publication and browser playback. The object store and Inngest must be reachable from the API host. Inngest must reach the deployed callback URL.

The provided Render service uses a paid persistent disk. Cloud account creation, billing approval, secrets, and deployment are still required. The existing library is shared and unauthenticated. Use non-sensitive hackathon demo documents. A multi-user deployment requires per-user ownership, authentication on all routes, authorization on media access, and a managed database migration.

Local files are a working cache plus durable metadata. Hosted artifact storage does not eliminate the need for the database volume. Back up SQLite using its backup API and back up the artifact index and outbox consistently with the data directory. The object store retains prior content versions; retention and deletion policies need a later product decision.

## Sources

- [Cloudflare R2 boto3 integration](https://developers.cloudflare.com/r2/examples/aws/boto3/)
- [Supabase S3 authentication](https://supabase.com/docs/guides/storage/s3/authentication)
- [Inngest Python and FastAPI](https://www.inngest.com/docs/getting-started/python-quick-start)
- [Inngest durable steps](https://www.inngest.com/docs/reference/python/steps/run)
- [Upstash Workflow and FastAPI](https://upstash.com/docs/workflow/quickstarts/fastapi)
- [Temporal Python](https://docs.temporal.io/develop/python)
- [Celery with Redis](https://docs.celeryq.dev/en/main/getting-started/backends-and-brokers/redis.html)
- [Supabase Queues](https://supabase.com/docs/guides/queues)
- [Supabase database](https://supabase.com/docs/guides/database/overview)
- [Firebase data model](https://firebase.google.com/docs/firestore/data-model)
- [Render persistent disks](https://render.com/docs/disks)
- [Render Docker environment variables](https://render.com/docs/docker-secrets)
- [Railway volumes](https://docs.railway.com/volumes)
- [Sentry FastAPI integration](https://docs.sentry.io/platforms/python/integrations/fastapi/)
