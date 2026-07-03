# Deploy WP PO Translate to GitHub

Two ways to publish **only the tool** (no personal site data).

---

## What gets published (safe)

```
wp-po-translate/
  README.md
  DEPLOY.md
  package.json
  config.example.json
  setup.ps1
  compile.ps1
  cleanup.ps1
  .gitignore
  bin/
  lib/
```

## What must NOT be published

| Never upload | Contains |
|--------------|----------|
| `config.json` | Your email, paths |
| `catalog.json` | Your site’s translated strings |
| `state/` | Progress + failed-string logs from your site |
| `node_modules/` | Dependencies (reinstall with npm) |

---

## Option A — PowerShell (recommended)

### 1. Copy tool to a clean folder

```powershell
$src  = "C:\path\to\your-theme\tools\kdr-translate"
$dest = "C:\Users\YOU\projects\wp-po-translate"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item "$src\README.md","$src\DEPLOY.md","$src\package.json","$src\config.example.json" $dest
Copy-Item "$src\setup.ps1","$src\compile.ps1","$src\cleanup.ps1","$src\.gitignore" $dest
Copy-Item "$src\bin","$src\lib" $dest -Recurse
```

### 2. Verify no personal files

```powershell
cd $dest
Get-ChildItem -Recurse -File | Select-Object FullName
# Must NOT see: config.json, catalog.json, state\
```

### 3. Create GitHub repo (website)

1. Open [https://github.com/new](https://github.com/new)
2. Repository name: `wp-po-translate` (or any name)
3. **Public** or Private
4. Do **not** add README (you already have one)
5. Click **Create repository**

### 4. Push from PowerShell

```powershell
cd C:\Users\YOU\projects\wp-po-translate
git init
git branch -M main
git add README.md DEPLOY.md package.json config.example.json setup.ps1 compile.ps1 cleanup.ps1 .gitignore bin lib
git status
# Confirm: no config.json, no state/, no catalog.json

git commit -m "Initial release: WP PO Translate — WordPress PO/MO fill tool"
git remote add origin https://github.com/YOUR_USERNAME/wp-po-translate.git
git push -u origin main
```

Use **GitHub Desktop** or **SSH** if you prefer:

```powershell
git remote add origin git@github.com:YOUR_USERNAME/wp-po-translate.git
```

---

## Option B — GitHub website only (no git locally)

1. Create empty repo at [github.com/new](https://github.com/new)
2. Open the repo → **Add file** → **Upload files**
3. Drag only the safe files listed above (`bin/`, `lib/` folders included)
4. **Do not** upload `config.json`, `catalog.json`, or `state/`
5. Commit with message: `Initial release`

---

## After publishing — how others use it

```powershell
git clone https://github.com/YOUR_USERNAME/wp-po-translate.git
cd wp-po-translate
powershell -ExecutionPolicy Bypass -File setup.ps1
# Edit config.json for their theme
node bin/fill.js es
powershell -ExecutionPolicy Bypass -File compile.ps1
```

---

## Deploy translations to a live WordPress site (not GitHub)

This is separate from publishing the tool.

### PowerShell + SFTP (example with WinSCP CLI or manual)

1. Run locally:

```powershell
cd tools\wp-po-translate
powershell -ExecutionPolicy Bypass -File compile.ps1
```

2. Upload via hosting panel (cPanel, Plesk, LiteSpeed) or FTP client:
   - Local: `your-theme\languages\*.mo`
   - Remote: `/wp-content/themes/your-theme/languages/`

3. Purge cache in LiteSpeed / WordPress cache plugin.

### No PowerShell on server

Only `.mo` files need to reach the server — build them on your PC, upload `.mo` files only. The tool does not run on the web server.

---

## Checklist before every `git push`

- [ ] `git status` shows no `config.json`
- [ ] No `catalog.json` or `state/` staged
- [ ] `config.example.json` uses `your-theme`, not a real text domain with private branding
- [ ] README examples use `you@example.com`, not a real address
