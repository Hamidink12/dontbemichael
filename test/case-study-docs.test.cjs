'use strict';

// The privacy docs name the case study's send and its logo read
// (docs/designs/case-study.md, 0A and Behavior changes): both are things the
// app does on the internet, so TELEMETRY.md and the README must say so.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('TELEMETRY.md and the README disclose the case study send and the logo read', () => {
  const tel = read('TELEMETRY.md');
  assert.match(tel, /## Case studies you send us/);
  assert.match(tel, /Nothing leaves unless you press Send/);
  assert.match(tel, /hello@dontbemichael\.com/);
  assert.match(tel, /Your logo is read from your own website/);
  // This fork ships with the case study switched off (SHOW_CASE_STUDY), so its
  // Turkish README does not list the send or the logo read. The original README
  // (README.upstream.md) keeps the disclosure. If the switch is turned on, the
  // Turkish README has to say both again.
  assert.equal(require('./load-ts.cjs')('src/shared/buildFeatures.ts').SHOW_CASE_STUDY, false);
  const upstream = read('README.upstream.md');
  assert.match(upstream, /reads your logo from your own website/);
  assert.match(upstream, /A case study, only if you send it/);
  assert.match(upstream, /TELEMETRY\.md#case-studies-you-send-us/);
});
