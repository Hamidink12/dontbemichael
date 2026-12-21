'use strict';

/**
 * Setup step 1: business type was already required (it blocks Next and is
 * named in the error list), but it was the one required field with no red
 * highlight and no "*". Every required field now looks required, and every
 * gap is highlighted once the owner has tried to continue.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'src/renderer/src/components/OnboardingWizard.tsx'), 'utf8');
const step1 = src.slice(src.indexOf("{step === 'business' && ("), src.indexOf("{step === 'details' && ("));

test('this fork asks no kind of business: step 1 has no tiles, and the type starts as "something else"', () => {
  // One pack in this fork, so the tile grid is gone from step 1. The business
  // type starts as "other", so it is never a gap and the industry line is asked.
  const tiles = step1.match(/<PackTile[\s\S]*?\/>/g) ?? [];
  assert.equal(tiles.length, 0, 'no pack tiles and no "something else" tile');
  assert.doesNotMatch(step1, /gapShown\('type'\)/);
  assert.match(src, /useState<string \| undefined>\(preview\?\.businessType \?\? draftSettings\.businessType \?\? OTHER_BUSINESS\)/);
  assert.match(step1, /needsIndustry=\{businessType === OTHER_BUSINESS\}/);
});

test('business name is marked required, and the business type is not asked', () => {
  // The app's required mark, a quiet word beside the label (app-style-rollout.md AS4).
  assert.match(step1, /t\('onboarding\.business\.nameLabel'\)\}\{' '\}\s*<span style=\{requiredMark\}>\{t\('companyProfile\.required'\)\}<\/span>/);
  assert.doesNotMatch(step1, /onboarding\.business\.ask/);
});
