# Stack Practice

A mobile-friendly Magic: The Gathering Commander goldfish trainer. Choose Virtual Playtest for a solo digital tabletop or Physical Practice for your existing physical deck and simulated opponents.

## Play

Open the GitHub Pages link listed in this repository’s About section. No account or installation is needed. On iPhone, open the link in Safari and choose Share → Add to Home Screen.

## Virtual Playtest

Paste a Moxfield text export or open a .txt file. Include quantities and mark your commander with a Commander heading or choose it from the menu. Sideboards and considering sections are excluded. Check the count before saving. Choose the sample deck to explore the controls.

Tap your life total or open More → Life totals to track three opponents. Everyone starts at 40. Adjust by 1 or 5, or tap a total to enter an exact value. Life changes save with the playtest and support undo and redo.

Tap a card in hand to play or move it, or drag it into play. Tap a permanent to turn it sideways and hold to inspect. Use Library to search, scry, surveil or draw several cards. After the free mulligan, choose cards to put on the bottom. The game handles movement and shuffling. You handle effects, legality and costs.

Swipe in any direction across the battlefield to see more cards. Pause on a card until it highlights, then drag to move it. Keep holding still for actions. With a mouse you can drag the background to pan or drag cards directly. Pinch zoom starts locked. Open the top-right magnifying glass and select Enable pinch zoom. Swipe with one finger or pinch with two. While zoom mode is active, battlefield cards ignore taps and holds. Tap Done or the magnifying glass again to lock the scale and resume play. The slider and ± controls adjust only battlefield cards. Auto-fit shows the entire board and updates as cards enter or leave. Toggle it off to restore your saved manual zoom. Reset sets 100%. To enlarge individual cards with a tap, enable Tap cards to read from the same menu. Tidy restores the rows and returns to the top left.

Imported decks and sessions are device-local. Optional Scryfall lookups send card names or printing identifiers for images and text. Card names remain usable if images are unavailable. Undo history is scoped to the current visit to the table.

## Physical Practice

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

With Node.js installed, run `node tests/combat.cjs` and `node tests/table.cjs`.

## Publish updates

GitHub Pages serves the root of the `main` branch. Committing changes to this branch republishes the app automatically.

Independent fan tool. Not affiliated with or endorsed by Wizards of the Coast. Magic: The Gathering and card names belong to their respective owners.



## Offline play

On iPhone, use Safari to add the site to your Home Screen. Launch it from there while connected. Choose the download icon or My decks → Offline & transfer. Select Save all offline and keep the app open until the status says Ready offline. Test by closing and reopening in airplane mode before travel. Save again after adding more decks.

Decks live in the browser or installed app that imported them. To transfer lists, use Offline → Transfer decks between devices → Export lists in the original browser. Send that JSON file to your other device, choose Import lists and save offline there. No game state or images are in the transfer file. Regular Moxfield exports use Import deck instead.

The service worker caches both app modes. The download checks each unique printing and both faces. Artwork uses Cache Storage, while metadata and games use local storage. Downloads can be evicted by the device or removed when clearing site data. Unresolved cards can still be played by name. An import with images switched off stays text-only.

For each release, update the shell cache name in sw.js and keep the worker's file list in sync with the HTML. Run node tests/offline.cjs to check the worker against simulated storage and failed network requests.

### Import multiple decks for offline play

In the installed app, choose Offline → Import & save offline and select a Stack Practice JSON backup. Keep the app open on Wi-Fi to download the selected decks from Scryfall. Check for Ready next to each deck before disconnecting. Missing cards are listed after an incomplete save. Reimporting the same lists retries downloads without replacing existing games.

### Preloaded decks

The 11 public deck lists are preloaded with their supplied counts. Blue farm has two commanders. Matching local decks keep their IDs and games. Artwork downloads automatically while the app is open and online unless data saving is detected or automatic downloads are disabled under Offline. Use Download all 11 decks to restore removed lists and retry missing artwork.

### Multiplayer Table

For 2–6 friends, open Multiplayer Table, enter a display name and choose a local deck. One player creates a room and shares the six-digit code, link or QR code. Admit friends before shuffling seat order and starting. Keep the host’s screen awake and the app in front. Use Table → Return home & save and resume on the same device and browser. Resume the host first. Starting another room replaces the multiplayer save only.

Tap a player to see public cards and request actions. Hand and library contents stay on their device. Approved random hand reveals go directly to the requester. Exile is public. For borrowed cards the owner retains the original in exile and the caster accepts a stand-in. Handle returns, combat, costs, triggers and other rules together. Hold a permanent and select Track effect for a shared reminder. Use Table for phases, the manual stack and life totals. Undo is limited to solo play.

Rooms use PeerJS signalling and WebRTC, with no dedicated relay or host migration. Use a trusted group and an internet connection that allows peer connections. Multiplayer libraries load only when connecting. Solo modes still work with the offline shell and downloaded decks. Run node tests/rooms.cjs for a simulated four-player session.

### Offline combo hints

In Virtual Playtest, tap the chain icon beside zoom and choose Download & enable. Tap the chain again to toggle hints. Open More → Combo hints & downloads to browse, refresh or remove this deck's saved results. Orange marks a card involved in a deck combo. Tap for steps, hold for actions. Current zones are shown without revealing library order. Hints do not evaluate game legality or automatically execute a combo.

A weekly workflow processes the public [Commander Spellbook](https://commanderspellbook.com/) export on the spellbook-data branch. On demand a browser worker streams the compressed index, checks named cards, quantities and commander requirements locally and stores matching lines in IndexedDB. Variants with unnamed template requirements are excluded. This separate per-device download is independent of card art and game saves. Run node tests/combos.cjs for local checks.

### Experimental Local Wi-Fi Table

On each phone, open the app online first, save your deck offline and verify offline launch. Connect to the same Wi-Fi or hotspot with peer traffic allowed. Choose Multiplayer Table → Local Wi-Fi. One player hosts and taps Pair player. Each guest joins separately, scans the host QR in the app, and shows the reply QR to the host to scan. The host admits the guest. Copy and paste pairing text is also supported. Use fresh codes for each pair and keep the host in the foreground. Pair only with trusted friends.

Local mode uses WebRTC host candidates without signalling servers. It does not use Bluetooth. Some hotspots, guest Wi-Fi and browser privacy settings can prevent pairing. A dropped guest can use Table → Reconnect with the host's Table → Re-pair player. Resume a saved local room on the original devices, host first. Local saves are separate from online and solo games. The host forwards encrypted guest hand reveals. Card images need to be cached on each device or cards display by name.

QR generation via kazuhikoarase/qrcode-generator (MIT, qr-LICENSE.txt) and scanning via cozmo/jsQR (Apache 2.0, jsQR-LICENSE.txt). Both are bundled for offline pairing.

### Virtual Practice

This separate offline solo table uses the Virtual Playtest board and a snapshot of the named Physical Practice encounters. Choose one to three opponents, each generic or using a saved deck. Review → Update card data while online improves classification for imported decks and older offline saves. Correct roles manually in Review. Use Offline for card artwork. The pod preset and the single resumable practice session have their own storage keys.

Realistic deck seats draw seven plus their commander in reserve and one card per round. Training and generic seats can use their entire encounter pool. End turn runs a simplified opponent round. Practice opens the action checks and scheduler. Respond leaves an encounter pending while you play cards. Resolve records a spent spell or a persistent permanent. Apply effects, targets, damage exceptions and blocks manually. Not applicable returns the encounter to its pool. Mana, timing and card classification are approximations. The simulator does not execute arbitrary card text.

In Virtual Practice, tap a seat and use Steal on a permanent, or browse Library or Graveyard. Stolen cards enter your battlefield directly. Hold one to return control or move it to an owner zone. In Training and generic seats, Library represents the remaining encounter pool excluding commanders. Graveyard uses the simulator's spent cards. Resolve costs and card-specific effects manually.

### Strategic CPU setup

Open Virtual Practice and select Strategic CPU under Opponent behaviour. Pick a saved deck per seat. Before travel, use Review → Update card data for each opponent, then save decks offline for artwork. Classic remains the default. Starting another practice game replaces the current practice save.

Bots take one free redraw on extreme land counts, draw each turn, play lands, tap sources, score actions and consider public threats across all players. Bracket affects search depth and mana reservation. Aggression changes removal thresholds and combat risk. Commanders return to command on removal or counter and cost two more per prior command cast. Resolve, Countered and Not applicable continue the paused turn. Skipping refunds payment. Check the Practice log for land drops and actions.

This is a practice simulation. Coloured costs use saved simple symbols. Conditional mana, fetch lands, unusual costs, alternative faces and triggers are approximations. Missing data limits plays. Apply blocks, wipes, effects on your own board, secondary effects and complex card text manually. Use the response menu for events the tabletop cannot infer. No automatic combo execution.

### Combat and responses

Tap a live opponent → Attack this opponent, select one attacker and review predicted blocks before confirming. Incoming attacks offer the same preview plus manual outcomes. Each combat uses up to two blockers per attacker. Basic evasion, first/double strike, trample, deathtouch, indestructible and lifelink are estimated from saved text. Check conditional keywords, legal attackers and unusual damage effects manually.

Bots can respond to one another with protection and counters, up to four pending spells. Resolve the visible top spell first. Supported sweeps show affected cards before resolution. These include Wrath of God, Damnation, Blasphemous Act, Sunfall (incubate manually) and Ruinous Ultimatum. Stolen cards return to their owners when removed. Handled manually consumes the spell without applying automatic effects.

Supported plays include Reanimate, Karmic Guide, Entomb, common tutors, simple fixed-size creature token spells and some enter/death triggers. Examples include Elemental Bond and Vaultborn Tyrant. See the Practice log for applied actions. Other effects still need manual resolution. No network connection is required after the app and card data are saved.

### Turn planning (v26, roadmap stage 2)

For saved-deck opponents, each decision compares up to 1, 2, 3 or 5 actions at brackets 2–5, with a maximum of 220 candidate evaluations. The planner models payments and supported mana sources. It commits one play and plans again after the result. It never samples future draws. A missed land drop can be used later in the turn.

First and second main phases surround the existing one-attacker-at-a-time combat. Watch the encounter label and action log. Automatic steps run without extra prompts. Simple upkeep and end-step draws and token creation are supported. Cleanup discards excess cards to seven unless a recognised no-maximum-hand-size effect is active.

Unattached Lightning Greaves and Swiftfoot Boots can grant haste to a new attacker before combat. Respond to the equip ability as you would a spell. Other equipment, complex triggers and unusual hand size changes need manual handling. Old mid-turn saves keep the pending action and assume the initial land opportunity was used.

### Three lanes

Open Battlefield zoom and enable Three lanes. Each row shows up to four cards. In portrait swipe sideways. Landscape uses vertical columns with adjustable density and compact controls. Tap the focus icon beside the hand to toggle focus. Swipe up or down on the hand controls to reveal or hide the hand. Newly played cards come into view in their own row. Turn lanes off to restore free placement and the previous zoom. The setting is shared across virtual tables on this device.

### Card understanding and rules (v27–30, roadmap stage 3)

Start a new Strategic CPU practice game to compile the saved rules text. Earlier games keep their original profiles. Review → CPU support by card lists five support levels, with individual actions shown on card rows. Missing data needs an online update. Unsupported cards are skipped. Manual and partial cards may need table corrections. Full automation covers the recognised text within the simulator's timing and targeting model.

The local interpreter handles fixed draws, discards, scry, surveil, mill, life, player damage, Treasure, creature tokens, counters, basic land searches, graveyard returns and a restricted temporary control effect between CPUs. Existing tutors, reanimation, counters, protection and removal still run. Some removal spells now grant replacement tokens or life automatically on CPU targets. The human manages removal of their own cards. Temporary control covers eligible non-token, noncommander CPU creatures until cleanup.

Recognised triggers run automatically and appear in Recent actions. They use simplified timing, including cast triggers at confirmation, and have a cascade limit. Activated abilities are proposed in main phases, once per source per turn, with a maximum of twelve proposals per CPU turn. Resolve applies the effect, Countered spends costs, Not applicable refunds them. Supported static modifiers recalculate stats and keywords and reduce generic costs. Limits on spells apply to CPU seats and display a reminder for the human.

This is a bounded rules subset. Complex conditions, optional costs, targets outside supported zones, simultaneous choices, arbitrary replacement effects and full priority remain manual. Run node tests/rules.cjs for focused offline scenarios.

### Deck identity (v31, roadmap stage 4)

Open Virtual Practice → Strategic CPU → Review → Why this plan? to see the primary strategy, optional secondary plan, supporting cards and mana curve. The same plan appears under each CPU opponent. Start a new game to compile the current list. Existing saves keep their previous strategy.

The profile uses card names, available rules text, both commanders, curve and theme density. Familiar commanders supply initial hints when card data is incomplete. The deck title has no effect. This is a heuristic and missing metadata can change the classification. Combo describes priorities for tutors and selection. Automatic combo execution is a later milestone.

Strategies adjust play scores, mana reserves, tutor targets, discard priorities, attacks and removal. The planner still checks for lethal, available mana and immediate threats. Saved decks can use simple goad spells and Nelly's suspect and goad trigger. Goad tracks its source until that opponent's next turn. Practice lists affected player creatures. The player declares their own attacks. Nelly's combat draw is approximated once per attacking turn in the sequential combat model. Unusual combat steps and manual combat changes may require correction.

Run node tests/strategy.cjs for the starter profiles, unfamiliar imports, comparable decisions and goad cases.
