# Deploying the Atlas

## Automatic test deployment (GitHub Pages)

Every push to `main` runs [.github/workflows/pages.yml](../.github/workflows/pages.yml):
it installs dependencies, typechecks, simulates the showcase world (seed 7,
300 years, 60 settlements), builds the Atlas and publishes it to
https://laurentlb.github.io/strata/. Nothing generated is committed to git.
One-time setup: repository Settings → Pages → Source: **GitHub Actions**.

## Manual deployment to another host

The Atlas is a fully static site (HTML + JS + JSON). No PHP or database is
needed; any static host works (OVH shared hosting included).

## 1. Build

```
npm run atlas -- --seed 7 --years 300 --settlements 60 --households 180
```

Output: `dist/atlas/` (index.html, app.js, style.css, .htaccess, data/…).
The showcase world (seed 7, 300 years, 60 settlements) is ~410 files, 44 MB
in total; a visitor first downloads ~1.6 MB (world + name index, ~400 KB
gzipped), then small chunks per page.

Each build stamps a version into the URLs, so visitors never see a stale
mix of old and new files after a redeploy.

## 2. Upload

Either:

- **FileZilla:** connect to your site, then drag the *contents* of
  `dist/atlas/` into the target folder (e.g. `www/strata/`). Make sure the
  hidden `.htaccess` file is included (FileZilla: Server → Force showing
  hidden files).
- **Script** (FTPS via the curl built into Windows; asks for the password,
  stores nothing):

  ```powershell
  .\scripts\deploy.ps1 -FtpHost ftp.clusterXXX.hosting.ovh.net -User myuser -RemoteDir www/strata
  ```

  Defaults can go in `scripts/deploy.config.ps1` (gitignored, no password).

## 3. Check

Open `https://<your-domain>/strata/`. The `.htaccess` enables gzip for JSON
and caching (OVH Apache supports `mod_deflate` and `mod_expires`).
