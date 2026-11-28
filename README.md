# Stack Practice

A mobile-friendly Magic: The Gathering Commander goldfish trainer. Play your physical deck while the app manages life totals, phases, opponent interactions, and practice combat.

## Play

Open the GitHub Pages link listed in this repository’s About section. No account or installation is needed. On iPhone, open the link in Safari and choose Share → Add to Home Screen.

## Features

- Configurable player count and starting life; defaults to four players at 40 life.
- Turn and phase tracking, bracket practice presets, hidden interactions and named card scenarios.
- Opponent creatures, custom creatures and tokens, editable stats, colours, keywords and goad.
- Mandatory attacks for eligible big creatures and goaded creatures, with legal goad targets.
- Mana pool, storm count, poison and commander combat damage counters.
- Active effect tracking, undo, notes and session log export.

Sessions save in the browser on each device. They do not sync across devices. Combat damage and card resolution remain manual; this is a practice tool rather than a full rules engine. Bracket pacing is a training heuristic.

## Run locally

Serve this directory with any static web server, for example `python3 -m http.server 8000`, then open `http://localhost:8000`.

## Combat regression checks

With Node.js installed, run `node tests/combat.cjs`.

## Publish updates

GitHub Pages serves the root of the `main` branch. Committing changes to this branch republishes the app automatically.

Independent fan tool. Not affiliated with or endorsed by Wizards of the Coast. Magic: The Gathering and card names belong to their respective owners.
