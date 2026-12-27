# Afterhours

A personal browser-based music player. This public repository contains the frontend and original instrumental demo audio only.

Use **Add music** to import your legally acquired personal audio files and matching LRC lyrics. Imports are stored in your browser, not GitHub. For cloud storage, connect an HTTPS JSON library manifest with authorized media URLs, ideally backed by authenticated, short-lived streaming URLs. Do not store personal audio, lyric files, credentials or private manifest URLs in this public repository.

Published via GitHub Pages. Audio is played without app-side transcoding; compatibility depends on codecs supported by the browser.

## Studio interface

Serve this directory over HTTP(S) with JavaScript module support. Press / to search, Space to toggle playback when focus is on the page, and Escape to dismiss the player. Tap the current track to open the queue and synchronized lyrics. On narrow phones the expanded player also exposes shuffle and repeat. Search spans the whole library. Selecting a track sets the playback order independently of subsequent browsing.

The existing manifest accepts an optional `cover` image URL per track, relative to the manifest or HTTPS. Use stable unique track IDs. Support byte ranges on your media server for reliable seeking. The browser stores manifest entries including URLs locally. Keep credentials out of URLs.

Run `node --test order.test.mjs` to check playback order. DM Sans and Lucide license notices are in assets.

## Listening room and Mix lab

Press **R** or tap the record in the header to open the listening room. Tap the vinyl to play or pause. The waveform is seekable. It uses a single channel decoded locally for demo tracks and imported files up to 40 MB and 15 minutes. Server tracks, longer files and unsupported decoders use a timeline. Playback stays on the original audio element.

- Tap **Mark** to keep timestamps in this browser. Tap a timestamp to jump back or × to remove it.
- Set A and B at least half a second apart to repeat a passage. Seeking outside it or changing tracks clears the loop. Loop timing is approximate.
- Tap a synchronized lyric to jump to it. Speed and sleep timer settings apply for this session. Track-end sleep and A–B looping are mutually exclusive. Browsers may delay timers in the background.
- Open **Mix lab** in the navigation to preview, reroll, play or save up to 20 tracks. It alternates favorites with tracks outside the last 100 plays where possible. Demo tracks drop out once personal music is available. Manual queue items still take precedence. Shuffle and repeat settings are respected.

Run all unit tests with `node --test *.test.mjs`.
