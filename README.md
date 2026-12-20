# e.db — Ebrahem Al-Diab portfolio

A scroll-driven 3D journey: the desk at night, through the monitor into a small solar
system where every world is a skill, and back out to the desk at dawn.
Built with React, Vite and three.js. English and Arabic. Nothing is downloaded at runtime:
every planet, the room and the textures are generated in code, and the fonts ship with the build.

## Run it

```bash
npm install     # once
npm run dev     # local preview with live reload
npm run build   # production build into dist/
```

Pushing to `main` builds and publishes through the existing GitHub Actions workflow.

## Where things are

| File | What it holds |
| --- | --- |
| `src/content.json` | Every editable word, contact details and the project list. Edited from the dashboard |
| `src/content.js` | Fixed interface labels; joins them with `content.json` |
| `admin.html`, `src/admin/` | The dashboard |
| `src/experience/Experience.js` | Scroll timeline, camera path, the screen portal, HUD updates, quality tiers |
| `src/experience/workshop.js` | The desk scene (night and dawn) |
| `src/experience/space.js` | The star, the worlds, the comet and their shaders |
| `src/App.jsx`, `src/styles.css` | The text panels, route map and layout |
| `src/ui/Snake.jsx` | The playable Snake game |

## Editing content and adding projects: the dashboard

Open https://ebrahemdb.me/admin.html (or `http://localhost:5173/admin.html` while `npm run dev` is running).
Everything editable is there: projects, contact details, and every text in English and Arabic.

Pressing **Save to site** commits `src/content.json` to this repository through the GitHub API.
That push starts the existing GitHub Actions workflow, which rebuilds and republishes the site.

It needs a GitHub token, made once. The dashboard's “How to make the token” has a link that opens GitHub with the form filled in; only the repository has to be picked by hand:

1. GitHub, Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token.
2. Repository access: only this repository.
3. Repository permissions: **Contents: Read and write**. Nothing else.

The token is sent only to api.github.com. It is stored in the browser only if "Remember on this device" is ticked.
Without a token the dashboard still works offline: "Download file" gives a `content.json` to drop into `src/`.

The projects world (and its stop on the route) appears as soon as there is at least one project.

## Changing the trip

The order and length of each stop is the `PLAN` list at the top of `Experience.js`
(`travel` and `hold` are measured in screen heights of scrolling). World positions and sizes
are the `BODIES` list at the top of `space.js`.

## Test switches

Add to the URL: `?tier=low`, `?tier=mid` or `?tier=high` to force a quality level,
`?plain` to see the no-WebGL fallback page.

## Domain

`public/CNAME` holds `ebrahemdb.me`. It is copied into every build, so each deploy keeps the custom domain.
DNS (at the registrar): four A records for the apex to 185.199.108.153–111.153, and `www` as a CNAME to `ebrahem8db.github.io`.
