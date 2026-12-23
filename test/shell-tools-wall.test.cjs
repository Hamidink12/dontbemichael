'use strict';

/**
 * The checks on a member's shell command hold for every tool that runs one.
 * Claude Code on Windows has PowerShell beside Bash, and Monitor everywhere;
 * the checks looked for Bash by name, so the same command ran through the
 * others (seen live on Windows 11, 2026-12-23).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const loadTs = require('./load-ts.cjs');

const { HiveManager } = loadTs('src/main/hive.ts');
const { HookServer } = loadTs('src/main/hooks.ts');
const { SHELL_TOOLS } = loadTs('src/shared/shellTools.ts');
const { sweepsInbox } = loadTs('src/shared/inboxSweep.ts');

test('another member\'s folder, the inbox sweep and leaving the sandbox are refused in every shell tool', async (t) => {
  // Value: protects=one member's records from another's shell on Windows, whichever shell tool it picks; fails_when=a check names Bash alone, so Get-Content or a Monitor command reads the file; why_new=seen live, 2026-12-23; seam=HookServer.handle with process.platform set
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'md-shell-tools-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, 'office');
  const sales = path.join(base, 'biz', 'Sales');
  const finance = path.join(base, 'biz', 'Finance');
  for (const d of [home, sales, finance]) fs.mkdirSync(d, { recursive: true });
  const hive = new HiveManager(() => home);
  await hive.ensureAgent({ id: 'jim', name: 'Jim', provider: 'claude', cwd: sales });
  await hive.ensureAgent({ id: 'oscar', name: 'Oscar', provider: 'claude', cwd: finance });
  const cfg = { harnessHome: home, businessFolder: path.join(base, 'biz'), businessTeam: [{ agentId: 'jim', folder: sales }, { agentId: 'oscar', folder: finance }] };
  const server = new HookServer(hive, () => null, () => cfg);
  const real = Object.getOwnPropertyDescriptor(process, 'platform');
  const denied = (tool, input) => {
    Object.defineProperty(process, 'platform', { ...real, value: 'win32' });
    try {
      return server.handle({ agent_id: 'jim', session_id: 's1', hook_event_name: 'PreToolUse', cwd: sales, tool_name: tool, tool_input: input })?.hookSpecificOutput?.permissionDecision === 'deny';
    } finally { Object.defineProperty(process, 'platform', real); }
  };
  assert.deepEqual([...SHELL_TOOLS].sort(), ['Bash', 'Monitor', 'PowerShell']);
  for (const tool of SHELL_TOOLS) {
    assert.equal(denied(tool, { command: `Get-Content "${path.join(finance, 'payroll.csv')}"` }), true, `${tool}: a teammate's file`);
    assert.equal(denied(tool, { command: 'cat ../Finance/payroll.csv' }), true, `${tool}: the folder beside its own`);
    assert.equal(denied(tool, { command: 'mv hive/agents/jim/inbox/*.json hive/agents/jim/inbox/.done/' }), true, `${tool}: the whole inbox`);
    assert.equal(denied(tool, { command: 'echo 1', dangerouslyDisableSandbox: true }), true, `${tool}: outside the sandbox`);
    assert.equal(denied(tool, { command: `Get-Content "${path.join(sales, 'leads.csv')}"` }), false, `${tool}: its own file`);
  }
});

test('PowerShell\'s Move-Item sweeps the inbox like mv; a move by name runs', () => {
  // Value: protects=messages that arrive while a member files its inbox from PowerShell; fails_when=only mv counts as a move, or a move by name is refused; why_new=PowerShell commands now reach this check; seam=none
  const inbox = 'C:\\Office\\hive\\agents\\pam\\inbox';
  for (const cmd of [
    `Move-Item "${inbox}\\*.json" "${inbox}\\.done"`,
    `mi ${inbox}\\*.json ${inbox}\\.done`,
    `move ${inbox}\\2026*.json ${inbox}\\.done`,
    `Get-ChildItem ${inbox}\\*.json | Move-Item -Destination ${inbox}\\.done`
  ]) assert.equal(sweepsInbox(cmd), true, cmd);
  for (const cmd of [
    `Move-Item "${inbox}\\2026-12-23-a1.json" "${inbox}\\.done"`,
    `Get-ChildItem ${inbox}\\*.json | Select-Object Name`,
    'Move-Item *.csv Archive'
  ]) assert.equal(sweepsInbox(cmd), false, cmd);
});
