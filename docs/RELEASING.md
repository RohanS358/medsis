# Making a release

1. Raise `version` in `package.json` (`npm version 1.2.0 --no-git-tag-version`). Both apps take their version from there.
2. In `CHANGELOG.md`, give the changes a heading with that number: `## 1.2.0`.
3. Merge to `main`, then tag it: `git tag v1.2.0 && git push origin v1.2.0`.

[`release.yml`](../.github/workflows/release.yml) then does the rest: it makes a draft, builds for Linux, Windows, macOS and Android, installs or unpacks each desktop app, opens it, waits until it has fetched its AI, asks its own AI a question, and publishes only when all of that worked. If the tag and `package.json` differ, or the change list says nothing about the version, it stops at once.

To try it without publishing, start *release* by hand on the Actions page, for all systems or one. The result stays a draft.

## The phone app's signing key

Android installs an update only if it is signed with the same key as the app it replaces. The key must never be in this repository, and if it is lost, everyone has to remove the app and start again. So keep a copy somewhere safe.

To let GitHub sign, add two secrets under *Settings, Secrets and variables, Actions*:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE` | the keystore file as base64: `base64 -w0 release.jks`. The key in it is called `medsis` |
| `ANDROID_KEYSTORE_PASSWORD` | its password |

Without them the phone app is built and tested, but not added to the release. Then sign it on your own computer and add it:

```bash
cd phone && MEDSIS_KEYSTORE=/path/to/release.jks MEDSIS_KEYSTORE_PASSWORD=... ./gradlew :app:assembleRelease
```

## How a new version reaches people

From 1.2.0 on, the apps look at the latest published release of this repository and fetch it themselves: the laptop app with electron-updater (`src/main/update.ts`), the phone in `NewVersion.kt`. For that:

- **The repository must be public.** While it is private, GitHub answers the apps with "not found", and they stay as they are.
- The release needs `latest.yml`, `latest-linux.yml` and `latest-mac.yml`, which `release.yml` adds, and a phone app whose name ends in `-android.apk`.
- The phone app must be signed with the same key as the one before it, or Android refuses it.
- Version 1.1.0 does not know how to look. People who have it install 1.2.0 once by hand.

## Why the AI is not in the installers

A file on a GitHub release can hold 2 GB, and so can a Windows installer. The AI's model alone is 2.7 GB. So each installer is one file without it, and the installed app fetches the model at the first start ([`src/main/model.ts`](../src/main/model.ts)) from `registry.ollama.ai`, pinned by its checksum. If that address ever stops working, new installations can't get the AI: change `FROM` there and make a release.
