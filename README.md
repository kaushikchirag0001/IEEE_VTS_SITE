# IEEE VTS · KL University — chapter website

Astro + GSAP + Lenis + Three.js. Static output, deploys to Vercel with zero config.

## Run it

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # outputs to dist/
npm run preview    # serve the build locally
```

The 3D intro plays on every visit (visitors can skip it). Add `?intro=0` to skip it while developing, or `?timescale=0.2` to watch every animation in slow motion.

## Editing content (no design code needed)

All content lives in `src/data/`. Edit, commit, push — Vercel rebuilds automatically.
These files are also what the future admin panel will edit.

| File | What it controls |
| --- | --- |
| `site.json` | Join form URL (`joinFormUrl`), email, social links, location |
| `team.json` | Team cards: name, role, photo, LinkedIn, bio, `details` (label/value rows such as Branch, Year) and `interests` (tags). Order in the file = order on the page |
| `events.json` | `upcoming` and `past` events. Copy the `_example` object to add one |
| `content.json` | Focus areas, "Why join IEEE" benefits, FAQ, gallery photos |

### Team photos

1. Save a portrait (ideally 720×900, 4:5, face in the upper third) to `public/images/team/`, e.g. `vamsi-surya-nulu.webp`.
2. In `team.json`, set `"photo": "/images/team/vamsi-surya-nulu.webp"`.
3. If `photo` is `null`, the card shows the reserved "Portrait · coming soon" slot with the person's initials.

Currently waiting on photos for: Pusarla Sai Venkat Ramana, Gnana Deepika Kuthani, Vamsi Surya Nulu.

### Join button

Paste the Google Form link into `joinFormUrl` in `site.json`. Every "Join" button on the page then opens the form,
and the footer circle switches from "Registrations open soon" to "Join the chapter".

### Events

```json
{
  "title": "Intro to V2X communication",
  "date": "2027-01-24T15:00:00+05:30",
  "venue": "Seminar Hall, KL University",
  "type": "Workshop",
  "description": "Short description.",
  "registerUrl": "https://forms.gle/..."
}
```

Put it in `upcoming`. Move it to `past` after it happens. With no upcoming events the section shows the
"Next transmission: soon" state.

## Structure

```
src/
  components/   one file per section (Hero, Team, Events, …)
  data/         editable content (see above)
  layouts/      <head>, fonts, global script
  scripts/
    main.ts     all motion: intro, smooth scroll, pinned sections, card deck + pop-up, cursor
    intro3d.ts  the 3D IEEE VTS letters for the intro
    hero3d.ts   the Three.js street / V2X scene
    scope.ts    the oscilloscope in the empty events state
  styles/global.css   design tokens + all styles
public/images/  logo, team portraits, gallery photos
tools/build-glyphs.mjs  regenerates src/data/glyphs.json (letter outlines for the intro)
```

## Accessibility & performance notes

- `prefers-reduced-motion` turns off the intro, smooth scroll, pinning and 3D animation (a still frame is shown).
- The hero has a Pause motion button; team cards flip with Enter/Space; FAQ is keyboard-operable.
- Three.js is loaded on demand and stops rendering when the hero is off-screen or the tab is hidden.

## Deploy

Push to the GitHub repo connected to Vercel. Use a branch for review — Vercel gives every branch its own preview URL —
and merge to `main` to go live. Optionally set `site` in `astro.config.mjs` to the final domain.
