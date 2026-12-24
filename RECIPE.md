# Recipe: Forest office

A Herdr layout for Windows that shows Claude Code agents as low-poly 3D people in a forest.

**It runs programs and uses the network:** `exec` starts Node scripts in `mods/forest-office/app`, which start Claude Code
sessions, a headless Chrome or Edge, and the Android emulator. It reads Claude's chat files in `~/.claude/projects` to list
what was made, and `install.mjs` writes role files to `~/.claude/agents`. Install it with `node install.mjs`.

## The window

- A top bar: project picker, counts of who needs you, works or is free, Stop all, Chat with Front Desk, Browser, Phone,
  Artifacts, Start the crew.
- The map fills the stage, with a crew list on the right. A side panel for the browser or phone is hidden until opened.

## The map

- One picture, rendered from three.js with a fixed camera at 40 degrees; trees and desks in front are separate pictures so
  people can walk behind them. People are animated pictures: idle, walk, work, wave, sleep.
- A fenced work camp with one desk per role in four teams, a river with one bridge, and a free side with a pond, a fire, a
  cabin, a reception and a red circle.
- State decides the place: working is at the desk, blocked is waving on the red circle, idle or done is strolling on the free
  side, not open is by the cabin or fire. People walk there along paths and cross at the bridge.

## The desks

- One Herdr space per project, named `forest: <folder>`, with one tab per role running `claude --agent <role>`. Each role keeps
  one conversation per folder.
- Clicking a person opens their terminal in a floating window above them, and the camera slides to follow. Clicking outside
  hides it; the agent keeps running.
- The Front Desk passes jobs on with a script that types into the other desk and returns its last message. It may open up to
  three desks per role and six busy at once.
- Stop presses Esc and never closes a chat. Usage comes from Claude Code's own `/usage`.
