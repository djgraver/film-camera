# film-camera

A 35mm film camera for the phone, built as a web page and wrapped in Hermit.

- Live viewfinder at the top of the phone (left or right side when turned sideways), showing the film look as you shoot.
- Taking a photo plays a shutter sound and blacks out the viewfinder. No preview, no gallery.
- **Loading film:** on first launch a **LOAD FILM** plate asks you to pick a folder once (for example a new `35` folder inside Pictures). Every photo is then written straight into it as `FILM_<profile>_<date>_<time>.jpg`, with no prompt per photo. Tap the **FILM** cap in the middle of the dial to change the folder. If Android asks again after a restart, the next shutter press re-grants access. Where folder access isn't available, photos are downloaded instead.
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

Light leaks, scratches, dust and the tilt of the frame change on every shot, and only appear in the saved photo.

### ART / REAL switch

The slide switch under the shutter changes how the photo is printed:

- **ART** puts the frame on a strip of 35mm film: rebate, sprocket holes, edge printing and a slightly crooked frame.
- **REAL** gives a plain full-frame print with no film edge, and pulls every effect back a little (colour, grain, lens faults, leaks, dust and scratches).

![All profiles on the test chart, ART mode](samples/contact-sheet.jpg)

![All profiles on the test chart, REAL mode](samples/contact-sheet-real.jpg)

## Phone camera

Where the phone allows it, the camera is set up more like a film camera: white balance fixed to daylight (film is daylight balanced; Eterna uses a cooler, tungsten-leaning setting), continuous focus, no digital zoom, no torch, no flash, and exposure compensation done in the camera hardware. Anything the phone doesn't support is done in software instead.

## Installing

It's a PWA. Host the folder (`index.html`, `sw.js`, `manifest.webmanifest`, `icons/`), at the site root or in a subfolder, anywhere with HTTPS, open it in Chrome on the phone and choose **Install app** (or **Add to Home screen**). It then opens as its own standalone app.

It's offline-first. On first visit the service worker downloads the whole app into a versioned cache (`film35-vN`); after that the app opens from the cache instantly, with or without a network, from any URL inside the app's folder. It never waits on the network: the app makes no network requests of its own, and the service worker gives up on any network fallback after 3 seconds. Settings (camera, exposure, ART/REAL) are kept in localStorage.

The app checks for a new version on launch and when it comes back to the foreground. When one has downloaded, a **NEW VERSION · TAP TO UPDATE** plate appears; tapping it switches over and reloads. Closing the app fully also switches over. If any file of a new version fails to download, that version is discarded and the current one keeps running.

**Releasing:** bump `VERSION` in `sw.js` with every release (the app's version number), and keep its `PRECACHE` list in step with the files the app uses.

It also still works as a Hermit Lite App. Hermit can pick up the icon from the manifest or apple-touch-icon; if it doesn't, set it in Quick Settings → More Settings → Theme.
