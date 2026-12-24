<h1 align="center">Herdr Forest Office</h1>

<p align="center"><b>See your Claude Code agents at work, as low-poly 3D people in a forest.</b></p>

<p align="center">
  <img alt="For Herdr" src="https://img.shields.io/badge/for-Herdr-2f8f4e">
  <img alt="Agents: Claude Code" src="https://img.shields.io/badge/agents-Claude%20Code-d97757">
  <img alt="Platform: Windows" src="https://img.shields.io/badge/platform-Windows-4f8ef7">
  <img alt="3D: three.js" src="https://img.shields.io/badge/3D-three.js-333333">
</p>

<p align="center"><img src="docs/walking.webp" width="900" alt="Agents walking to their desks when they start work, and to the red circle when they need you"></p>
<p align="center"><sub>Someone gets a job and walks to their desk. Someone gets stuck and waits on the red circle. (Sped up)</sub></p>

Running several AI coding agents usually means a row of terminal tabs and no idea which one is waiting for you. This
theme for the Herdr terminal app turns each agent into a person you can see, so one look tells you **who is working, who
needs you and who is free**.

## What you get

- **A Front Desk to talk to.** Say what you need; it passes the job to the right agent and brings back the answer.
- **Big jobs get split.** The Front Desk hires extra people of the same role, up to six working at once.
- **Chats that open above their head.** Click a person to talk; the camera follows them while they walk.
- **A crew per project.** Switch projects from the top bar while the others keep working.
- **Browser and Android emulator beside the chat**, for testing without leaving the window.
- **A usage board** showing how much of your Claude plan is left.
- **Stop one agent, or all of them**, with one click. The chats stay open.
- **Artifacts in one list**: the pages, pictures and documents your crew made.

<p align="center"><img src="docs/chat.webp" width="900" alt="An example chat with the Front Desk, open above the forest"></p>
<p align="center"><sub>Talking to the Front Desk (example conversation)</sub></p>

## Meet the crew

<table>
<tr><td align="center" width="16%"><img src="mods/forest-office/art/front-desk.face.webp" width="56" alt=""><br><sub><b>Front Desk</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/ba.face.webp" width="56" alt=""><br><sub><b>Business Analyst</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/eng-manager.face.webp" width="56" alt=""><br><sub><b>Engineering Manager</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/board.face.webp" width="56" alt=""><br><sub><b>Board Keeper</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/tech-writer.face.webp" width="56" alt=""><br><sub><b>Tech Writer</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/senior-dev-backend.face.webp" width="56" alt=""><br><sub><b>Backend Developer</b></sub></td></tr>
<tr><td align="center" width="16%"><img src="mods/forest-office/art/senior-dev-frontend.face.webp" width="56" alt=""><br><sub><b>Frontend Developer</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/senior-dev-mobile.face.webp" width="56" alt=""><br><sub><b>Mobile Developer</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/senior-dev-infra.face.webp" width="56" alt=""><br><sub><b>Infrastructure Developer</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/reviewer.face.webp" width="56" alt=""><br><sub><b>Code Reviewer</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/qa-runner.face.webp" width="56" alt=""><br><sub><b>QA Tester</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/security-engineer.face.webp" width="56" alt=""><br><sub><b>Security Engineer</b></sub></td></tr>
<tr><td align="center" width="16%"><img src="mods/forest-office/art/git-master.face.webp" width="56" alt=""><br><sub><b>Git Master</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/devops.face.webp" width="56" alt=""><br><sub><b>DevOps Engineer</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/ui-ux-designer.face.webp" width="56" alt=""><br><sub><b>UI/UX Designer</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/video-manager.face.webp" width="56" alt=""><br><sub><b>Video Manager</b></sub></td><td align="center" width="16%"><img src="mods/forest-office/art/auto-clipper.face.webp" width="56" alt=""><br><sub><b>Clip Maker</b></sub></td></tr>
</table>

What each one does, and what every button is for: **[the user guide](mods/forest-office/README.md)**.
How the 3D scene is made and how to change it: **[the build notes](mods/forest-office/app/README.md)**.

## Install

You need Windows, [Node](https://nodejs.org) 20 or newer, Herdr (opened at least once) and
[Claude Code](https://claude.com/claude-code), signed in.

1. Download this project (**Code → Download ZIP**, or `git clone`) and put it where you want to keep it.
2. In that folder, run:

   ```powershell
   node install.mjs
   ```

3. Restart Herdr, press `Ctrl+Shift+P` and choose the `forest` layout.
4. Click **Project**, pick a folder, and say hello to the Front Desk.

There is nothing to edit. To list your projects in the menu, add the folder that holds them:
`node install.mjs --projects "C:\Projects"`.

**What the installer does:** it links the mod and copies the layout into Herdr's folder, and adds one role file per crew
member to `~\.claude\agents`. Role files you already have are kept, except `front-desk.md`, which is updated after yours is
saved as `front-desk.md.old`. Use `--dry` to see it first. If you move the folder, run it again.

**Good to know:** the theme runs programs on your computer: Node for its own scripts, Claude Code for the desks, and Chrome or
Edge and the Android emulator when you open those panels.

Optional: **Browser** needs Chrome or Edge, **Phone** needs the Android SDK with an emulator.

### Remove it

Delete the link `mods\forest-office` and the files `layouts\forest.json` and `layouts\forest.png` in Herdr's folder
(`~\.config\herdr-app`, unless you moved it), then the role files you do not want in `~\.claude\agents`.

## What is here

| Path | Holds |
|---|---|
| `install.mjs` | Sets it up |
| `mods\forest-office\` | The mod: map, people, chat window, bars and pictures |
| `mods\forest-office\app\` | The 3D source (three.js) and the scripts behind the buttons |
| `layouts\` | The Herdr layout |
| `RECIPE.md` | The brief to build it from scratch, as Herdr asks of shared layouts |
| `docs\` | Pictures for this page |

## License

[MIT](LICENSE): use it, change it and share it, as long as you keep the copyright notice.

## Credits

3D rendering uses [three.js](https://threejs.org) (MIT, see `mods/forest-office/app/vendor/LICENSE`).
