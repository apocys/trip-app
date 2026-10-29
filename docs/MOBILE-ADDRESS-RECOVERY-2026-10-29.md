# Mobile address recovery — 29 October 2026

**Live address search and road planning work through a temporary browser recovery service. The installed phone app has not been repaired or verified yet.** A signed recovery update is prepared, with no phone queries or installation performed.

## Incident and scope

The last recorded ordinary beta5 depended on a temporary origin whose hostname no longer resolves. Its local gateway was stopped, and its development CA/leaf expired on 28 October. This provides a service-level explanation consistent with “address search unavailable”; today's installed phone configuration was not inspected.

No application runtime code changed. Seven served files match the last complete 47-suite source receipt; that gate was not rerun for this service/package recovery. Full hashes are recorded in [verification.json](assets/mobile-address-recovery-2026-10-29/verification.json).

## What was observed through the app

Using actual app controls against IGN and OSRM, with no lookup/routing fixtures:

- A public-place origin and street destination were returned and selected.
- The app displayed a **552.1 km road, 6h02 estimated driving and two road alternatives**, with the map rendered.
- The new HTTPS endpoint passed certificate verification and returned health 200.

The three route screenshots and accessibility capture remain private; only their hashes are published. This proves the tested address/road path, not installed-phone recovery or commercial-provider completeness.

## Prepared update and data boundary

Ordinary Android **0.3.0-beta.7, code 20261032** is built with the same beta signer, non-debuggable and without the fixture CA. APK SHA-256: `674bd10cab4e126bc3e4b199aaffd66c7ebf0d2994b80f69d5fb6732a74adbdd`. It has **not been installed**; physical-device actions are zero.

The service origin changes. Existing trips/profile stored under the old origin have **not been automatically migrated or proven usable under the new origin**. Same-signer packaging does not establish that data continuity. Migration/export/import and clear recovery UX remain required acceptance work.

## Temporary workaround, not durable hosting

The service and tunnel are intentionally left running for browser use while the Mac and both processes remain alive. Quick Tunnels are intended for testing/development, have no uptime guarantee, change hostname on creation and stop serving when their process stops. [Cloudflare Quick Tunnels documentation](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

Open gates are **stable always-on hosting with automated TLS and a real address probe**, old-origin data migration, and installation/testing of the exact signed phone artifact. The temporary host does not close them. No production deployment was performed. Public evidence omits private hosts/URLs, device/process identifiers, key paths, GPS, precise trip labels and screenshots.
