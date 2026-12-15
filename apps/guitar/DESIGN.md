# Guitar app design system: Celluloid

Every screen in the guitar app, mocked or built, follows Celluloid. It is the
source of truth for color, type, spacing, components and motion. The full
reference lives on the design canvas "Guitar app: design system directions",
page "5. Celluloid" (https://claude.ai/artifact/L8rB6CeoiNQvQK7joG8WwY): the
tokens, components and motion boards, plus six example screens (Today, Lesson
step, Play-along, Path, Tuner, Level up). When this file and the canvas
disagree, the canvas wins; update this file.

Celluloid is guitar picks you collect: a quiet case-lining ground, with color
living only in the celluloid. Every mastered skill earns a pick.

## Principles

- **Earn it, keep it.** Progress is a thing you hold: a pick per skill, a tin per style. Nothing resets; a missed day leaves a gap, not a penalty.
- **Color is celluloid.** The ground stays quiet. Color shows up only where a pick, meter or mark is.
- **Shape before color.** Upright is a hit, tilted is early or late, an outline is a miss. It reads from the music stand and without color vision.
- **Springy, never noisy.** Picks flick, drop and settle with a little bounce. Reduced motion keeps the meaning and drops the movement.

## Color

The case (neutrals):

| Token | Hex | Use |
| --- | --- | --- |
| Lining | `#EEEAF3` | Screen ground |
| Card | `#FFFFFF` | Raised surfaces, lists, lanes |
| Ink | `#1E1B2E` | Text, primary button, pick outlines |
| Text | `#3C3852` | Secondary text |
| Muted | `#615D77` | Labels, hints, miss marks |
| Rule | `#DAD5E3` | Dividers, tracks, segmented ground, secondary borders (non-text) |

The celluloid (fills for picks, meters and marks; **never text**). Ink sits on the light ones, white on Tortoise and Cherry:

| Token | Hex | Use |
| --- | --- | --- |
| Tortoise | `#8B4A1C` | Earned picks |
| Amber | `#E0942F` | XP fill, current item, early or late, "look at this" |
| Cherry | `#D7263D` | Streak pick, rewards |
| Mint | `#33BFA0` | Hit, in tune, clean, switch on |
| Pearloid | `#F6F1EA` | Style check, open picks |

No other colors: no tints, gradients or extra greys. Colored text is not allowed; color something with a pick, a fill or a border next to the text instead.

Judgment marks (picks): **Hit** mint, upright, check. **Early** amber, tilted -20°. **Late** amber, tilted +20°. **Missed** lining fill, dashed muted outline, cross.

## Type

Two families only: **Gabarito** 600 to 900 for display and numbers, **Lexend** 400 to 600 for UI and reading. No monospace or third family.

| Size | Family, weight | Use |
| --- | --- | --- |
| 104 | Gabarito 900 | Hero key or note |
| 68 | Gabarito 900 | Chord numbers on the stand, level |
| 44 | Gabarito 800 | Big counts |
| 30 | Gabarito 800 | Screen titles (h1) |
| 22 | Gabarito 800 | Primary button labels, card titles, header titles |
| 18 | Lexend 500 | Lead instructions, field values |
| 15 | Lexend 400 (600 for row titles) | Body |
| 13 | Lexend 400 (600 for labels) | Labels, hints, meta |

Two reading distances: at arm's length body 15, labels 13, titles 30. On the stand (about 70 cm) chord numbers 68, feedback 30 with a 40 px pick. Numbers use tabular figures.

## Spacing, radii, depth

- Spacing steps: 8 (icon to label), 12 (inside rows, between tiles), 16 (card padding), 24 (between groups), 32 (section breaks), 40 (screen-level air).
- Screen padding: 12 top, 20 sides, 20 bottom. Header row min 48 tall.
- Radii: **20** tiles, cards and sheets; **16** buttons and tappable tiles; **999** pills, chips and segmented controls.
- Cards are flat: no shadows. Only picks get depth (a 2 px offset edge, `#00000022`). The pick is the only non-rectangular container.
- A sheet sits on Ink at 40% over the screen, Card color, radius 20 on its top corners, no shadow.

## Components

- **Primary button**: 64 tall, Ink, radius 16, white Gabarito 22/800. Lives in the bottom thumb zone (`margin-top: auto`). One per screen.
- **Secondary button**: 64 tall, Card with a 2 px Rule border, radius 16, Lexend 15/600.
- **Small pill button**: 44 tall, radius 999, 2 px Rule border on Card (or Lining fill on Card), Lexend 13 to 15/600.
- **Icon button**: 48 round, Lining fill (Card fill on the Lining ground).
- **Header**: back as a 48 round tap target with -12 left margin; then either a 13 Muted step label and a 30 h1 below, or a centered Gabarito 22 title.
- **Segmented control**: 48 tall, Rule ground, radius 999, white sliding pill, Lexend 15/600.
- **Switch**: 60 by 36, Mint when on, Rule when off, white 28 knob.
- **Chips**: 44 tall, radius 999, 2 px Rule border, Lexend 15/600. Selected: Ink fill, white text.
- **List**: one Card (radius 20) with rows split by 1 px Rule; row title Lexend 15/600, sub 13 Muted, meta on the right 13 Muted; a small pick on the left for state.
- **Definition card**: label Lexend 13/600 Muted, value Lexend 18/500 Ink or 15 Text.
- **Stat tile**: Card, radius 20; label 13 Muted, value Gabarito 30/800.
- **Coach note / callout**: Card, radius 20, 6 px Amber left border, Lexend 15 Text with a 600 Ink lead word.
- **Toast**: Ink, radius 16, white Lexend 15, a pick icon; drops in, stays 3 s.
- **Tab bar**: 76 tall, Card with a Rule top border, pick icons; the current tab's pick is Amber filled and its label Ink 600.
- **Offline / status line**: 13 Muted with a small stroke icon.
- **Focus**: 3 px Ink outline, 3 px offset.
- **Stroke icons**: 24 grid, 2.2 to 2.4 stroke, round caps.

## Motion: Flick

| Token | Duration | Easing | Use | Reduced motion |
| --- | --- | --- | --- | --- |
| flick | 260 ms | `cubic-bezier(.2,1.6,.4,1)` | A hit snaps in; a mark appears | Appears in place |
| toss | 420 ms | `cubic-bezier(.3,0,.6,1)`, arc | A hit pick spins off to the counter | Counter updates |
| tilt | 160 ms | `cubic-bezier(.2,1.6,.4,1)` | Early or late: tilt 20° | Already tilted |
| drop | 500 ms | spring, one overshoot | In tune, pick earned, toast | 120 ms fade |
| fill | 600 ms | `cubic-bezier(.2,.8,.2,1)` | XP into the pick, steps fill | Straight to the value |
| beat | 1 beat | decay `cubic-bezier(.2,.8,.2,1)` | Pick-zone ring, count-in | Ring still, counter steps |

Press: 1 px down and 98% scale, springing back over 260 ms. Motion only ever means something (a hit, a miss, something earned, something to look at). No staggered entrances or decorative movement.
