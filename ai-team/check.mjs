/**
 * Every check of AI Team Manager (no npm needed):
 *   1. unit tests of the task model and texts (node:test),
 *   2. the workflows parse and the panel's files exist,
 *   3. the browser flow against a fake GitHub API at 390 × 844 (tests/smoke.py, screenshots in tests/.shots).
 *
 *   node ai-team/check.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, stdio: 'inherit' });

console.log('▸ ai-team: unit tests');
run(process.execPath, ['--test', 'ai-team/tests/model.test.mjs']);

console.log('▸ ai-team: files and workflows');
const sw = readFileSync(join(HERE, 'web/sw.js'), 'utf8');
const shell = [...sw.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((p) => /^(src\/|icons\/|[\w.-]+\.(html|css|webmanifest))/.test(p));
const missing = shell.filter((p) => !existsSync(join(HERE, 'web', p)));
if (missing.length) throw new Error(`sw.js caches missing files: ${missing.join(', ')}`);
JSON.parse(readFileSync(join(HERE, 'config.json'), 'utf8'));
JSON.parse(readFileSync(join(HERE, 'web/manifest.webmanifest'), 'utf8'));
run(process.env.PY ?? 'python3', ['-c', 'import sys, yaml\nfor f in sys.argv[1:]: yaml.safe_load(open(f)); print("  ✓", f)', '.github/workflows/ai-team.yml', '.github/workflows/deploy.yml', '.github/workflows/checks.yml', '.github/workflows/play.yml']);
run('bash', ['-n', 'ai-team/scripts/set-status.sh']);
run('bash', ['-n', 'ai-team/scripts/open-pr.sh']);
run('bash', ['-n', 'ai-team/scripts/sweep.sh']);
run('bash', ['-n', 'ai-team/scripts/fail.sh']);
run('bash', ['-n', 'ai-team/scripts/update-branch.sh']);
run('bash', ['-c', 'out=$(PR_BODY="Closes #12" PR_BRANCH="claude/issue-7-x" PR_TITLE="AT-3: y" bash ai-team/scripts/linked-issues.sh | tr "\\n" " "); [ "$out" = "3 7 12 " ] && echo "  ✓ linked-issues.sh" || { echo "linked-issues.sh gave: $out"; exit 1; }']);

console.log('▸ ai-team: browser flow (fake GitHub API)');
run(process.env.PY ?? 'python3', ['ai-team/tests/smoke.py']);
console.log('✓ ai-team: all checks passed');
