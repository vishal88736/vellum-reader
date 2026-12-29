# Akshara private accounts

The Mumbai deployment uses the resources named in [accounts.env.example](../accounts.env.example).
The API verifies the Google ID token against the registered web audience and derives the account key from the Google subject. No client secret is needed. Sessions expire after 30 days or on sign-out. The website restores a session on same-origin requests using a Secure, HttpOnly cookie. Native builds use Expo SecureStore. Existing users need one fresh sign-in to enable restoration.

## Enable the service

1. Preserve any legacy uploads separately before replacing a container. Guest documents and the guest vault have no verified owner and remain outside the account libraries.
2. Give the runtime an AWS credential provider with [the runtime permissions](account-runtime-policy.json). Prefer a workload role. Never use CI deployment credentials or embed AWS credentials in Expo. Build the API with `INSTALL_CLOUD=true`. Keep one replica and one worker.
3. Supply the backend settings from the example. Use a fresh private storage directory. The table and client ID activate private mode. Partial settings fail startup. Without both settings the legacy guest API remains available for development.
4. For Lightsail CI, set GitHub variables `AKSHARA_ACCOUNTS_TABLE`, `AKSHARA_PRIVATE_BUCKET` and `AWS_REGION`. Supply the dedicated runtime key through `AKSHARA_RUNTIME_KEY` and `AKSHARA_RUNTIME_SECRET` repository secrets for initial setup or rotation. Subsequent releases preserve existing service credentials. Set `AKSHARA_GOOGLE_CLIENT_ID` to the example's public web client ID. Roll out the paired API and web bundle together. Confirm `/ready` succeeds and anonymous `GET /v1/documents` returns 401 before accepting private uploads.
5. The Google web client is registered for the Lightsail HTTPS origin. Register any additional Expo Hosting or development origins separately. For native builds, use the EAS `private` profile. Register Android package `com.akshara.app` and its signing SHA-1 in the same Google project. Register iOS bundle `com.akshara.app` and set `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` before prebuild. Use a native build with the Google module installed.
6. Verify two real Google accounts. Upload a document, save a card and read a chapter in the first. Sign out, check the second account is empty and cannot open the first document link, then switch back and confirm recovery.

## Storage and recovery

DynamoDB stores PROFILE, READER and LIBRARY records under each USER partition. SESSION records use a digest of the random token and an expiresAt TTL. The API also checks expiry on every request. Reader writes use a revision check and a 380,000-byte limit. Conflicts require a reload. Offline downloads are device-local and namespaced by user.

Private S3 prefixes hold source files, generated media and zipped SQLite processing checkpoints. The API snapshots queued and completed work and commits the object reference conditionally in DynamoDB. A cold worker restores the latest committed checkpoint on first library access. Older snapshots remain for recovery and consume storage. Signed media links last five minutes. Treat them as private.

Run the isolated tests from `apps/api` with `uv run --extra dev --extra cloud pytest tests/test_accounts.py`. These tests use synthetic identities and emulated AWS services.

### Cloudflare illustrations

The API reads `IMAGE_PROVIDER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID` and
`CLOUDFLARE_API_TOKEN` from the server environment or the ignored root
`.env.local`. Set `AKSHARA_PROVIDER_MODE=live` and supply the Sarvam key for
scene planning. Keep the token server-side. Use a Workers AI token limited to
the selected Cloudflare account. For the Lightsail workflow, set repository
variables `AKSHARA_IMAGE_PROVIDER=cloudflare` and `CLOUDFLARE_ACCOUNT_ID`
and repository secret `CLOUDFLARE_API_TOKEN`.

Generating a comic sends each scene description and relevant character details
to Cloudflare Workers AI. This can include information from private uploads.
FLUX.1 Schnell returns square artwork. The reader displays captions separately.
Existing comics are kept until the reader selects Regenerate. Each generation
uses Workers AI quota. Changing the dialogue language reuses the artwork.
