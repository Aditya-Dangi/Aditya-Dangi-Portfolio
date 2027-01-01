/**
 * Prints resume.html into the site's public folder, as one A4 page with real text.
 * Run from the repository root: node resume/make-pdf.js
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");

const BROWSERS = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
];
const OUT = path.join(__dirname, "../frontend/public/Aditya-Singh-Dangi-Resume.pdf");

const browser = BROWSERS.find((file) => fs.existsSync(file));
if (!browser) throw new Error("No Edge or Chrome found");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "resume-"));
spawnSync(browser, [
  "--headless=new",
  "--disable-gpu",
  `--user-data-dir=${profile}`,
  "--no-pdf-header-footer",
  "--virtual-time-budget=8000",
  `--print-to-pdf=${OUT}`,
  pathToFileURL(path.join(__dirname, "resume.html")).href,
]);
fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(OUT, fs.statSync(OUT).size, "bytes");
