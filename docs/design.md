# One Click: design contract

You press Buy on a lamp. Time slows down. Scrolling moves time forward through everything that
happens until the lamp lights up on your screen, and a receipt itemises where the time went.

## Rules
1. **Orange (`--click`) means your click, and nothing else.** Never use it for controls, links, warnings or
   decoration. A reader can always find their click by looking for orange.
2. **Every scene runs a real thing.** The B-tree is a B-tree, the log recovers, the encryption encrypts.
   Scenes call `src/engine`; they do not fake results.
3. **Choices carry through.** Controls write to the one store in `src/state/store.ts`. The timeline, the
   receipt and the ending are all derived from it.
4. **Every number has a source or says it is an assumption.** They live in `src/engine/figures.ts`.
5. **Scroll is time.** Native scrolling only. A chapter's progress (0 to 1) maps to its slice of the timeline.
6. **The lamp stays dark until the order is confirmed.**

## Look
- One family, Archivo, using its width axis: the more time is slowed, the wider the title.
- Departure Mono only for the receipt, the clock and literal bytes.
- Each group of chapters is a place with its own ground colour: shop (cool pale grey), mouse (plastic grey),
  browser (white), network (deep sea), data centre (graphite), silicon (aubergine), then the shop again.
- Flat grounds, hard edges, no gradients behind text, no glass, no glow except the lamp's own light.
- Controls are ink on ground, at least 44px tall, and labelled with what they do.

## Writing
Plain, short, exact. Say what happens, then why it matters. No hype, no jokes that need explaining.
Second person: it is the reader's click. British spelling in prose is avoided; use American.

## Chapters
shop, switch, queue, target, name, secret, bytes, glass, crowd, once, page, promise, electrons, light, receipt
