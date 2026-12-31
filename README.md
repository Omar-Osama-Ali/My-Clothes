# MY CLOSET

A personal, mobile-first wardrobe and outfit picker. React + Vite, no backend.

## Privacy
This repository is public, so it contains **code and brand assets only**. Clothing photos and the
wardrobe list are never committed (see `.gitignore`). They are loaded from a private file on your
phone and stored in that browser (IndexedDB).

## Publish
1. GitHub → Settings → Pages → Source: **GitHub Actions**.
2. Actions → "Deploy to GitHub Pages" → Run workflow.
3. Open `https://omar-osama-ali.github.io/My-Clothes/` on your phone.

## First run
Tap **Choose wardrobe file** and pick `my-closet-wardrobe.json`. Then Chrome menu → *Add to Home screen*.

## Laundry
Tap the washing-machine icon to hide an item from all suggestions; return it from Closet → Laundry.

## Adding clothes later
Closet → **+ Add item** (take a photo, pick category, colour, seasons).
Use **Save a backup file** afterwards: clearing Chrome's site data erases the wardrobe.

## Develop
`npm install`, `npm run dev`, `npm test`, `npm run build`.

Categories, occasions and colours: `src/config.js`. Outfit rules: `src/engine.js`.

## Preloaded wardrobe

`public/wardrobe/wardrobe.lock` is the wardrobe, encrypted with a password that is not in this repo. The app asks for it once per device. To publish new photos, run `scripts/lock-wardrobe.mjs` with a higher version number. Never commit the unencrypted file.

`additions.lock` holds items added later, encrypted with the same password. It only adds items with new IDs and never changes existing ones. It is opened when `version.json` has an `additions` number:

    CLOSET_PASSWORD=... node scripts/lock-wardrobe.mjs new-items.json 1 additions

To change the password, open `scripts/change-password.html` on your computer. It runs offline and writes new copies of both locked files.

## Photos and review

Each item can hold two pictures: a transparent PNG (used in outfits) and a white-background photo (shown in the item view). The app stores compressed WebP copies and keeps transparency; keep your original PNG files yourself.

Items flagged for review are listed under Closet → Review and are not recommended until you keep them.
