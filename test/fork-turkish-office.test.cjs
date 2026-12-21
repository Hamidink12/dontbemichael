'use strict';

/**
 * What this fork (Digiens AI Ofis) changed on purpose, pinned in one place:
 * the eight Turkish cards of the one pack it ships, the card's own `name`,
 * the scheduled jobs that no longer start by themselves, and the Turkish
 * locale standing beside the English one it falls back to.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const loadTs = require('./load-ts.cjs');

// config.ts asks Electron where the office lives when it loads.
const electron = require.resolve('electron');
require.cache[electron] = {
  id: electron, filename: electron, loaded: true,
  exports: { app: { getPath: () => os.tmpdir() } }
};

const root = path.resolve(__dirname, '..');
const core = JSON.parse(fs.readFileSync(path.join(root, 'resources/packs/core.json'), 'utf8'));
const { departmentOf } = loadTs('src/shared/officeRoles.ts');
const { teamMemberName, teamMemberRole } = loadTs('src/shared/teamPlan.ts');
const { validateAgentDefinition } = loadTs('src/shared/agentDefinition.ts');

test('each of the eight core cards sits in its own department once hired', () => {
  // Value: protects=the three marketing cards share the marketing pod and the KPI analyst sits with the general team, whatever job the character has upstream (Stanley and Andy are sales there, Angela accounting); fails_when=the Turkish title stops being read before the character's usual job, or a card is renamed out of its department; seam=none
  // A hire as the setup screen makes it: the card's role line and where it came from.
  const hired = (a) => ({ id: a.id, character: a.character, description: teamMemberRole(a), sourceCard: `core/${a.id}` });
  const seats = Object.fromEntries(core.agents.map((a) => [a.id, departmentOf(hired(a))]));
  assert.deepEqual(seats, {
    ryan: 'marketing', stanley: 'marketing', andy: 'marketing',
    dwight: 'sales', kelly: 'support', oscar: 'finance', pam: 'front-desk',
    angela: 'team'
  });
  // The title wins even without the card behind it (an office saved before sourceCard, or a copy).
  for (const a of core.agents) {
    assert.equal(departmentOf({ id: `${a.id}-2`, character: a.character, description: teamMemberRole(a) }), seats[a.id], `${a.id} by title alone`);
  }
});

test('a team member is called by the card\'s own name, and by the character when the card gives none', () => {
  // Value: protects=the floor says "Metin Yazarı", not "Ryan"; fails_when=teamMemberName ignores the card's name, or an older card with no name loses its character name; seam=none
  assert.deepEqual(core.agents.map((a) => teamMemberName(a)), [
    'Metin Yazarı', 'Reklam Analisti', 'Sosyal Medyacı', 'Satış Sorumlusu',
    'Müşteri Temsilcisi', 'Finans Sorumlusu', 'Yönetici Asistanı', 'KPI Analisti'
  ]);
  assert.equal(teamMemberName({ id: 'oscar', character: 'oscar', name: '  Finans Sorumlusu  ' }), 'Finans Sorumlusu', 'trimmed');
  assert.equal(teamMemberName({ id: 'oscar', character: 'oscar' }), 'Oscar');
  assert.equal(teamMemberName({ id: 'oscar', character: 'oscar', name: '   ' }), 'Oscar', 'a blank name is no name');
  assert.equal(teamMemberName({ id: 'bookkeeper', character: '' }), 'Bookkeeper', 'no character: the id');
});

test('a card may carry a name of up to 40 characters; a longer one is refused', () => {
  // Value: protects=the new optional field is checked like the rest of an imported card; fails_when=name is dropped as an unknown key, or an overlong name reaches the roster; seam=none
  const card = (extra) => ({ ...core.agents[0], ...extra });
  const named = validateAgentDefinition(card({ name: 'Metin Yazarı' }));
  assert.equal(named.ok, true, named.errors.join('; '));
  assert.equal(named.definition.name, 'Metin Yazarı');
  const at40 = validateAgentDefinition(card({ name: 'a'.repeat(40) }));
  assert.equal(at40.ok, true, at40.errors.join('; '));
  const over = validateAgentDefinition(card({ name: 'a'.repeat(41) }));
  assert.equal(over.ok, false);
  assert.ok(over.errors.some((e) => /name/.test(e)), over.errors.join('; '));
  const { name: _gone, ...bare } = core.agents[0];
  const without = validateAgentDefinition(bare);
  assert.equal(without.ok, true, without.errors.join('; '));
  assert.equal('name' in without.definition, false, 'still optional');
});

test('the hourly standup and the weekly foundations check ship switched off', () => {
  // Value: protects=a new office spends nothing until the owner turns a job on; fails_when=either job is enabled by default again, or a new office's saved jobs start with one that is on; seam=Electron stubbed
  const { OPS_STANDUP_MISSION, FOUNDATIONS_CHECK_MISSION } = loadTs('src/main/config.ts');
  assert.equal(OPS_STANDUP_MISSION.enabled, false);
  assert.equal(FOUNDATIONS_CHECK_MISSION.enabled, false);
  // A new office starts with the standup alone in its saved jobs, so with nothing on.
  assert.match(fs.readFileSync(path.join(root, 'src/main/config.ts'), 'utf8'), /\n  missions: \[OPS_STANDUP_MISSION\],\n/);
  assert.deepEqual(core.starterMissions, [], 'and the pack adds none');
});

test('Turkish and English hold the same keys, and each string the same {{blanks}}', () => {
  // Value: protects=no screen falls back to English for one line, and no Turkish line prints a raw {{name}} or loses one; fails_when=a key is added to one file only, or a translation drops or misspells a blank; seam=none
  const locale = (l) => JSON.parse(fs.readFileSync(path.join(root, `src/renderer/src/i18n/locales/${l}.json`), 'utf8'));
  const flat = (o, p = '', out = {}) => {
    for (const [k, v] of Object.entries(o)) {
      const key = p ? `${p}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, key, out);
      else out[key] = v;
    }
    return out;
  };
  const en = flat(locale('en'));
  const tr = flat(locale('tr'));
  assert.ok(Object.keys(en).length > 1000, 'sanity: the locale was read');
  assert.deepEqual(Object.keys(tr).filter((k) => !(k in en)), [], 'only in tr.json');
  assert.deepEqual(Object.keys(en).filter((k) => !(k in tr)), [], 'only in en.json');
  /**
   * Strings whose Turkish says something else on purpose, so its blanks differ.
   * Each entry needs its reason.
   */
  const REWRITTEN = new Set([
    // English names the address the office count is sent to ({{email}}); this
    // fork sends no count, and its line says so instead.
    'onboarding.business.countInfo'
  ]);
  const blanks = (v) => [...new Set((Array.isArray(v) ? v.join(' ') : String(v)).match(/\{\{\s*[^}]+?\s*\}\}/g) ?? [])].map((b) => b.replace(/\s/g, '')).sort();
  const apart = Object.keys(en).filter((k) => !REWRITTEN.has(k) && JSON.stringify(blanks(en[k])) !== JSON.stringify(blanks(tr[k])));
  assert.deepEqual(apart.map((k) => `${k}: en ${blanks(en[k]).join(' ')} | tr ${blanks(tr[k]).join(' ')}`), []);
  for (const k of REWRITTEN) assert.ok(k in tr && k in en, `${k} is still a key`);
});
