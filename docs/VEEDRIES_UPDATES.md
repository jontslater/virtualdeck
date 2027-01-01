# Veedries edition auto-updates

Virtualdeck Veedries edition updates through `electron-updater` from GitHub Releases on `jontslater/virtualdeck`. No separate backend is involved.

## Isolation from main VirtualDeck

| | Main VirtualDeck | Veedries edition |
|--|--|--|
| `appId` | `com.virtualdeck.app` | `com.virtualdeck.veedries` |
| Product name | VirtualDeck | Virtualdeck Veedries edition |
| Release tag | `vX.Y.Z` | `veedries-vX.Y.Z` |
| Release type | Release (latest) | Prerelease, never marked latest |
| Update file | `latest.yml` | `veedries.yml` |
| Installer | `VirtualDeck-Setup-X.Y.Z.exe` | `VirtualDeck-Setup-X.Y.Z-VeedriesEdition.exe` |
| Workflow | `release-windows.yml` | `release-veedries.yml` |

- Main installs follow GitHub's latest release, which skips prereleases. The `veedries-v` prefix also stays clear of main's `v*` tag trigger and version numbers.
- Veedries installs use `lib/veedries-update-feed.js`. It accepts only `veedries-v*` releases, reads only `veedries.yml`, and rejects any installer without the `-VeedriesEdition.exe` suffix.
- On this branch, `build:win:publish` and `build:win:publish:raven` refuse to run, so the main release workflow cannot publish from here.

## App behavior

About 3 seconds after launch the app checks for a newer Veedries release, unless auto-update is off in Preferences. It downloads in the background and then shows a small **Update ready, restart** prompt. Dismissing the prompt defers the install until the app quits. Failed startup checks are silent.

## Cut a new Veedries release

1. On `cursor/chat-games-beta-3437`, raise `version` in `package.json` (for example `npm version 1.2.15 --no-git-tag-version`). It must be higher than the installed version.
2. Commit and push the branch.
3. Push the same commit to a release branch named after that version:

   ```bash
   git push origin HEAD:refs/heads/release/veedries/1.2.15
   ```

   You can also create the branch `release/veedries/1.2.15` from this branch in the GitHub UI.
4. The **Release Veedries edition** workflow tests and builds the app, then publishes prerelease `veedries-v1.2.15` with the installer, `.blockmap`, and `veedries.yml`. It uses the built-in `GITHUB_TOKEN`.

The workflow also has a `workflow_dispatch` trigger (confirm with `publish-veedries`). GitHub only shows that button once the workflow file exists on the default branch, so use the release branch while Veedries stays off `main`.

Keep releases published as prereleases. Marking one as a full release would point main VirtualDeck at a release with no `latest.yml`.

## Test installers

Builds from **Windows test installer** include the updater and will pick up the next higher Veedries release. They are not offered as updates themselves. Installs made before this updater was added need one manual reinstall.
