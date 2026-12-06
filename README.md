# Portfolio

Static portfolio website hosted on GitHub Pages. Videos and short hover previews are hosted separately on Cloudflare R2.

## Publishing

The main branch root is published automatically by GitHub Pages. Upload the prepared static assets to `assets/`, then update the root HTML, CSS, JavaScript and notices in one commit. No build command is required. Original media, local tools and inspection reports are excluded.

The media origin is currently the R2 development endpoint. A custom media domain can replace this origin in `content.js` without uploading videos again. Production R2 traffic should use a custom domain.

To remove a work, remove its entry from `content.js` and delete its full video and preview from R2. Keep any required original files separately.
