# Benchpress

Benchpress builds a static site from the `content`, `config`, and `theme` directories.

## Build with Docker

Build the image from the repository root:

```sh
docker build -t benchpress .
```

Run a build using local directories in place of the image defaults. The theme mount
is writable because the styles step generates `theme/assets/css/style.css`; the
other inputs can be read-only. The generated site is written to the local `_site`
directory.

```sh
mkdir -p _site
docker run --rm --user "$(id -u):$(id -g)" \
  -e SITE_URL=https://example.com \
  -v "$PWD/content:/app/content:ro" \
  -v "$PWD/config:/app/config:ro" \
  -v "$PWD/theme:/app/theme" \
  -v "$PWD/_site:/app/_site" \
  benchpress
```

or on fedora

```sh
mkdir -p _site
docker run --rm --user "$(id -u):$(id -g)" \
  -e SITE_URL=https://example.com \
  -v "$PWD/content:/app/content:Z" \
  -v "$PWD/config:/app/config:Z" \
  -v "$PWD/theme:/app/theme":Z \
  -v "$PWD/_site:/app/_site":Z \
  benchpress
```


The bind mounts replace their corresponding directories in the image. `SITE_URL`
is optional and defaults to `http://localhost/`.

## Publish on GitHub Pages

The workflow in `.github/workflows/deploy-pages.yml` publishes each push to
`main`. It downloads the configured Google Drive content into the ephemeral
GitHub Actions runner, mounts it read-only in
`ghcr.io/association-mallouestan/benchpress:latest`, then sends the generated
`_site` directory to GitHub Pages. Content is never committed back to Git.

To publish a specific Drive folder manually, run **Publish Google Drive content
to GitHub Pages** from the Actions tab and provide its folder ID. Both workflows
require the `GOOGLE_SERVICE_ACCOUNT_JSON` secret; the push workflow also reads
the `GOOGLE_DRIVE_CONTENT_FOLDER_ID` repository variable.

In the repository settings, open **Pages** and set **Build and deployment** to
**GitHub Actions**. Push to `main`, then follow the **Deploy to GitHub Pages**
run in the Actions tab. The deployment URL is displayed when the job completes.

For a project site such as `https://<owner>.github.io/<repository>/`, the
workflow passes `SITE_BASE_PATH=/<repository>` to the container. This keeps the
CSS, JavaScript, images, and navigation links under the GitHub Pages project
path. For a local Docker build that mimics this deployment, add the same
variable:

```sh
docker run --rm --user "$(id -u):$(id -g)" \
  -e SITE_BASE_PATH=/mybrain.exe \
  -v "$PWD/content:/app/content:ro" \
  -v "$PWD/_site:/app/_site" \
  ghcr.io/association-mallouestan/benchpress:latest
```
