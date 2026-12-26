# Hackathon backend deployment

The app is a single shared demo library. Use one FastAPI process, SQLite in WAL mode, and a persistent volume containing both records and media. A process lock prevents simultaneous API instances from owning that volume.

Generation requests reuse an active job. Requests for a conflicting comic style or language return 409. After an API restart, unfinished jobs become failed with an explicit retry message. Completed records and media remain available. Recovery does not automatically replay paid provider requests. Uploads are read only up to the configured maximum plus one byte. `/ready` checks database and filesystem writes.

The deployment target is a Render Docker web service with a persistent disk mounted at `/app/data`. Set `AKSHARA_STORAGE_DIR=/app/data`, a specific frontend origin in `CORS_ORIGINS`, and `SARVAM_API_KEY` through the host's secret settings. Run one Uvicorn worker. The service requires a paid persistent disk. A mounted disk must be writable by the container's UID 10001. Verify `/ready` after deployment.

Existing Docker Compose remains the local deployment path. Deploying to Render requires an account and billing configuration. The included Blueprint describes resources and is not an executed deployment.

This architecture suits a supervised hackathon demo using non-sensitive documents. There is no per-user ownership or authentication. A multi-user deployment requires authentication, ownership checks on all resource routes, private object storage, and a transactional durable queue. Supabase Postgres, Auth, Storage, and Queues are a coherent migration candidate because the application already has relational records and an optional pgvector retriever. The pgvector adapter currently reads an external index but does not populate it.

Sources consulted on 2026-12-26

- [Render persistent disks](https://render.com/docs/disks)
- [FastAPI background tasks](https://fastapi.tiangolo.com/tutorial/background-tasks/)
- [Supabase database](https://supabase.com/docs/guides/database/overview)
- [Supabase queues](https://supabase.com/docs/guides/queues)
- [Firebase data model](https://firebase.google.com/docs/firestore/data-model)

Verification should cover simultaneous job submissions, restart recovery, unchanged completed records, storage readiness, and existing feature tests. Restart recovery deliberately assumes sole ownership of the volume, enforced during application startup.
