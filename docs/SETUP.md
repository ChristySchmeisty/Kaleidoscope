# Setting up the GitHub repository

This guide takes you from the ZIP to a working repository with automatic releases and self-updating apps on all your PCs.
You need: a GitHub account, [Git](https://git-scm.com/download/win) and [Node.js 20+](https://nodejs.org) on your main PC.
(Prefer clicking over typing? [GitHub Desktop](https://desktop.github.com) does steps 2–3 with buttons.)

## 1. Create the repository on GitHub

1. github.com → **New repository**
2. Name: `kaleidoscope` (any name works).
3. **Public** or **Private**:
   - *Public* – simplest: the apps can update without any login.
   - *Private* – also fine, but every PC then needs a read-only token (see step 6).
4. Do **not** add a README, .gitignore or license (the project already has them) → **Create repository**.

## 2. Upload the project

Extract the ZIP, open a terminal in the extracted `kaleidoscope` folder and run:

```bash
git remote add origin https://github.com/<your-name>/kaleidoscope.git
git branch -M main
git push -u origin main
```

(The folder is already a Git repository with a first commit.) Git asks you to log in to GitHub once.

## 3. Allow GitHub Actions to create releases

Repository → **Settings → Actions → General → Workflow permissions** → *Read and write permissions* → Save.

## 4. Make the first release

```bash
git tag v26.0.0
git push origin v26.0.0
```

Repository → **Actions**: the “Release” workflow runs for ~5 minutes. Afterwards **Releases** shows
`Kaleidoscope-26.0.0-win-x64.zip` and `app-update.json`.

## 5. Install on every PC

Download the ZIP from Releases, extract, start `Kaleidoscope.exe`. That’s it – from now on each PC updates itself on start.

Moving from the old portable folder (v25)? Copy the old `daten` folder into the new folder (next to `Kaleidoscope.exe`);
it is renamed to `data` automatically and all your settings and GIFs are back. Without it, the app takes over the settings
of the old installed exe on that PC.

## 6. Only for a private repository: token per PC

1. github.com → your avatar → **Settings → Developer settings → Fine-grained tokens → Generate new token**
2. Repository access: *Only select repositories* → `kaleidoscope`. Permissions: **Contents: Read-only**. Expiration as you like.
3. On each PC create `data\update.json` next to the exe:
   ```json
   { "token": "github_pat_…" }
   ```

## Everyday work: making a new version

```bash
npm install                 # once
npm start                   # try your changes
npm run bump -- 26.1.0      # new version number everywhere
# write what changed into CHANGELOG.md
git commit -am "v26.1.0: what changed"
git tag v26.1.0
git push --follow-tags
```

Every installed app shows “Updated to v26.1.0” on its next start.
If you changed anything in `desktop/` (the exe), use `npm run bump -- 26.1.0 --shell`: the apps then ask the user to download the new ZIP.

## Getting changes from Claude

- Easiest: connect GitHub in claude.ai (Settings → Connectors → GitHub) and give access to this repository – Claude can then
  push branches/commits directly and you only review and tag.
- Without that, Claude sends the changed files; copy them into the repository, check with `npm start`, commit, bump, tag.

## Settings in `data/update.json` (optional)

| Key | Meaning |
|---|---|
| `auto` | `false` = no automatic update on start (same as Settings → Updates → Off) |
| `repo` | `"owner/name"` – overrides the update source baked in by the release |
| `token` | read-only token for a private repository |

## Troubleshooting

- **“No update source”** in Settings → Updates: the exe was built locally, not by GitHub Actions. Add `"repo": "<you>/kaleidoscope"` to `data/update.json`.
- **Release workflow fails at “Check files and version”**: the tag and the app version differ – run `npm run bump -- X.Y.Z`, commit, tag again.
- **Something broke after an update**: the previous files are in `data/app-backup` – copy them back into `app/`, and set `"auto": false` until it’s fixed.
