Three-Choice Chess PWA (ZIP)
---------------------------
Contents:
  - index.html
  - app.js
  - manifest.json
  - sw.js
  - icons/icon-192.png, icon-512.png

Notes:
  - This ZIP intentionally does NOT include the stockfish.wasm binary.
    app.js starts a Worker which importScripts the stockfish.wasm package from jsDelivr:
    https://cdn.jsdelivr.net/npm/stockfish.wasm@0.10.0/stockfish.js
    The worker will then load the WASM automatically. You must be online the first time
    you run the app for the engine to download. The PWA service worker will cache files.

  - chess.js is loaded from CDN (cdnjs) in index.html. If you prefer an offline copy,
    download https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.12.1/chess.min.js and upload
    it to the same folder as index.html on your GitHub Pages site.

How to use:
  1) Upload the ZIP contents to a GitHub repo's root (or any static host).
  2) Enable GitHub Pages for the repo (branch: main, folder: root).
  3) Visit https://<username>.github.io/<repo>/ on your Android phone (Chrome recommended).
  4) Install the app via Chrome menu -> 'Add to Home screen'.

If you want, I can also produce a variant that includes the stockfish.wasm files inside the ZIP (bigger, ~350KB)
— I couldn't include them automatically from this environment, but I can fetch and repackage if you want me to try again.
