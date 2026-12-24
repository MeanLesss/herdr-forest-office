# Forest office

A Herdr theme that shows your Claude Code agents as low-poly 3D people in a forest. Where someone stands tells you what
they are doing, and clicking them opens their chat.

![The Forest office](../../preview.png)

## Reading the map

| Where they are | Meaning |
|---|---|
| At their desk in the fenced work camp | Working |
| Waving on the red circle | Needs you: a question, a permission or an error |
| Walking around the free side | Free, or finished |
| By the cabin or the fire | Desk not open |

The Front Desk always stays at the reception.

## Using it

1. **Project** (top left): choose the folder to work on. Each project has its own crew, and the others keep working.
   Claude asks once whether you trust a new folder.
2. **Chat with Front Desk**: say what you need. It passes the job to the right person and brings back the answer.
3. Or click anyone to talk to them directly. If their desk is closed, their card has **Open this desk**.

| Button or place | What it does |
|---|---|
| A person | Opens their chat above their head; the camera follows them. Click the forest, the person or ✕ to hide it. They keep working |
| Full screen | Their chat in the whole window; **Back to the forest** returns |
| Stop, Stop all | Interrupts one person, or everyone busy in this project. The chats stay open |
| Browser, Phone | A web browser or the Android emulator in a side panel, next to the chat |
| Artifacts | Pages, pictures and documents the crew made for this project, wherever they were saved |
| Claude usage | How much of your Claude plan is used and left. Checked every 5 minutes, or when clicked; checking is free |
| Start the crew | Opens the 11 everyday desks. They share one plan limit, so the Front Desk alone is usually enough |

## The crew

| Who | Team | Job | In "Start the crew" |
|---|---|---|---|
| Front Desk | Reception | Chat here. Passes each job to the right desk and brings back the answer. | yes, start here |
| Business Analyst | Plan | Turns a request into clear scope and testable checks. | yes |
| Engineering Manager | Plan | Checks the plan, gives each task an owner and judges the results. | yes |
| Board Keeper | Plan | Keeps the requirements and the GitHub issues telling the same story. | yes |
| Tech Writer | Plan | Writes the guides, API docs and release notes people actually need. | when asked |
| Backend Developer | Build | Builds the API, data rules and background jobs. | yes |
| Frontend Developer | Build | Builds the web pages and admin screens. | yes |
| Mobile Developer | Build | Builds the mobile app for Android and iOS. | when asked |
| Infrastructure Developer | Build | Looks after Docker, nginx, queues, Redis and the local stack. | yes |
| Code Reviewer | Check & ship | Reads every change and finds what would break the product. | yes |
| QA Tester | Check & ship | Runs the tests and reports exactly what happened. | yes |
| Security Engineer | Check & ship | Hunts for leaks and weak spots before anyone else can. | when asked |
| Git Master | Check & ship | The only one who commits, merges and pushes. | yes |
| DevOps Engineer | Create | Runs the servers and deployments, very carefully. | yes |
| UI/UX Designer | Create | Designs how the web and mobile apps look and feel. | when asked |
| Video Manager | Create | Makes animated videos from start to finish. | when asked |
| Clip Maker | Create | Turns one long video into ready-to-post clips. | when asked |

Desks can ask each other for help. The Business Analyst and Engineering Manager cannot run commands, so they ask through
the Front Desk. Only the Front Desk gives jobs to Git Master and DevOps, so commits, pushes and servers wait for your OK.

**Big jobs:** the Front Desk has the Engineering Manager split them into small tasks, then hires extra people of the same
role, such as Mobile Developer 2. Up to three per role and six working at once; never two people on the same file. It
stops hiring when 70% of the session limit is used, and sends the extra people home afterwards.

## Limits

- Click inside a chat once before pasting, or typing in a language such as Khmer.
- Phone shows the Android emulator only: no plugged-in phone, no iPhone. The first start takes about 45 seconds.
- Browser has its own sign-ins, separate from your normal Chrome.
- Artifacts lists only what was made in Claude chats.

## Settings

Optional, in `app\config.json` (copy `app\config.example.json`):

- `projects`: the folder whose subfolders the project menu lists. `node install.mjs --projects <folder>` sets it too.
- `state`: where the browser's sign-ins are kept. Normally `%LOCALAPPDATA%\herdr-forest-office`.

The jobs in `crew.js` are what the map shows. What each agent is really told is in `~\.claude\agents\<role>.md`.

## If something is wrong

- **"Credit balance too low"** or "API Usage Billing": type `/login` in the chat and choose the Claude subscription.
- **An open desk behaves the old way after a change to its role:** type `/exit` in it, then open it again. The conversation continues.
- **"This view could not be re-rendered":** `main.js` has a mistake. Undo your last change, or download the file again.

## Files

| File | Holds |
|---|---|
| `crew.js` | People: names, jobs, colours, outfits |
| `world.js` | The map: desks, paths, trees, camera |
| `main.js` | Behaviour, bars, chat window, board |
| `art\`, `art.js` | Rendered pictures. Made by `bake.mjs`; do not edit |
| `..\..\layouts\forest.json` | The layout |

It needs Node, Python with Pillow and Chrome to render the pictures, Claude Code for the desks, and the Android SDK for
Phone. How it is built, and how to change it: [app/README.md](app/README.md).
