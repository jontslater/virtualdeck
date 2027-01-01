# Veedries edition auto-updates

Virtualdeck **Veedries edition** uses `electron-updater` against GitHub Releases on `jontslater/virtualdeck`, on an **isolated channel** so it never shares feeds with main VirtualDeck.

## Isolation

| | Main VirtualDeck | Veedries edition |
|--|--|--|
| `appId` | `com.virtualdeck.app` | `com.virtualdeck.veedries` |
| Product name | VirtualDeck | Virtualdeck Veedries edition |
| Updater feed file | `latest.yml` | `veedries.yml` |
| Installer artifact | `VirtualDeck-Setup-X.Y.Z.exe` | `VirtualDeck-Setup-X.Y.Z-VeedriesEdition.exe` |
| Release workflow | `.github/workflows/release-windows.yml` (tags `v*`) | `.github/workflows/release-veedries.yml` (`workflow_dispatch`) |

Veedries sets `autoUpdater.channel = 'veedries'` and `allowPrerelease = true` at runtime. Main builds keep reading `latest.yml` only.

## App behavior

- On launch (~3s), checks the `veedries` channel when Preferences → auto-update is enabled.
- When an update finishes downloading, shows **Update ready, restart**.
- Manual: Tools / Preferences → Check for Updates.

## Cut a new Veedries release

1. On branch `cursor/chat-games-beta-3437` (or the current Veedries friend-test branch), bump `package.json` `version` (semver).
2. Push the branch.
3. In GitHub Actions, run **Release Veedries edition** (`workflow_dispatch`).
4. Set input `confirm` to exactly `publish-veedries`.
5. Wait for the job. It runs `npm run build:win:publish:veedries`, which uploads the NSIS installer, `.blockmap`, and **`veedries.yml`** to a GitHub Release for that version.

Do **not** use the main `Release Windows installer` tag workflow from this branch if you want to keep main’s `latest.yml` untouched — that workflow publishes whatever `package.json` on the checked-out ref specifies. Veedries releases must go through `release-veedries.yml`.

## Local publish (maintainers)

```bash
export GH_TOKEN=...   # contents:write
npm ci
npm run build:win:publish:veedries
```

## Friend-test installers (no channel publish)

PR / test builds from **Windows test installer** upload a Actions artifact only (not `veedries.yml`). Those builds do not become updater targets unless you also run the Veedries release workflow.
