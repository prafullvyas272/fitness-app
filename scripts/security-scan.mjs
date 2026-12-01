// Detects the injected-code patterns that were force-pushed to this repository.
// Usage: node scripts/security-scan.mjs [git-ref]   (default: HEAD)
// Reads file contents from git objects only; it never executes scanned code.
import { execFileSync } from "node:child_process";

const ref = process.argv[2] || "HEAD";
const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const files = git("ls-tree", "-r", "-z", "--name-only", ref).split("\0").filter(Boolean);
const findings = [];
const report = (file, reason) => findings.push(`${file}: ${reason}`);

const FORBIDDEN_FILES = /(^|\/)(init|config\.bat|temp_auto_push\.bat|temp_interactive_push\.bat|branch_structure\.json|\.env)$/;
const CODE_FILES = /\.(js|mjs|cjs|jsx|ts|tsx|json)$/;
// Built from fragments so this file does not match its own rules.
const MARKERS = [
  ["obfuscated loader marker", new RegExp("global\\[['\"]" + "![\"']\\]")],
  ["obfuscated variable marker", new RegExp("_\\$" + "_[0-9a-f]{4}")],
  ["unexpected require shim", new RegExp("create" + "Require\\s*\\(")],
];

for (const file of files) {
  if (FORBIDDEN_FILES.test(file)) report(file, "file must not be committed");
  if (/(^|\/)\.vscode\/tasks\.json$/.test(file) && git("show", `${ref}:${file}`).includes("folderOpen")) {
    report(file, "task runs automatically when the folder is opened");
  }
  if (!CODE_FILES.test(file) || file.endsWith("package-lock.json")) continue;

  const text = git("show", `${ref}:${file}`);
  text.split("\n").forEach((line, i) => {
    if (/\s{100,}\S/.test(line)) report(`${file}:${i + 1}`, "code hidden after a long run of whitespace");
    if (line.length > 1500) report(`${file}:${i + 1}`, "unusually long line (possible obfuscated code)");
  });
  for (const [name, pattern] of MARKERS) {
    if (pattern.test(text)) report(file, name);
  }
}

if (files.includes("package.json")) {
  const scripts = JSON.parse(git("show", `${ref}:package.json`)).scripts || {};
  for (const [name, command] of Object.entries(scripts)) {
    if (/^(preinstall|install|postinstall|prepare)$/.test(name)) report("package.json", `install hook "${name}"`);
    if (/\bnode\s+(init|api\.js)\b/.test(command)) report("package.json", `script "${name}" runs an injected file`);
  }
}

if (files.includes(".gitignore")) {
  const ignored = git("show", `${ref}:.gitignore`).split("\n").map((l) => l.trim());
  if (!ignored.includes(".env")) report(".gitignore", ".env is no longer ignored");
  if (ignored.includes("config.bat")) report(".gitignore", "hides config.bat");
}

if (findings.length) {
  console.error(`Security scan FAILED for ${ref}:`);
  for (const finding of findings) console.error(`  - ${finding}`);
  process.exit(1);
}
console.log(`Security scan passed for ${ref} (${files.length} files).`);
