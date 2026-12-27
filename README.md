# Afterhours

A personal browser-based music player. This public repository contains the frontend and original instrumental demo audio only.

Use **Add music** to import your legally acquired personal audio files and matching LRC lyrics. Imports are stored in your browser, not GitHub. For cloud storage, connect an HTTPS JSON library manifest with authorized media URLs, ideally backed by authenticated, short-lived streaming URLs. Do not store personal audio, lyric files, credentials or private manifest URLs in this public repository.

Published via GitHub Pages. Audio is played without app-side transcoding; compatibility depends on codecs supported by the browser.

## Studio interface

Serve this directory over HTTP(S) with JavaScript module support. Press / to search, Space to toggle playback when focus is on the page, and Escape to dismiss the player. Tap the current track to open the queue and synchronized lyrics. On narrow phones the expanded player also exposes shuffle and repeat. Search spans the whole library. Selecting a track sets the playback order independently of subsequent browsing.

The existing manifest accepts an optional `cover` image URL per track, relative to the manifest or HTTPS. Use stable unique track IDs. Support byte ranges on your media server for reliable seeking. The browser stores manifest entries including URLs locally. Keep credentials out of URLs.

Run `node --test order.test.mjs` to check playback order. DM Sans and Lucide license notices are in assets.
