// projects.mjs - the folders to offer in the project menu, as JSON: those inside "projects" in config.json, or none.
//   node app\projects.mjs
import fs from "node:fs"; import path from "node:path"; import { config } from "./lib.mjs";
let found = []; try { if (config.projects) found = fs.readdirSync(config.projects, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith(".")).map((d) => path.join(config.projects, d.name)); } catch { /* the folder button still works */ }
console.log(JSON.stringify({ folder: config.projects ?? "", found }));
