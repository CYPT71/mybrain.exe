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
`main`. It builds the Docker image from this repository, runs it to generate
`_site`, then sends that directory to GitHub Pages.

Before building, the workflow retrieves the `src` directory from
[`Association-Mallouestan/alpha.mallouestan.io`](https://github.com/Association-Mallouestan/alpha.mallouestan.io)
and places it at the root of the build workspace. This is the source directory
included in the Docker image used for the deployment.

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
  -v "$PWD/_site:/app/_site" \
  benchpress
```
