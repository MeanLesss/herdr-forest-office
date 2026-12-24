# Forest office

3D source for the Herdr layout `forest`. The scene is modelled in three.js, rendered to pictures, and played by the mod. How to use it: [the user guide](../README.md).

| What | Where |
|---|---|
| People, job descriptions, colours, outfits | `..\crew.js` |
| Map: desks, paths, trees, camera | `..\world.js` |
| Behaviour, bars, cards | `..\main.js` |
| Layout | `layouts\forest.json` at the top; Herdr saves your changes in its own copy |
| 3D models | `scene.js` here |

- After changing looks or positions: `node bake.mjs` (about 25 s), or `node bake.mjs crew --only ba`.
- After changing `main.js`: `herdr-app check <mod folder>` and `node test-walk.mjs`.
- `python preview.py out.png` composes a still without Herdr.
- Desks are Claude Code sessions in one Herdr space per project (`forest: <folder name>`), one tab per role. The map picks the project; by hand: `node crew-up.mjs --space "forest: app" --folder <path> --only <role>`; `--dry` only prints. It uses the agents in `~\.claude\agents`.
- Front Desk: `agents\front-desk.md` here; `install.mjs` fills in `{{TOOLS}}` and puts it in `~\.claude\agents`, so run it again after a change. It hands jobs over with `ask.mjs <role>` (job on stdin) and prints the desk's last message; `ask.mjs --status` lists every desk. Jobs are only sent while Claude is the program in front.
- Browser and Phone open in the layout's side panel (`openSide` in `main.js`). `view-up.mjs` starts them without a tab; `view-web.mjs` drives a hidden Chrome with its own profile per project (`forest-browser` in the state folder), `view-phone.mjs` shows the Android emulator through `emulator.mjs`. `screen.mjs` draws the picture and reads mouse and keys.
- To try phone changes safely: `node view-up.mjs phone --folder <path> --read-only` uses a throwaway copy of the emulator.
- Usage board: `usage.mjs` reads Claude Code's own `/usage` (no model call) every 5 minutes; click the board to look again.
- Stop buttons: `stop.mjs --folder <project> [desk ...]` presses Esc for desks that are busy; without names, everyone in that project. Chats stay open.
- Artifacts button: `artifacts.mjs --folder <project>` lists the pages, pictures and documents made in that project's Claude chats, wherever they were saved.
- Desks can ask each other with the same `ask.mjs` the Front Desk uses. Desks without a shell (ba, eng-manager) end their answer with `NEED HELP: <desk>` and the Front Desk passes it on. `ask.mjs` refuses circles, a third step, and git-master/devops from anyone but the Front Desk. Running asks are noted in `forest-asks` in the state folder.
- Clicking someone opens their chat in a floating window (`chat`, `spot`, `chatBar` in `main.js`). Herdr cannot move an open window without blanking it, so the window stays put and the camera (`this.cam`) slides the forest to keep the person under it. `wide.webp` (`VIEW.wide`) is the extra forest for that. Until the window is clicked, the map passes keys on to it (`pass`).
- Extra people: `ask.mjs <role>-2` opens a second desk of a role with its own conversation; `--release` closes it when free. Limits are `MAX_PER_ROLE`, `MAX_BUSY` and `ALONE` in `lib.mjs`; when to split and hire is in `front-desk.md`.
- No path is fixed. `main.js` finds this folder through Herdr's own (`FIND`), scripts find each other from where they are, and `lib.mjs` holds the rest: `herdrHome`, `STATE`, `config`, `claude()`.
- Herdr does not notice edits made through the installer's link: restart it after changing the mod.
