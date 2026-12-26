# One Click

Press Buy on a lamp. Then scroll, and follow that click a million times slower, through the mouse, the browser, the ocean, the database and back to your screen. A receipt adds up where the time went.

The lamp switches on when your order is confirmed. Whether it stays on depends on what you did along the way.

[![Try it live](https://img.shields.io/badge/Try_it_live-ff5a1f?style=for-the-badge)](https://one-click-neon.vercel.app)

https://github.com/user-attachments/assets/02e0bc4e-6f36-4ba0-bca8-49132138e2e7

The demo is 68 seconds, with sound. If it does not play here, [open the file](docs/media/one-click.mp4).

| | |
| --- | --- |
| ![A metal contact bouncing inside a mouse switch, with its voltage drawn below](docs/media/switch.jpg)<br>**Mouse switch.** Metal bounces before it settles. | ![A globe with the order part of the way from Bangalore to Singapore](docs/media/ocean.jpg)<br>**Fiber.** The order crosses the Bay of Bengal. |
| ![A tree of database pages with a path down to product 500](docs/media/index.jpg)<br>**Index.** Three pages down to your lamp. | ![The order as bytes in memory and on a drive, above a button that says Pull the plug](docs/media/power-cut.jpg)<br>**Commit.** Pull the plug and see what survives. |
| ![Rows of purple columns with four orange rings, the flash cells holding the order](docs/media/flash.jpg)<br>**Flash.** The order becomes trapped electrons. | ![Red, green and blue stripes, changing from the top down](docs/media/pixels.jpg)<br>**Screen.** The picture changes a row at a time. |

## Run it

```bash
npm install
```

```bash
npm run dev
```

It is a static site. `npm run build` writes it to `dist/`, and any static host will serve it. If you host your own copy, change the `og:image` address in `index.html`. The live one is on Vercel, and `vercel deploy --prod` updates it. There is no backend, no tracking and no network request after the page loads.

## What is real

Every layer runs working code, in `src/engine`.

| Layer | What runs |
| --- | --- |
| Mouse switch | A contact bounce simulator and a debounce filter. Set the filter too low and one press becomes several. |
| Main thread | An event loop with priorities. One button blocks the page for real, so you can feel it. |
| Hit testing | A genuine click event sent through genuine DOM elements, recorded in order. |
| DNS | An encoder for the actual wire format, checked against the query published in RFC 8484. |
| TLS | X25519, HKDF and AES-GCM from your browser's Web Crypto. Change one bit and the order really fails to open. |
| HTTP/2 | Frames and HPACK compression, checked against the worked examples in RFC 7541. |
| Fiber | A distance model fitted to published round trips. The tests hold it to within 30% of the real figure on seven routes. |
| Load balancer | A queue simulation comparing random, round robin and two choices. |
| Checkout | Idempotency keys and a row lock, with both failures you get without them. |
| Index | A B-tree that searches, inserts and splits. |
| Commit | A write-ahead log with CRC-32C checksums. Pull the plug at any moment and it recovers what had reached the drive. |
| Flash | Cells programmed in pulses to eight charge levels, read back and decoded to your order. |
| Screen | A shader that draws the lamp as red, green and blue stripes, refreshed a row at a time. |

What is not real: nothing leaves your machine, and the timings are a model. We time your finger. The rest comes from published measurements where I could find them. Where I could not, the page says "our assumption". The full list is at the bottom of the page and in [`figures.ts`](src/engine/figures.ts).

## How it fits together

Scroll position is the only clock. [`scroll.ts`](src/state/scroll.ts) turns it into simulated milliseconds, and each drawing is a function of that number, so everything plays backward too.

Your choices live in one store. [`timeline.ts`](src/engine/timeline.ts) is a pure function from those choices to a list of durations and an ending. The clock, the receipt and the last scene all read from it, which is how a worn mouse switch in the first layer can sell you two lamps in the last one.

Orange means your click. Nothing else on the page may use it.

## Tests

```bash
npm test
```

```bash
npm run e2e
```

The unit tests cover the engine. The browser tests play the whole journey in Chrome, WebKit, Firefox and an iPhone-sized screen, and check every layer for accessibility problems. They need `npx playwright install webkit firefox` once.

`npm run film` renders the demo video, picture and sound, from a running dev server. The shot list is in [`film.mjs`](scripts/film.mjs). Set `FPS=60` for the final version and `LINK=your-address` to show the address on the last shot.
