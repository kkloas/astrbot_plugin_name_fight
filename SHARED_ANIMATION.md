# Shared Toy, Web and AstrBot animation

## Release baseline

The current catalog has 27 martial arts (198 moves), 18 internal arts and
15 lightness arts. Commit 2229cda is the compatibility baseline for the
original 18 martial arts, 12 internal arts and 9 lightness arts.
The existing Web roster, growth, inventory and PVE remain available.
No loadout numbers or PVE stage numbers were retuned in this integration.
The user accepted the changed fixed-seed PVE results; test_pve.py records that
snapshot instead of the superseded pre-sync difficulty targets.

## One renderer

The source of truth is web_animation/battle/ and its subdirectories. The Bot capture page
and the React InkStage wrapper for Toy and Web import these modules. Toy
uses the shared inkFighter and supplies its own stance and HUD. The former Web
animation .ts modules are typed re-exports, not a second implementation.
Do not put new choreography into the wrappers. Public .d.ts files describe
the shared runtime for the Web TypeScript compiler.

New move scores, fixed-length limb poses and effect emission live in
web_animation/battle/expandedArts.js. The common weapon painter in
inkWeapons.js imports the Yue spear and Ittoryu blade from threeSchools/gear.js.
The five added schools each have eight explicit move entries. Their actions
always select their authored implementation, including in mixed mode.
The enhanced renderer selects the judge's eight authored brush gestures
unless legacy mode is requested. See [V3 assets and playback checks](web_animation/battle/INK_VFX_V3_ASSETS.md).

Effects sample absolute replay time and the weapon pose. Do not use wall-clock
time or Math.random in drawing. Multiple visual strokes must not create extra
damage events. Misses may show trails, but must not show a landed-impact burst.
New internal and lightness effects are triggered by recorded engine events.

Full Web, Toy and Bot replays use the shared tracking camera and footwork in
[pursuit.js](web_animation/battle/pursuit.js). The plan follows the recorded
turn order, moves both fighters and their weapon origins together at contact,
and connects consecutive attacks with advancing and retreating steps.
Spacing uses both fighters' weapons and the actual reach of each move.
The shorter weapon closes the gap. At a safe distance, the caster keeps
the same footing through a combo and the camera follows that stance.
Under pressure the defender first yields a half step. The remaining distance,
last attack and weapon determine whether to change feet, slide or spring clear.
The next ranged attack begins during the retreat. The camera tracks the
retreat through the last step. A throw follows its original wrist timing,
and a turning spear or hammer keeps its own grip and pivot. The last step
finishes at least 180 ms before contact for these overlapping counters.
See the [ranged footwork guide](web_animation/battle/RANGED_FOOTWORK.md)
for the release and landing times, exceptions, examples and regression checks.
The base pose, action gauge, combat timing and results stay unchanged. Reduced
motion, legacy playback and the bare pose viewer keep their original framing.

The [G combat reference](web_animation/battle/INK_VFX_REFERENCE.md#43-全武学战斗衔接与击退g-版)
covers all 27 arts. The recovery carries into the next attack. The defender
raises a weapon-specific guard and absorbs the recorded hit in guardReaction.js.
landing.js checks visible retreat before adding a rear-foot catch and a
lead-foot step. The camera delays tracking to let the step read. impactShot.js
uses one response for a critical hit, ultimate or finisher, leaving the HUD
steady. A missed ultimate only widens the shot. Keep normal healing cues,
including Evergreen Breath, aligned to their corresponding replay events.

[Recovery and counters](web_animation/battle/INK_VFX_REFERENCE.md#46-重整架势眩晕和抢先反打h2-版)
use playbackBattle from web_animation/battle/replayTiming.js. Keep the
recording intact. Use the returned presentation times for the animation,
gauges, audio, recap and export. A skipped turn may overlap an incoming
attack or lead straight into the same fighter's next move. Follow the
recorded turn order and weapon readiness even if status effects overlap.

Check both wrists and elbows as the Yue spear slides and the Ittoryu blade
leaves its scabbard. The dedicated painter owns the prop during its action.
The usual stance, recovery and hit poses use the same weapon geometry.

[vermilion.js](web_animation/battle/vermilion.js) emits red ink once per
positive strike using the recorded hit location and displayed damage. Ink
volume rises with damage up to 175 points. Critical hits deepen the color.
Dodges, reflection and damage over time emit no strike ink. Droplets and
ground marks follow the replay clock and world position, including on seek.

The early techniques now share [dry brush contours](web_animation/battle/dryBrush.js)
for 16 external arts, 11 internal arts and 12 lightness arts. The
[惊鸿照影 opening](web_animation/battle/INK_VFX_V3_ASSETS.md) paints the two
wings behind the figure only on the recorded first-strike event. Rerun
`node verify-shared-runtime.cjs` in web/frontend to check both facings, seeking,
reduced motion and disabled effects.

Unified VFX authoring & asset pipeline standards (pure-white-to-alpha matting,
zero-overlap strip-sliced wave animation, 4-phase impact rhythm, Bot fallback
contrast rules, and `palm_xianglong` / `whip_baimang` reference implementations)
are documented in [V3 for Toy, Web and Bot](web_animation/battle/INK_VFX_REFERENCE.md).
New and reworked skills require dedicated ImageGen art and render evidence. Use
`tools/ink_asset_pipeline.py` to process raw artwork and
`tools/local_preview_server.py --port 0` for dual-canvas local inspection.

The engine keeps the main event format. Two Web-compatible extensions remain:
optional current_hp for PVE relay fights and deterministic victory variation.
Neither changes ordinary full-health Bot damage rules or consumes combat RNG.

## Verification

- python -m unittest discover -p "test_*.py"
- node test_battle_effects.mjs
- node test_battle_pursuit.mjs
- node --test test_battle_recovery.mjs
- cd web/frontend and npm run build
- node verify-shared-runtime.cjs (running Vite; defaults to port 5173)
- python verify_bot_gif.py (real Chrome, Pillow and websockets required)

Browser checks cover all 198 moves, both sides and hit/miss cases. Set
PLAYWRIGHT_MODULE when Playwright is installed outside the frontend directory.
Set NAME_FIGHT_WEB_URL to test a different local port.
GIF output and screenshots go to output/, not player data directories.

## Linux Bot deployment

The checked-in web_animation directory is directly executable by Chrome.
Bot hosts do not need Node, Vite, React or a frontend build.
Install requirements.txt in the existing AstrBot Python virtual environment.
The working Linux Chrome lookup is retained; NAME_FIGHT_CHROME can override
the executable, and chromium/chromium-browser are supported fallbacks.

Before deployment, back up the existing plugin data directory and database.
Inspect git status and preserve local changes before updating.
Check the actual deployed branch and upstream before a separately approved
deployment. Follow [the release procedure](UPDATE_POLICY.md).
Restart the actual systemd service only after dependencies are installed.
Do not guess its service name or replace the Python virtual environment.

No server deployment or message sending is performed by the local tests.
Run one Bot fight after restart and check its GIF generation/send logs.
