# @chris/brand: the Hull logo

The logo of this system. It ships with the system. It stays out of `@chris/ui`
and `design-system`, which remain general and unbranded: they take the logo as an input.

| Export | What |
|---|---|
| `HullAnimation` | The Hull logo (a trine), animated (gsap): the rune ring and its rider turn once every 50 s; `state="pyramid-eye-open"` opens the Hull eye in the centre (HullEye, clipped to the triangle's opening); `"default"` shows no eye; `blink` (default true). `currentColor`. |
| `HullEye` | The eye on its own (an SVG `<g>`): fate.energy's blinking wheel eye (ribbon lids, an iris with rays, a pupil that wanders and follows the mouse), `open` to open or close it; hidden while shut. `currentColor`, `sclera` for its white. |
| `HullLogo` | The Hull logo (a trine), still. `currentColor`. |
| `assets/hull/*` | `hull.svg`, `hull-text.svg`, `hull-black.png`, `hull-white.png` |

The wordmark SVG (`hull-text.svg`) reads "Hull".

## Using it
Source package (TypeScript, like `@chris/ui`); peer deps `react`, `gsap`.
- **Apps built by Nix:** the build passes a checkout of this repo in as a source (`BRAND_DIR` for the greeter), as with the
  other companion repos; nothing is installed from npm.
- **Other private apps:** `"@chris/brand": "git+ssh://git@github.com/Kysetopher/brand.git#<commit>"`.
- **Never** import it from `@chris/ui`; an app that wants the brand adds it next to `@chris/ui`.

Note: a private repo protects the source. A logo shown in a hosted web page can still be seen (and saved) by its visitors.

## Licence and brand
The code is MIT (`LICENSE`). The Hull name and the logo's design are not covered by it: see [BRAND.md](BRAND.md).
Forks and changed versions use their own name and logo.
