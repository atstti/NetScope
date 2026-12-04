# NetScope contributor notes

- Use Node.js 24 and npm. Run `npm ci`, `npm test`, and `npm run build` before submitting a change.
- Keep Electron main and preload entry points in `electron/` and the React renderer in `src/`. Run `npm run test:desktop` for UI, preload, or Electron changes.
- Keep Electron context isolation, sandboxing, web security, and the explicit IPC surface. Validate frames in main-process handlers.
- Request measurement consent before starting the Cloudflare engine. Keep automatic result reporting disabled and preserve real sample timestamps or documented observation timestamps. Represent missing values as null and render them as N/A.
- Leave TURN and signing credentials out of source control. Keep Cloudflare TURN key issuance in the main process and persist TURN keys only through OS encryption.
- Use deterministic fixtures only in tests. Run the opt-in `npm run test:live` when checking the live engine with permission for its test traffic.
- Update the Japanese manual and measurement notes when changes affect the user or metric semantics. Keep dependency licenses and `package-lock.json` current.
