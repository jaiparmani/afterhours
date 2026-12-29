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

## Music DNA

Use **Music DNA** to see play time, listening hours, top songs and artists, repeats, finish rates and a poster for the selected period. Time windows compare with the preceding window. A short or partial history can skew comparisons. The music estimates come from signal processing and can be wrong, especially tempo multiples and key. They do not measure your emotions.

- **Replay** lists days and plays recorded in this site's history. Photos and notes attached to the selected song stay in local browser storage. They are not encrypted by these controls.
- **Map** plots up to 1,200 tracks. Drag to rotate or tap a dot. **Worlds** offers ten interactive scenes with a motion toggle. **DJ** orders up to 40 analyzed tracks by tempo, energy and key. Tap a cadence for workouts.
- **Studio** applies local audio effects to demo or imported audio up to 40 MB and six minutes. This is a temporary stereo remix, not isolated stems. Pitch practice scores closeness to a chosen pitch class. Microphone processing stays local. Word timing interpolates synced lines.
- **Sessions** has focus and reading timers, large playback targets and optional voice recognition. The browser's voice service may process speech remotely.
- **Connect** pairs one trusted guest directly on a local network. Share the offer, return the answer and apply it on the host. Codes contain network information. The guest can control playback and queue tracks. Matching titles and artists allow approximate sync, subject to network and browser restrictions. Blend sends selected favorite metadata only when you press Share favorites. No private audio, history or credentials are transmitted by pairing. Disconnect when done.

Listening history begins with this release and retains up to 3,000 starts with playback time. Listening durations and estimates are local to this origin. Clear history in Music DNA. The service worker caches the application shell and original demos. Imported music remains in IndexedDB. Private server URLs are excluded from the offline cache. Bump the cache version in offline.js on each release.

### Pulse

Open Music DNA → Pulse for six weeks of listening. Compare artist time in the final seven local days against the seven before them. Tap any date to replay it, or try Lost rotation for tracks absent from the final week. Only recorded plays contribute. Playback and playlist saving use the first 50 available tracks, with the existing manual queue taking priority.

### Eras

Music DNA → Eras groups recorded plays by local month and compares artist listening seconds with the previous calendar month. View the top 25, replay sessions, find matching unheard album tracks or write a browser-local, unencrypted monthly note. Only currently available songs can play.

### Station learning and Energy arc

Teach each Daily Radio station separately with More, Less and Never. Undo your last change or reset saved preferences on this device. Compare historical skips and completions for the suggested songs and your favorites. Music DNA → Arc builds a set of up to eight analyzed tracks. Pin tracks, edit energy or tempo targets and rebuild before playing or saving.

### Taste Journal

Music DNA → Journal rebuilds monthly and annual portraits from available plays. Tap a finding for evidence. Save a dated entry to preserve notes and the current report independently of play history. Entries are unencrypted in this browser. Plain text downloads contain track names. Encrypted backups contain only saved entries, require the same app and a separate passphrase, and skip existing entry IDs on restore.

### Connect → Duet

Pair two trusted devices on the same network with private offer and answer codes. The host shares playback metadata and approves queue additions. Guest playback controls start off. Vote together on up to 20 suggestions. To compare tastes, each device can send up to 30 favorite titles and artists. Overlap is the fraction of distinct pairs shared by both devices. Save matching songs as a playlist before disconnecting. The board and comparison disappear when the connection ends. No audio or journal entries are transferred.

### Devices & playback

Drag the mini-player timeline to preview a timestamp and release to seek. J and L jump backward and forward outside text fields and dialogs. In Settings choose 5, 10, 15 or 30 seconds. Request lock-screen jump buttons if you prefer them to track controls. The operating system decides which commands appear and which headset gestures are sent. Select AirPods via the system output menu. AirPlay and desktop output pickers appear on supported browsers. Some private streams may need to finish loading before a seek completes.

### Time Machine

In Music DNA → Journal, compare any two recorded days, months or years. Filter by time of day. Artist overlap adds the smaller listening share for each artist across the two periods, excluding unknown artist names. Open a mix to see tracks unique to either period or shared across both. Replay a day in order with repeats, skipping unavailable tracks and early skips. Play first puts the set ahead of your queue. Manual journal entries and text downloads include the selected comparison. Automatic monthly snapshots keep their original format.

### Headphone Deck

Settings → Devices & playback → Headphone Deck. Choose System, AirPods Pro 2 or Bose QC Ultra. Each stores its jump length, lock-screen preference and optional remote track remapping in this browser. The preset is manual and does not detect, connect or change headset firmware. Previous and Next normally retain the app’s track controls. Turn on remote jumps to repurpose those commands from every system source, including keyboards. The status line shows commands received by the app. Talk break pauses until you manually resume with five seconds of context. The optional screen wake request ends when the deck closes.

### Daily Radio on Home

Swipe across the five illustrated stations or use the arrows. Press the round play button to start directly. Tap the artwork to inspect recommendations, change discovery or teach the station. Tune opens the last selected station during this visit. The shelf uses the same ranking, exclusions and queue behavior as Daily Radio.

Use the sliders icon below the stations to pick up to four shortcuts. To reorder one, deselect it and select it again. Save keeps the order in this browser. Reset restores Headphones, Time Machine and Energy Arc after you save.

On mobile, the three-dot menu opens Quick actions. Tap DNA for the listening profile, Journal and Radio. More opens the other listening tools. Drag down from the handle above the tabs or use Close to dismiss Music DNA.

### Quick Play, volume matching and visuals

Open Quick Play from Daily Radio, Quick Actions or Alt+P. Search, reorder the queue, undo removals or save a moment for later. Saved moments store the song ID, timestamp and optional label unencrypted in this browser on this site.

Settings → Auto level reduces loud recordings toward −18 dBFS RMS when analysis and browser volume controls are available. It never boosts quiet recordings. This is an average signal estimate, so some differences in perceived volume remain. iOS can reserve control for the device.

In Worlds, select Auto · Follow song. Measured energy, brightness, tempo and key shape the scene and motion. A tempo pulse estimates beat spacing when live input is unavailable. Swipe or choose a scene to take control.

### Podcasts and smaller screens

Open Podcasts from the sidebar or Quick Actions. Search Apple’s India directory and follow a show. Opening Podcasts checks shows that have not refreshed for three hours. Refresh checks immediately. Continue listening, speed and skip controls use separate playback, with local follows and positions stored unencrypted on this site. Playback requires a reachable HTTPS publisher stream. Episodes stay out of Music DNA.

Quick Play adapts to the on-screen keyboard and cancels outdated searches. The library renders long lists in batches. Landscape phones get a compact spotlight and larger player targets.
