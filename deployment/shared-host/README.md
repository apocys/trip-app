# Existing-host deployment

This recipe uses the existing `sycopa` SSH host, Node 22 at
`/opt/node-v22/bin/node`, and the owner's lingering user systemd manager. It
allocates no paid service, database, routing graph, container or public app port.
The app listens at `127.0.0.1:34193`; only the shared Caddy service terminates
public TLS for `miloroute.spawnkit.ai`.

The service is capped at 384 MiB. Its journal contains startup, shutdown and
metadata-only health checks; no access log is enabled. The five-minute monitor
distinguishes liveness from readiness. A readiness failure must be investigated,
not hidden by restarting the service. A host outage still needs external
monitoring and an operator; this local timer does not prove external uptime.

## Private layout and release preparation

All directories below are app-owned, mode 0700. `production.env` and any private
mapping or budget file must be mode 0600. Secrets remain outside releases and
outside the public web root.

```text
~/miloroute/
  releases/<commit-prefix>-<runtime-digest>/
  current -> releases/<release-id>
  previous -> releases/<previous-release-id>
  shared/production.env
  shared/state/budget.json
  shared/state/google-views.json
  shared/state/*-mappings.json
  backups/
```

Review `production.env.example` alongside `../.env.example`. Its disabled flags
are deliberate: hosting alone does not grant provider rights, configure accounts
or establish production readiness. Never set approval flags merely to make
readiness green. The monthly France restaurant preview is not enabled here.

After release checks pass and the source tree is frozen, create a runtime-only
candidate. Use the real full source commit; its separate runtime digest also
records the exact bytes, including any deliberately reviewed uncommitted bytes.

```sh
node scripts/shared-host-release.mjs stage /reviewed/source /private/candidate FULL_COMMIT
node scripts/shared-host-release.mjs verify /private/candidate/releases/RELEASE_ID
```

The helper includes only `package.json`, `public/`, `shared/`, `server/`, seven
operator scripts and the reviewed `deployment/shared-host/caddy-route.json`.
It rejects hidden files and symlinks. It copies no `.env`,
credentials, Git metadata, tests, screenshots or node_modules. Transfer that
verified release directory over the existing trusted SSH connection into
`~/miloroute/releases/`; do not pipe an unreviewed repository archive into a live
web root. Verify its fingerprint again on the host before activation.

Create `shared/state` before deliberately initializing new ledgers with the
existing `init-provider-budget.mjs` and `init-google-venue-admissions.mjs` scripts.
Every app instance must be stopped. If a ledger already exists, retain it;
initialization must never replace it. Do not reset a ledger to regain quota.

Install the three systemd files in `~/.config/systemd/user/`, owned by the app
user. Check the Node path and free loopback port first, then:

```sh
systemctl --user daemon-reload
systemctl --user stop miloroute.service
node scripts/shared-host-release.mjs activate /home/apocyz_runner/miloroute RELEASE_ID
systemctl --user enable --now miloroute.service miloroute-monitor.timer
node scripts/shared-host-check.mjs http://127.0.0.1:34193
```

An HTTP 200 liveness response with HTTP 503 readiness means the server is
running but its deployment/provider gates remain open. Report both.

## Shared proxy: administrator persistence is required

The existing `/etc/caddy/Caddyfile` is root-owned and the running Caddy service
does **not** start with `--resume`. A loopback admin-API change alone disappears
on service restart. Do not use an API-only insertion as durable deployment, and
do not alter other sites, run privileged containers, mount the host root, change
SSH host keys or use an unrestricted root experiment runner to bypass access.

`caddy-route.json` is the authoritative single-host route. The accompanying
`Caddyfile` describes its primary handlers, but a plain Caddyfile append does not
preserve the owned subroute's error handler. An administrator must use the normal
reviewed JSON/API persistence workflow, including `--resume` or an authoritative
JSON config, without changing other sites. This requires normal proxy change
authority; the application does not alter the root service. The operator must:

1. Take a mode-0600 backup and record the SHA-256 of the current root-owned file.
2. Verify no existing `miloroute.spawnkit.ai` site or active conflicting route.
3. Build a candidate containing the exact reviewed JSON route, retaining all
   other site configuration. Do not silently drop its `subroute.errors` field.
4. Validate the **whole candidate** with `caddy validate --config CANDIDATE` and
   verify the service's persistent config source is the reviewed one.
5. Under the normal shared-proxy deployment lock, compare the current SHA-256
   with the recorded value immediately before an atomic file replacement. Abort
   if another deployment has changed it. Preserve owner, group and mode.
6. Reload the existing Caddy service, then verify this host's certificate, app
   liveness, readiness, asset MIME types, private-path denial and body limits.
   Check representative pre-existing sites still work.
7. If reload fails, restore the backup **only if the current file still has the
   candidate's SHA-256**. Never overwrite a newer operator's update.

Do not import the host's generic `security_headers` snippet: it denies
geolocation and logs exact request URLs. This site's policy permits same-origin
GPS and keeps access logging off. `/shared/fuel-split.mjs` and the other explicit
shared browser modules remain public; provider state is physically elsewhere.

## App-owned staging route recovery

While administrator persistence is pending, an explicitly authorized staging
host may use `miloroute-proxy.service` and its timer. This is a **recoverable
staging configuration**, not native Caddy configuration durability or production
acceptance. The root Caddyfile and existing sites stay unchanged. A Caddy reload
or restart removes the route; the timer reinstates it after up to about 35
seconds plus local request time and certificate recovery. Host/service failures
can extend this gap. Do not promise a hard outage bound.

Install the proxy unit and timer **disabled first** for review. Activation needs
the explicit private enable marker and a healthy local Miloroute process:

```text
~/miloroute/shared/managed.enabled  (app-owned mode 0600)
contents: miloroute-staging-v1 followed by one newline
```

The helper reads only the fixed loopback admin endpoint, its HTTPS listener and
route array. It checks the complete reviewed route digest and its one owned ID,
rejects conflicting hostnames, covering wildcards or IDs, and accepts an existing
route only when it is identical. It reads the array's ETag from HTTP trailers on
Caddy 2.6, then issues at most one `PUT` inserting the exact-host route at index
zero with `If-Match`. It never submits a full configuration or replaces an array,
server or another site's route. HTTP 412 stops the invocation; there is no blind
retry. It verifies the full route afterward without logging other sites' config.
Each HTTP request is bounded to three seconds and 512 KiB of metadata. The
reviewed route uses Caddy 2.6's `skip_log` handler to suppress exact-address access
logs even though the shared HTTPS server logs other hosts.

Access-log suppression alone is insufficient: Caddy's server error logger also
includes request URIs. The owned subroute therefore consumes handler errors with
static, non-cacheable JSON responses before they reach that logger. It preserves
the original status. One exact exception corrects Caddy 2.6's nested body-limit
error: only status 502 with a message ending in `: HTTP 413: http: request body
too large` maps to 413. Original 413 errors, including oversized chunked bodies,
also use `BODY_TOO_LARGE`; an unrelated connection failure stays 502. No URI,
header, provider message or error placeholder is rendered in the response.

Route upgrades are deliberate operator actions, not reconciliation. Keep the
same owned ID and version its complete definition by source commit and SHA-256.
For the initial error-privacy upgrade, the prior digest is
`f606355b40d57d9cf34dfb5378c466137d5d8c728454a905995f8ce1b483093e` and
the reviewed replacement is
`840ff50b7e686bd9834d781bdf288adc0b85d615398776db9b1b3905c606beea`.
The follow-up original-413 correction transitions that exact `840ff50b...` object
to `bb1c12365d5b35977f338a14cd180840a501df536f39d7f7b99c6885e7d9d533`.
Stop the proxy timer and its oneshot and remove the private enable marker. In
**one fresh GET of the route array**, retain its ETag and verify its owned object
equals the exact archived prior object, its ID occurs only once, and the derived
array index is that object. These checks and `If-Match` must use the same read;
never validate an old object and subsequently fetch a newer ETag. An approved
operator may issue one `PATCH /config/apps/http/servers/srv0/routes/INDEX` to
that derived index with that snapshot's `If-Match` and only the reviewed
replacement. Using the concrete path also avoids a separate ID lookup. Abort on conflict or
HTTP 412 without retrying or overwriting other configuration. Verify the complete
replacement and unchanged other-route/root-file fingerprints before enabling
the new release's marker and timer. The ordinary reconciler still accepts only
its exact current route and never upgrades an existing route automatically.

Removing `managed.enabled` disables further insertion. To deliberately remove
the host, remove that marker and stop/disable the timer **before** an authorized
operator deletes the exact owned route; otherwise the next check repairs it.
Do not have this reconciler and an administrator's persistent route manage the
same hostname at the same time. For the permanent root-file approach, disable
reconciliation first and resolve the owned route under normal proxy change
control. Do not restart shared Caddy to exercise this staging timer while other
projects are active; verify restart recovery with an isolated Caddy instance.

Official references: [Caddy API concurrency and route insertion](https://caddyserver.com/docs/api),
[service persistence](https://caddyserver.com/docs/running), and
[the log-skip rename](https://caddyserver.com/docs/caddyfile/directives/log_skip).

## Backup, restart and rollback

For a deployment or migration, stop every writer to `shared/` and confirm a
clean shutdown, or use a consistent read-only filesystem snapshot. Run the
following commands from a reviewed source checkout. The backup helper is an
operator tool outside the served runtime. Provision both output parents as
operator-owned directories with mode 0700. Use encrypted storage for these
private, unencrypted copies and verify that the expected off-host volume is
mounted before selecting it as the backup destination.

```sh
snapshot=$(node deployment/shared-host/state-backup.mjs backup /private/app/shared /private/backup-volume/miloroute) || exit 1
node deployment/shared-host/state-backup.mjs restore-drill "$snapshot" /private/drills
```

The helper copies credentials, mappings, owner configuration and quota ledgers,
checks the copies against a private SHA-256 inventory and prints only the new
directory path. A drill creates another fresh directory and preserves active
state. Restart the application after the offline copy and check health and
readiness. Include the exit status in operator monitoring. Schedule the job
only with an approved snapshot or maintenance window. Retain a tested previous
release and backup, enforce retention on the dedicated destination and remove
completed private drill copies after review.

For code rollback, stop the app, verify the previous immutable release and
activate its ID using the same helper, then start and check liveness/readiness.
Activation changes only release symlinks; **keep the current shared state and
all provider counters**. State restoration is a separate incident operation
requiring every instance stopped and explicit reconciliation of usage since the
backup. Never restore old counters as part of ordinary rollback.

Acceptance needs both restart tests: app restart with unchanged ledgers and
proxy configuration persistence. Do not restart the shared proxy merely to test
Miloroute while other projects are active; static configuration plus an
administrator-approved maintenance check can establish that gate.

## Owner administration

The optional `/admin` panel uses a separate private bootstrap under `shared/admin`. Follow [the owner-panel guide](../../docs/ADMIN-PANEL.md) before setting `TRIP_ADMIN_STATE_DIR` and the exact HTTPS `TRIP_ADMIN_ORIGIN` in `shared/production.env`. Credentials and settings stay outside immutable releases; existing admission ledgers are never reinitialized. Apply drains and reconstructs only this app. It does not change shared proxy configuration, supplier rights or account billing.

New owner-panel releases use release manifest schema 2 (seven operator scripts). The new verifier also accepts the exact legacy schema-1 runtime fingerprint so activation and rollback can retain an older release. Use the **new candidate release's** `scripts/shared-host-release.mjs` to verify and activate both sides; the historical six-script verifier cannot validate the new schema. Keep the new verified helper available even if `current` is rolled back.

Artifact verification does not make an old runtime understand new owner settings. The default activator rejects schema-2 to schema-1 rollback before changing either symlink. An operator must first stop the app and reconcile the intended effective flags/keys into the legacy private base environment; only then may `activate-legacy-reviewed PRIVATE_APP_ROOT RELEASE_ID` acknowledge that reviewed configuration boundary. Do not use the override as an automatic failure fallback after owners have saved settings.
