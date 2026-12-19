# Phase 4: Dashboard, notifications, search, design, settings, team, 2FA

**Goal:** remaining admin pages run on the API.
**Spec refs:** K-00…K-11, S-01…S-07, Q-01…Q-12, E-05…E-07, R-01…R-14, R-20/R-21, A-14…A-18, §4.3, §9.2.
**Depends on:** phase 3 (orders exist to aggregate).

## Scope

| Group | Endpoints |
| --- | --- |
| Overview | K-00 dashboard (one call: KPIs with previous-period deltas, revenue/orders series zero-filled, top products, low stock, pending), K-01…K-06; K-07…K-10 may return derived data until T-60 events exist (phase 6) |
| Notifications | S-01…S-03 list/read, S-04 SSE for new orders |
| Search | S-05 command palette (orders, products, customers, pages, actions) |
| Design | Q-01 get, Q-02 autosave draft (ETag/If-Match), Q-03 discard, Q-04 publish (AA contrast check, 422 CONTRAST_FAILED, recompute uniqueness), Q-05/Q-06 history, Q-07 restore, Q-09 content fast path, E-05 validate, E-07 preview token |
| Settings | R-01…R-06 (commerce, general, static pages with sanitised content) |
| Team | R-10…R-14 invitations (7-day token), role change (cannot remove last OWNER), R-20/R-21 |
| 2FA | A-14…A-18 TOTP + recovery codes; login 2FA challenge A-17 |
| Audit | S-06 audit log (OWNER); add actions from §12.3 |

Public storefront must serve the **published** design only; preview needs the token.

## Prompt A: backend

```
Backend repo. Read docs/phases/phase-4-dashboard-design-settings.md and the BACKEND-API.md sections it lists.
Implement packages analytics (aggregation pipelines with $dateTrunc and zero-fill), notification (+SSE
emitter), search, design (published/draft/history in store_designs), settings, team, twofactor (TOTP,
secret encrypted at rest from env key). Reuse validation from phase 1 E-05. Audit every write.
```

## Prompt B: test

```
Tests: KPI maths against fixture orders including previous-period deltas and empty ranges; series have one
point per day; publish blocks low-contrast palette; draft autosave with stale If-Match gives 409; restore
creates draft; last OWNER cannot be removed; invitation accept flow; TOTP enable/login/recovery code single use;
SSE delivers an order.new event; role matrix from 9.2 for settings and design. Postman "Phase 4".
```

## Prompt C: frontend

```
Frontend repo. Overview uses K-00 (range toggle refetches); bell uses S-01..S-04; Ctrl+K palette uses S-05
(debounced); Appearance: editor autosaves via Q-02 (debounce 800ms), Publish Q-04, Discard Q-03, history +
restore Q-05..Q-07, preview token E-07; Settings forms use R-*, team uses R-10..R-14, Security tab does 2FA
setup (QR from A-14, enable A-15, recovery codes shown once) and change password A-08; login handles
twoFactorRequired. Remove the now-unused Zustand actions (saveDesign etc.). Update status.md. tsc + vitest.
```

## Prompt D: verify and deliver

```
Browser with API: Overview numbers match the Orders page totals; place an order in the storefront and see the
bell and dashboard update; edit design, reload (draft persists), publish and see the storefront change,
restore an old version; change tax rate and see checkout totals change; invite a MANAGER, sign in as them and
confirm they cannot see Team; enable 2FA and sign in with a code. 375px + 1280px. Report.
```

## Definition of done

- [x] `verify` + Postman green
- [x] Overview, Appearance, Settings, Team, Security, bell and Ctrl+K on the API
- [x] Report delivered; waiting for OK
