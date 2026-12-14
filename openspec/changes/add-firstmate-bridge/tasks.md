## 1. Foundation

- [ ] 1.1 App skeleton in `apps/firstmate-bridge`, the identity gate, the config check and synthetic fixtures (`bridge-identity-gate`).

## 2. Read path

- [ ] 2.1 The read-only record reader and the crew model (`bridge-record-reader`).
- [ ] 2.2 The environment endpoint and the crew snapshot (`bridge-environment-endpoint`).
- [ ] 2.3 The poll, the diff and the live crew stream (`bridge-live-stream`).

## 3. Crew view

- [ ] 3.1 A first crew view in the web part that renders the crew payload. Its layout is not specified here.

## 4. Settings

- [ ] 4.1 The settings store, the API, the broadcast and the refresh link (`bridge-settings`).
- [ ] 4.2 A Settings page in the web part.

## 5. Runbook

- [ ] 5.1 The loopback bind, the user service with restart and the tailnet forward (`bridge-runbook`).

## 6. Delivery

- [ ] 6.1 `npm test` and `npm run build` in `apps/firstmate-bridge` pass.
- [ ] 6.2 `openspec validate add-firstmate-bridge` passes.
- [ ] 6.3 Archive the change as its own docs commit when the code lands.
