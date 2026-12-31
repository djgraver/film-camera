# film-camera

A 35mm film camera for the phone, built as a web page and wrapped in Hermit.

- Live viewfinder at the top of the phone (left or right side when turned sideways), showing the film look as you shoot.
- Taking a photo plays a shutter sound and blacks out the viewfinder. No preview, no gallery.
- **Saving:** tap the cogwheel to choose where photos go: straight into a folder, or as ordinary downloads. Photos are saved as `FILM_<profile>_<date>_<time>.jpg`, with the time and camera in the EXIF data.
- Camera-body controls on tolex that changes colour with the camera (oxblood, black, tan, navy, teal, dusty rose, olive, gunmetal): a knurled film dial, an exposure-compensation rocker (−2 to +2 EV in ⅓ stops) and a chrome shutter release.

## Profiles

Each dial position is a whole "camera": film colour, lens character and the accidents that come with it. The frame sits on a strip of 35mm film, so the cameras show the rebate, sprocket holes and edge printing in different ways.

| Dial | Camera | What you get |
|---|---|---|
| CN · Classic Neg | point & shoot, 400 colour neg | teal shadows, crimson reds, bold colour grain, sprocket holes along the top, orange date stamp, warm leaks |
| CC · Classic Chrome | rangefinder, reversal slide | muted, hard contrast, heavy vignette, full black film border with holes both sides, scratches |
| NN · Nostalgic Neg | 70s instamatic, expired 200 | amber, faded, soft corners, big halation and bloom, chemical stains, frequent warm leaks, crooked frame |
| PV · Provia | pro SLR, 100 slide | the cleanest: punchy and sharp, fine grain, slide-film border |
| VV · Velvia | plastic toy camera, cross-processed | green-yellow cast, huge saturation, strong chromatic aberration, blurry corners, deep vignette, red leaks |
| AS · Astia | compact, expired portrait film + soft filter | pastel pinks, milky blacks, heavy diffusion glow, stains, date stamp |
| ET · Eterna | cine camera, tungsten 800T | cool tungsten cast, glowing red halation round highlights, motion-picture perforations |
| AC · Acros | beat-up SLR, pushed B&W 1600 | huge grain, crushed blacks, dust and scratches, light fog |

### The film moves

Each camera has its own roll of 36, and every shot winds it on one frame. The sprocket holes, edge printing and frame numbers move along with it, and the camera remembers where it is. No camera winds on perfectly, so the holes never land in quite the same place.

There are ten kinds of wear (scuffs, a filed gate, tramlines, torn holes, dirt, lifting emulsion, drying marks, hairs, creases, a dragged frame). Each camera runs through all ten in its own order, so any ten shots in a row have ten different edges and sets of marks, and the exact marks are new every time. Light leaks stay put: they belong to the camera, not the film.

The viewfinder shows the film edge, leaks and stains of the frame you're about to shoot. Scratches, dust, hairs and creases only appear in the saved photo.

![Ten shots in a row on each camera](samples/ten-shots.jpg)

### ART / REAL switch

The slide switch under the shutter changes how the photo is printed:

- **ART** puts the frame on a strip of 35mm film: rebate, sprocket holes, edge printing and a slightly crooked frame.
- **REAL** gives a plain full-frame print with no film edge, and pulls every effect back a little (colour, grain, lens faults, leaks, dust and scratches). The marks still change with every shot.

![All profiles on the test chart, ART mode](samples/contact-sheet.jpg)

![All profiles on the test chart, REAL mode](samples/contact-sheet-real.jpg)

## Phone camera

Where the phone allows it, the camera is set up more like a film camera: white balance fixed to daylight (film is daylight balanced; Eterna uses a cooler, tungsten-leaning setting), continuous focus, no digital zoom, no torch, no flash, and exposure compensation done in the camera hardware. Anything the phone doesn't support is done in software instead.

## How photos are saved

Every photo goes onto the roll (the app's own storage) as soon as it's taken, is developed in the background, and leaves the roll only when it has been saved. If the app is closed early, it finishes the next time it opens.

Chrome on Android may lock the chosen folder when the app closes. The app asks to open it again once, at the first shot after that. If the phone still forgets, the app stops asking: photos wait on the roll, the red lamp by the cogwheel lights, and one tap in the options saves them all. Downloads never locks, but Chrome's own "Ask where to save files" setting has to be off, or Chrome asks about each photo.

## How it's put together

- `film.js` is the film engine: stocks, wear, shaders and geometry, shared by the viewfinder and the darkroom.
- `develop.js` is the darkroom, a worker that develops full-size photos away from the page.
- `index.html` is the camera body, controls, saving and options.

The viewfinder bakes the colour into a lookup table and the film edge into a texture, so each live frame is cheap, and it drops its resolution if the phone can't keep up. The live stream is small (1280 × 960) because photos are taken separately at up to 4096 px. Phones that can't do that get a big stream instead.

## Installing

It's a PWA. Host the folder (`index.html`, `film.js`, `develop.js`, `tolex.webp`, `sw.js`, `manifest.webmanifest`, `icons/`), at the site root or in a subfolder, anywhere with HTTPS, open it in Chrome on the phone and choose **Install app** (or **Add to Home screen**). It then opens as its own standalone app.

It's offline-first. On first visit the service worker downloads the whole app into a versioned cache (`film35-vN`); after that the app opens from the cache instantly, with or without a network, from any URL inside the app's folder. It never waits on the network: the app makes no network requests of its own, and the service worker gives up on any network fallback after 3 seconds. Settings (camera, exposure, ART/REAL) are kept in localStorage.

The app checks for a new version on launch and when it comes back to the foreground. When one has downloaded, a **NEW VERSION · TAP TO UPDATE** plate appears; tapping it switches over and reloads. Closing the app fully also switches over. If any file of a new version fails to download, that version is discarded and the current one keeps running.

**Releasing:** bump `VERSION` in `sw.js` and the version engraved on the options plate in `index.html` with every release, and keep its `PRECACHE` list in step with the files the app uses.

It also still works as a Hermit Lite App. Hermit can pick up the icon from the manifest or apple-touch-icon; if it doesn't, set it in Quick Settings → More Settings → Theme.
