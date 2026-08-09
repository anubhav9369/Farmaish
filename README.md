# फ़रमाइश · Farmaish

A vintage Indian stereo cassette recorder you can actually operate. Pick a tape
off the shelf, push it in, and the room it came from arrives around the deck.

*Farmaish* is what you call the station to request a song, which is what this is.
The name is a placeholder — change `.head__title` in `index.html` and the `<title>`.

---

## Running it

```bash
npm run dev        # or: node dev-server.js
```

Then open **http://localhost:4173**

The site is static except for one thing: `/api/saavn` has to run server-side, so
a plain static file server is not enough. `dev-server.js` serves the files *and*
that endpoint, and it supports range requests so video seeks properly.

**Deploying:** push to Vercel. It serves the static files and picks up `/api`
automatically. No configuration and no dependencies to install.

---

## The two music sources

A tape can carry songs three ways. The deck uses the first one that works.

### 1. JioSaavn — preferred

```js
saavn:{ label:"Salon Mix", queries:["Tum To Thehre Pardesi Altaf Raja"] }
```

A plain search string per song. `/api/saavn` resolves it to a 320kbps stream.

This is the better source, and not only because there are no adverts. The stream
CDN sends `Access-Control-Allow-Origin: *`, and the `<audio>` element is marked
`crossorigin="anonymous"`, so the song runs **through the Web Audio chain**:

- the TONE knob genuinely filters the music
- hiss, motor whir and wow-and-flutter sit on top of the song
- the level lamps show a measured level, not a decorative one

Verified end to end: `NST.audio.level()` reads a real non-zero value during
playback, which is only possible if the audio is actually in the graph.

### 2. YouTube — automatic fallback

```js
youtube:{ label:"Salon Mix", videoIds:["3uTzfhqdcn8","gwqMq_4ZEP0"] }
```

Used when JioSaavn cannot resolve a tape. An iframe is cross-origin and cannot be
analysed, so in this mode the tone knob does not touch the song and the lamps are
ornamental. The bar shows a `YOUTUBE` badge so you always know which is playing.

**Check ids before trusting them.** A video with embedding disabled loads fine in
a browser but silently refuses to play in an iframe:

```bash
curl -s "https://www.youtube.com/watch?v=VIDEOID" | grep -o '"playableInEmbed":[a-z]*'
```

Two of the ids originally picked for this project were dead that way.

### 3. Local files

```js
tracks:[{ title:"Song", src:"media/song.mp3" }]
```

Also routed through the tape colouring. Only use music you have rights to.

---

## How /api/saavn works

JioSaavn has no public API and no API key. The community wrappers people point at
are dead: `saavn.dev` does not resolve, and `jiosaavn-api-privatecvc2.vercel.app`
returns `402 DEPLOYMENT_DISABLED`. So this project depends on neither.

`api/saavn.js` calls JioSaavn's own endpoint server-side (it sends no CORS
headers, which is the only reason a proxy is needed), then decrypts the
`encrypted_media_url` field and returns clean JSON.

```
GET /api/saavn?q=pal+pal+dil+ke+paas&n=1
GET /api/saavn?id=<songId>
```

`api/_des.js` is a from-scratch DES-ECB implementation, and it is there for a
specific reason: the URLs use single DES under the key `38346591`, and Node's
built-in crypto refuses it with `ERR_OSSL_EVP_UNSUPPORTED` because OpenSSL 3
retired legacy ciphers. That can be worked around with
`--openssl-legacy-provider`, but relying on a host honouring a runtime flag is
fragile. The implementation is verified against `openssl enc -d -des-ecb`.

The payload is PKCS#5 padded, not NUL padded — worth knowing if you touch it.

Worth saying plainly: this reads a private endpoint and pulls audio off their
CDN. It is outside JioSaavn's terms and will break if they change the key.

---

## Adding or changing a tape

One object in `NST.TAPES` in `js/data.js`. The shelf, the cassette art, the room
tint and the sources all read from it.

```js
{
  id:"newtape",
  name:"Tape Name",        // handwritten on the label
  tag:"हिंदी कैप्शन",       // caption under the cassette
  brand:"CHROME 90",
  side:"SIDE A",
  shell:"#c2603a",         // cassette body
  label:"#f0e0c2",         // paper label
  ink:"#4a2318",           // text on the label
  tint:"#c2603a",          // tints the room
  tint2:"#7a3a1e",
  scene:"media/newtape.mp4",
  saavn:{ label:"Tape Name", queries:["song name artist"] },
  youtube:{ label:"Tape Name", videoIds:[] },
  tracks:[]
}
```

Test a query before committing to it:

```bash
curl -s "http://localhost:4173/api/saavn?q=your+song&n=3" | python3 -m json.tool
```

Be specific. `Bheegi Bheegi Raaton Mein Ajnabee` returned the wrong song, because
JioSaavn spells that album *Ajanabee*.

---

## Background videos

Put an mp4 in `media/` and name it on the tape as `scene`. Tapes with no scene
fall back to `NST.DEFAULT_SCENE`.

Prepare them like this — `-an` strips the audio track outright, so the room can
never make a sound regardless of the `muted` attribute:

```bash
ffmpeg -i input.mp4 -an -vf scale=600:-2 \
  -c:v libx264 -preset medium -crf 30 -pix_fmt yuv420p -movflags +faststart \
  media/name.mp4
```

They are blurred heavily, so resolution barely matters. The five shipped clips are
600px wide and about 0.7–1.6MB each, down from 2–3MB.

`room-default.mp4` is generated, not filmed — a stand-in. Replace it freely.

The video is held open deliberately: `play()` on load, again on every `pause`,
`ended`, `loadedmetadata` and `canplay`, again when the tab regains focus, and
once a second from a watchdog. See `js/room.js`.

---

## Controls

| Action | How |
|---|---|
| Load a tape | Click it. It starts on its own. |
| Eject | Click the same tape again |
| Play / pause | Space, the deck's PLAY key, or the round button |
| Move through the song | Drag the bar, or the ±10s buttons, or ← → |
| Previous / next | Shift + ← → , or the arrows in the bar |
| Stop | Escape, or the STOP key |
| Radio | Flip the function switch to RADIO, then drag the tuning scale |
| Volume / tone | Drag the knobs, scroll them, or focus and use arrows |

Every control is a real focusable element, so all of it works from the keyboard.
The wind keys (REW / F.FWD) scrub, the way holding fast-forward on a real deck does.

---

## Editing the 3D recorder

The deck is a real six-face CSS 3D box. Three rules if you touch `css/deck.css`:

1. **Never put `filter`, `opacity` below 1, `overflow` or `clip-path` on
   `.deck__box`.** Each forces `transform-style` to compute to `flat` and
   collapses the whole box into one plane.
2. **`perspective` belongs on `.deck`,** the direct parent. CSS perspective only
   reaches one level down.
3. **The base rotation is negative** (`rotateX(-26deg)`). Positive folds the top
   plate up over the front face.

Also: the top plate's depth is compressed by `sin(tilt)` when projected, and
everything on it shrinks by the same factor. At 16° the piano keys came out 8px
tall and could not be clicked, which is why the tilt is 26° and the keys are 42px
in their own plane.

Scale comes from `fitDeck()` in `js/deck.js`, not media queries. It cannot be done
in CSS: fitting needs a unitless ratio and `calc()` will not divide a length by a
length. A `ResizeObserver` on `.stage` re-fits when fonts land or the window moves.

---

## Optional: live listener count

Fill both Supabase meta tags in `index.html` and the presence pill switches on.
Leave them blank and it stays hidden. The publishable key is meant to be public.

---

## Files

```
index.html          markup, fonts, meta
css/base.css        reset, the room, title, transport bar
css/deck.css        the 3D recorder
css/shelf.css       tape rack and cassette art
js/data.js          tapes, bands, stations — the only file needed for content
js/audio.js         Web Audio texture engine and the synthesised radio
js/room.js          scene switching and the playback watchdog
js/saavn.js         JioSaavn source driver (audio element into Web Audio)
js/youtube.js       YouTube fallback driver
js/deck.js          builds every control, tilt, fit, lamps
js/app.js           wires it together, owns the transport bar
js/presence.js      optional Supabase presence
api/saavn.js        the proxy: search, decrypt, clean JSON
api/_des.js         DES-ECB, from scratch, no dependencies
dev-server.js       local static server + the api route
media/              scene videos
```

`_probe.mjs`, `_verify.mjs` and `_dbg.mjs` are throwaway test harnesses used to
check layout geometry and playback. Safe to delete.

---

## Known limits

- On phones the deck scales down far enough that the piano keys are ~12px. The
  buttons in the transport bar are the practical controls there.
- Record does nothing. The deck plays back only.
- The radio is synthesised, not real stations.
