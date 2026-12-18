# Phase 5: Provisioning, domains/DNS/SSL, credentials, ZIP export

**Goal:** replace the simulated pipeline and success screen with real jobs, still with demo-safe fallbacks.
**Spec refs:** G-01…G-07, H-02…H-11, I-01…I-11, J-02/J-03, §2.4 (jobs), `src/platform/pipeline.ts` step ids.
**Depends on:** phase 4.

## Scope

| Group | Endpoints |
| --- | --- |
| Jobs | `jobs` collection + executor (`AsyncConfig`), G-06 poll |
| Provisioning | F-01 now returns `202` with `jobId` and status `provisioning`; steps `validate, workspace, design, pages, catalog, admin-ui, account, dns, tls, redirects, health, live`; G-01, G-02 SSE (`Last-Event-ID` resume), G-03 skip-wait and G-07 delay (only `DEMO_MODE`), G-04 retry, G-05 cancel |
| Domains | H-02 availability, H-03 purchase (simulated payment in demo), H-04…H-11 records, verify, ssl, redirects, health. DNS check behind an interface (`DnsVerifier`): real lookup impl + demo impl that flips to `verified` |
| Success screen | I-01, I-02 one-time credentials reveal (410 afterwards), I-03, I-04 e-mail, I-10 QR |
| Export | I-05 config, I-06 build ZIP job, I-07 status, I-08 signed expiring download, I-09 DNS-SETUP.md. ZIP content mirrors the frontend `ExportModal` file list; include standalone build files from `public/standalone` served by the frontend host or copied into backend resources |

## Prompt A: backend

```
Backend repo. Read docs/phases/phase-5-provisioning-domains-export.md, BACKEND-API.md G-*, H-*, I-*, 2.4, and
frontend src/platform/pipeline.ts, steps.tsx (domain), ExportModal.tsx. Implement packages job, provisioning
(SSE with SseEmitter + persisted events), domain, export. Provisioning must be restart-safe: steps idempotent,
state in Mongo. exportConfig must strip passwords and member data. Credentials reveal is atomic one-time.
```

## Prompt B: test

```
Tests: job runs all 12 steps in order with a fake DnsVerifier; failure at step N then retry resumes at N; cancel;
SSE stream emits step/log/done and resumes with Last-Event-ID; reveal credentials twice gives 410; export ZIP
contains expected files, no password hash anywhere (grep the ZIP); download link expires and is signed;
domain taken 409; SSL before DNS 422. Postman "Phase 5" including SSE via curl in a pre-script or a documented
manual step.
```

## Prompt C: frontend

```
Frontend repo. Provisioning screen subscribes to G-02 (EventSource with fetch-based fallback for the auth
header, or short-lived stream token) instead of timers; keep the demo checkboxes mapped to G-07/G-03. Success
screen: I-01, I-02 (shown once, "I saved it" calls I-03), I-04, QR from I-10, domain status H-04/H-07. Domain
admin page H-*. Export modal builds through I-06..I-08 with progress. Delete the local pipeline timers behind
the API flag. tsc + vitest; update status.md.
```

## Prompt D: verify and deliver

```
Browser with API: create a store, watch live provisioning with the delay option and skip, reach success,
reveal credentials once (second reveal blocked), download the ZIP, unzip it and open index.html offline, check
no secret in the archive, verify domain flow in admin Domain page. Report with file listing.
```

## Definition of done

- [ ] `verify` + Postman green; failure/retry paths tested
- [ ] Provisioning, Success, Domain and Export on the API; ZIP opens offline
- [ ] Report delivered; waiting for OK
