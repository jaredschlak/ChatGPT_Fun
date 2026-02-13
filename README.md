# Hawaii Sunset: Alien Siege (FPS)

A browser-based first-person shooter set on a sunset beach in Hawaii, featuring:

- Alien enemies that rush the player
- Score tracking on alien kills
- Weapon switching (plasma rifle, hands, slingshot)
- Sandy beach terrain, rocks, palm silhouettes, and ocean backdrop
- Pointer-lock FPS controls with jump and sprint

## Run locally

Since the game is plain static web files, you can run it with any static server:

```bash
python3 -m http.server 4173
```

Then open: `http://localhost:4173`

## Controls

- Move: `W A S D`
- Look: Mouse
- Shoot/Attack: Left click
- Jump: `Space`
- Sprint: `Shift`
- Weapon switch: `1` rifle, `2` hands, `3` slingshot

## Deploy to GitHub Pages

This repo includes a GitHub Actions workflow (`.github/workflows/deploy.yml`) that deploys the static site to GitHub Pages whenever you push to `main`.

Steps:
1. Push this repository to GitHub.
2. In **Settings → Pages**, set source to **GitHub Actions**.
3. Push to `main` and wait for workflow completion.
