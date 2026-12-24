// usage.mjs - how much of the Claude plan is used, as one line of JSON, for the forest's board.
//   node app\usage.mjs
//   {"limits":[{"name":"session","used":42,"resets":"Dec 23, 11pm"},...],"day":"205 requests · 5 sessions","week":"..."}
// Asks Claude Code's own /usage, which sends nothing to a model. Exit code 1 with the reason if there are no plan limits.
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { call, claude, die } from "./lib.mjs";

process.chdir(os.tmpdir());
let text;
try { text = JSON.parse(call(claude(), ["-p", "/usage", "--no-session-persistence", "--strict-mcp-config", "--output-format", "json"], 45000)).result ?? ""; } catch (e) { die(e.message); }
const limits = [...text.matchAll(/^Current (.+?): (\d+(?:\.\d+)?)% used(.*)$/gm)].map(([, name, used, more]) => ({ name, used: Number(used), resets: more.match(/resets ([^(\n]+)/)?.[1].trim() ?? null }));
if (!limits.length) die("No plan limits to show. Type /login in a Claude chat and choose your Pro or Max plan.");
const last = (n) => text.match(new RegExp(`^Last ${n} · (.+)$`, "m"))?.[1] ?? null;
console.log(JSON.stringify({ limits, day: last("24h"), week: last("7d") }));
