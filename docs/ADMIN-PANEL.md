# Owner administration

Open `/admin` on the same origin as Miloroute. It is a separate, French-first interface with an English option; it does not add scripts or settings to the traveller's trip screens. The panel remains unavailable until an owner bootstrap is configured.

## What the owner can manage

| Service | Key to enter | Scope |
| --- | --- | --- |
| TomTom | `TRIP_TOMTOM_KEY` | Route previews; operator review remains required |
| Nuitée / LiteAPI | `TRIP_LITEAPI_KEY` | Select sandbox or production to match the key; sandbox is test inventory |
| TollGuru | `TRIP_TOLLGURU_KEY` | Toll estimates; the current trial hold and expiry review remain separate |
| Chargeprice | `TRIP_CHARGEPRICE_KEY` | Tariff estimates after commercial, station, vehicle and retention review |
| Overpass.ch | `TRIP_OVERPASS_CH_KEY` | Managed food/aire source only; another operator-managed source may need no key |
| Google Places UI Kit | `TRIP_GOOGLE_BROWSER_KEY` | Restricted browser key and reviewed exact-venue mappings |
| IGN, fuel and IRVE discovery | No key | Public-source usage conditions and coverage still apply |

Each provider card shows the exact field, a setup link, credential presence, prerequisites and requested/current state. Keys are write-only: an empty replacement field keeps the current key. Saving a key neither verifies its supplier entitlement nor activates the service. The IRVE switch controls **dynamic occupancy**, not static station discovery. The fuel feed is read-only in this panel.

Save prepares private settings. **Apply** drains and restarts only the app's provider services; active searches stop and trips may need rechecking. Existing spent counters are retained. Requested changes, held credentials and blocked providers remain visible; a saved setting is not proof of live supplier access. Provider endpoints, private paths, mapping registries, legal approvals and booking/payment controls cannot be edited here.

KPIs come from current server state: configured switch counts, daily/monthly app admissions, API requests/errors and response timing since the current app runtime started. Usage periods are UTC. Unknown values stay unknown. Admissions are not invoices, provider-account spend, unique travellers, revenue or completed trips; upstream health is not probed by opening the panel.

## Bootstrap once, outside the web interface

Use the same OS account that runs Miloroute. Choose an absolute private directory outside every public web root. Its parent must exist. The script creates owned mode-0700 state and mode-0600 files and refuses to replace an existing bootstrap.

```sh
node scripts/admin-setup.mjs --state-dir /absolute/private/miloroute-admin
```

The terminal asks for an owner password twice without echoing it. Alternatively, create a generated password in a separate owned mode-0700 directory, without printing it:

```sh
node scripts/admin-setup.mjs --state-dir /absolute/private/miloroute-admin --generate --password-file /absolute/private/owner-access.txt
```

Configure the following in the private deployment environment, then restart the app normally:

```dotenv
TRIP_ADMIN_STATE_DIR=/absolute/private/miloroute-admin
TRIP_ADMIN_ORIGIN=https://your-miloroute-host.example
TRIP_ADMIN_ENABLE_ALLOWLIST=geography,google,charging
```

The exact HTTPS origin is mandatory in production. The allowlist permits only reviewed provider IDs to be enabled through the panel; existing operator-enabled services and key-free controls follow the documented server policy. Disabling is always available. Keep unreviewed TomTom and the held TollGuru trial outside this list. Native provider approvals, private ledgers, positive caps and supplier prerequisites remain additional requirements. Restoring a setting must not restore a permission that the operator has revoked.

`auth.json` contains a password hash; `settings.json` contains write-only credentials, settings and a bounded metadata-only change history. Keep both private and back them up separately from immutable releases. Treat password recovery as a deliberate operator task while the app is stopped; there is no unauthenticated reset route. No panel action initializes, migrates or resets a billing or Google-admission ledger.

Owner sessions expire after eight hours and use HttpOnly, SameSite=Strict cookies, Secure on production HTTPS. Configuration writes require the configured origin, a session CSRF token and the latest revision. Stale edits conflict instead of overwriting newer changes. Use one app process for this control plane, as for the existing single-host state architecture.

## Deployment layouts

- **Existing shared host:** use `~/miloroute/shared/admin` for bootstrap/settings and retain `shared/production.env`, provider ledgers and mappings. The allowlisted release includes `scripts/admin-setup.mjs`; it copies no private state. Applying settings does not edit Caddy, install services or activate supplier accounts.
- **Managed container:** bootstrap `/state/admin` inside the existing private `/state` mount using the app's OS identity; set `TRIP_ADMIN_STATE_DIR=/state/admin`.
- **Self-hosted routing container:** use `/budget/admin` inside the writable private budget-state mount; set `TRIP_ADMIN_STATE_DIR=/budget/admin`. Do not put credentials in the read-only provider/public source mount.

Both compose recipes forward the admin directory/origin/allowlist. The Docker image includes the bootstrap script. Host-mounted state must have the app UID and private permissions before starting it. Adding this panel does not close the outstanding production, supplier-rights or physical-phone acceptance gates.

Legacy releases do not read owner settings. Automatic rollback to a pre-panel release is blocked: an operator must reconcile effective base settings before explicitly acknowledging a legacy rollback. Preserving private files alone does not preserve the behavior of a runtime that ignores them.
