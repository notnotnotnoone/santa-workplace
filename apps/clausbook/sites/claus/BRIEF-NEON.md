# Brief for Neon: Claus, the Storefront

Hi Neon. You own **every word and every picture** in this app. The page itself (layout, menus, buy flow, bag)
is finished and should not need touching.

## What it is

A dead-straight copy of a famous big-tech online store's look, sold as **Claus**: Santa's own electronics store.
It sits on Santa's desk as the one plain, traditional web page among the 3D toys. The joke only works if
**the page looks 100% real and the words are 100% serious**. A visitor should scroll for a few seconds before it
clicks that every product is for Santa's job.

Open it: double-click `index.html`, or go straight to `index.html?desk=3d#app=storefront`.

## Your two jobs

1. **Words:** replace the lorem ipsum in `apps/storefront/copy.js`. Every string on every page lives there
   (menus, product names, taglines, prices, buy-page labels, bag, footnotes, footer). Change a string, reload,
   done. The comments in the file say what each part is.
2. **Pictures:** make the product images and drop them in `apps/storefront/img/`, then put the path in the
   matching `img` field in `copy.js` (for example `img: 'img/hero-1.png'`). Every grey box on the page
   prints the size it wants.

## The comedy: funny, but not trying

The voice is a real tech company launching real products, with total confidence. The product just happens to be
for chimneys, reindeer and a list of children. **The format is the joke; the words stay straight-faced.**

Do:
- Write like a real product launch: short, clipped, proud. Two or three words, full stop. Then a number.
- Let the facts be funny. Specs, footnotes and fine print are the best places for jokes ("tested in 39 time zones on one night").
- Keep the North Pole logistics real: one night, the whole planet, chimneys, cold, sleigh, reindeer, the list, elves, cookies, wrapping.
- Leave at most one joke per line, and leave some lines completely straight. The plain ones make the funny ones land.
- Make product names sound like real product names (one or two words plus a number or Pro/Air/Max), not puns.

Don't:
- Put "Claus" in front of every product. The store name is enough.
- Use puns, dad jokes, "ho ho ho", or exclamation marks.
- Use song lyrics or famous Christmas lines (copyright, and it's the obvious joke anyway).
- Use emoji, or the real company's logo, product names or actual sentences. Our snowflake is a stand-in logo; swap it if you design one.
- Wink at the camera ("Santa would love this!"). The page never admits it's a joke.

## Tone examples (just to show the voice, not final, rename and rewrite freely)

| Product type | Its job for Santa | Tagline | One-line description |
| --- | --- | --- | --- |
| Laptop | Plans the route | Two billion stops. One battery. | All-night battery life, rated from the first time zone to the last. |
| Tablet | The naughty-or-nice list | Every name. Sorted. | Updates the moment someone shares their toys. |
| Phone | Calls from the sleigh | Signal at 30,000 feet. | A camera with Chimney Mode, for shots in total darkness. Soot-resistant to IP68. |
| Watch | Health on the big night | Counts chimneys, not steps. | Tracks cookies per hour and reminds you to stand up between continents. |
| Headphones | Quiet in the workshop | Silence, at 4,000 hammers. | Noise cancelling tuned for elves, sleigh bells and one very loud reindeer. |
| Smart speaker | Home | Warm by design. | A speaker that sounds like a crackling fire, because it is one. |
| Accessories | Gloves, cases, harness | Made to fit. Mostly reindeer. | Magnetic mittens that still work the touchscreen. |

Footnote style (deadpan fine print, the best spot for jokes):
> 1. Battery life tested by the North Pole on one night in December, across all 39 time zones, with the sleigh heater set to Medium. Results vary with altitude and the number of cookies.

Prices: pick one currency and stay serious with it (real dollars, or something North Pole like cookies). Prices
are numbers in `copy.js` (`from`, and the numbers in `models` and `sizes`); the bag adds them up.

## Pictures: no "AI look"

The page sells with studio product photos, so the images must look like **real product photography**, not AI art.
The giveaways to avoid: the warm yellow tint, colours turned up too high, hazy glow, dramatic film lighting, plastic shine.

- **One recipe for every image:** product only, no people, plain background, soft even studio light, gentle shadow,
  front or three-quarter view, neutral colour (daylight white balance, no colour grading). Say "no warm tint" in the prompt.
- **Cut the products out** (transparent PNG) wherever you can. The page already gives every tile its own background
  colour, so a cut-out product always blends in perfectly and the background never drifts.
- **Calm it down after generating:** pull saturation and contrast down a little until it looks like a photo, not a render.
- **No text or logos in the images.** Names live in `copy.js`, so you can rename things without new pictures.
- **Match each slot's size** (the grey box prints it) and keep each file small (aim for under 300 KB).
- **One image per finish** on the Buy page: each finish takes a third item with its picture, for example
  `['Silver', 'silver', 'img/laptop-silver.png']`. The picture swaps when a visitor picks a colour.

Picture slots in `copy.js`: `heroes[].img`, `tiles[].img`, `gallery.slides[].img`, `page.highlights[].img`,
`page.bigImg`, `products[...].heroImg`, and the finish pictures.

## Before you hand it back

- Open `index.html?desk=3d#app=storefront`, click through Home, a product, Buy (pick everything), Bag, Check Out.
- No need to run `npm run check`: words and pictures can't break anything. Just look at every page.
- Only `copy.js` and `img/` should have changed.
