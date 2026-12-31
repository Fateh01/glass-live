# Glass Type

Type a word and it turns into clear glass, in your browser. It bends whatever
picture you put behind it. You can turn it, change the glass, save it as a
cover photo for your profile, or copy the code for your own site.

![The word Glass as clear glass, bending a dark picture with rainbow streaks](preview.png)

**[Open the live demo](https://rainbow-duckanoo-ef8fb7.netlify.app)**. Drag to
turn it, pinch or scroll to zoom.

It uses no libraries. The whole thing is one HTML file, plus the fonts and the
photos. It's free and open source.

## What you can do with it

**Make a cover photo.** Press **Cover photo** and pick LinkedIn, X, Facebook,
YouTube, Discord or Bluesky, or type your own size. Your words go to the part
your profile picture doesn't cover. You can still move the words and the photo
yourself. Download gives you a PNG at the size the app wants, or a JPG if the
PNG is too big for them.

I measured where the profile picture sits, or took it from the app's own
information. Facebook is the exception, that one is my estimate. Apps also move
things around, so check it on your profile.

**Use your own picture.** Press **+**, or drop a photo or a video on the page.
It stays on your device, nothing gets uploaded.

**Take the code.** Press **Copy code**, paste it into an empty `.html` file and
open it. The font and the picture are inside, so it's one file that works on
its own.

## How the glass works

There are no triangles. The word is stored as a small map that says how far
every point is from the nearest edge. For every dot on your screen, the
graphics chip follows one line of light into the glass, bends it, lets it
bounce around inside if it can't get out, and looks up which part of the
picture it lands on.

While it moves, each dot gets a few lines of light at most. When it stops, 24
finer pictures get added on top of each other, and then it stops drawing.

It can't bend the web page behind it, only the picture or video you give it. A
browser doesn't let WebGL see the rest of the page.

## Putting it in your own site

You need these from the copied file: the box and the three script blocks.

```html
<div id="glass-type" style="width:100%;height:420px"></div>
```

Size and place the box with normal CSS. It needs a height, or you'll see
nothing. The word fits itself to it. It waits until you scroll to it, turns
once, and then stays still until someone drags it.

Your settings are in the first script:

| Setting | What it does |
|---|---|
| `text` | Your words, up to 60 characters. `\n` starts a new line |
| `font` | Your own `.woff2`, instead of the one inside |
| `picture` | Your own photo, from your own site |
| `back` | `"type"` or `"lines"`, two drawn backgrounds that need no photo |
| `depth`, `round` | How thick it is, and how round the edges are |
| `ior` | How much it bends. 1 is nothing, 1.5 is real glass |
| `fringe` | How far the colours split |
| `frost`, `tint`, `shine` | How frosted, how coloured, how reflective |
| `shadow` | The shadow on the picture. -1 picks what suits it |
| `gap` | How far behind the glass the picture is |
| `yaw`, `pitch`, `zoom`, `persp` | The view |
| `turn` | Keeps turning by itself. That also keeps the phone working |
| `opening` | One full turn the first time you see it |
| `wheel` | Zooms with the mouse wheel. The page won't scroll there then |

You can change it while the page runs:

```js
Glass.set("text", "Hello");
Glass.set("ior", 1.4);
Glass.report();    // what it's doing, and how long things took
Glass.dispose();   // remove everything
```

## How fast it is

I test on a Samsung Galaxy A17, a cheap phone, with
[Frame Bench](https://github.com/Fateh01/frame-bench), which I also made. The
word keeps turning over the full screen for 10 seconds. I ran the page as you
get it, the same page without the buttons, and one with only the picture and
no glass.

The middle of 5 runs, with the worst run in brackets:

| | The page as it is | Without the buttons | Only the picture |
|---|---|---|---|
| Result | passed 5 of 5 | failed 5 of 5 | failed 3 of 5 |
| Dropped frames | 1.5% (2.16) | 1.16% (1.66) | 0.33% (1.97) |
| 95% of frames under | 19.19 ms (19.65) | 20.7 ms (21.88) | 20.07 ms (21.34) |

My limits are 5% dropped frames, and 95% of the frames under 20 ms. So the page
passes, but not by much, and a slower phone will probably drop more.

Yes, it's odd that it does better with the buttons on top. The glass is exactly
the same size in both. I think the phone shows a full screen picture in a
different way when nothing is on top of it, but I haven't proven that. If you
put the glass over a whole phone screen with nothing on it, expect the middle
column.

This is run `2026-12-29-296baudf`. Since then, phones held upright get a tall
version of the photo, and the page gets ready in a different order before the
opening turn. This test doesn't measure that part.

The first visit costs more. On that phone the page freezes for about a quarter
of a second while it loads.

On my M3 Pro, the finished picture is there about 60 ms after it stops moving.
When nothing moves, it doesn't draw at all.

## Browsers

| Browser | |
|---|---|
| Chrome, on Mac and Android | works |
| Safari, on Mac | works |
| Firefox | passes a short automatic test, I haven't used it by hand |
| Safari, on iPhone | works, my iPhone 14 Plus keeps 60 frames a second |
| Safari in Lockdown Mode | doesn't run, that switches WebGL off |
| No WebGL2 (Tor Browser, Mullvad Browser) | plain text |

On your own site you can style that plain text with `.glass-type-plain`.

## Running it yourself

```
git clone https://github.com/Fateh01/glass-live.git
cd glass-live
npx serve
```

It needs a local server, because browsers block the photos and fonts on a page
you opened by double clicking. No Node? `python3 -m http.server` works too.

| File | What it is |
|---|---|
| `index.html` | Glass Type, with all the controls |
| `src/field.c` | Makes the map of the letters. The compiled version is already inside `index.html` |
| `tools/check.mjs` | The check I run after every change. It needs Playwright and Chrome |
| `tools/build-wasm.mjs` | Compiles the C and puts it into the page |
| `tools/site.mjs` | Makes the folder for the live demo |

## When something goes wrong

**Nothing shows up on my site.** The box has no height. Give it one.

**I can't see the word.** Clear glass over plain black looks black. Pick a
picture with something going on behind the letters.

**It's not smooth on my iPhone.** Check if the battery is yellow. In Low Power
Mode Safari only gives a page 30 frames a second, and I can't change that. The
glass stays sharp, but it won't turn as smoothly.

**It's plain text.** The browser has WebGL2 switched off.

**Something else.** Run `Glass.report()` in the console and put what it says in
an issue.

## AI

Built by me, Optimized with the help of claude.

## Licence

The code is MIT, see `LICENSE`. The photos and the fonts aren't mine. The
photos are from Unsplash, under their own licence, see `photos/CREDITS.txt`.
The fonts are free to use too, see `fonts/LICENSES.txt`.
