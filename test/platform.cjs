'use strict';

/**
 * Platform scoped tests (owner, 2026-10-09): a test runs only on the platforms
 * its behaviour exists on. A test that asserts Mac or POSIX behaviour (POSIX
 * paths, symlink semantics, shell scripts, Unix sockets, case rules, Mac only
 * features) is skipped on Windows, and a Windows only test is skipped elsewhere.
 *
 *   const { posixOnly } = require('./platform.cjs');
 *   test('name', posixOnly('a Unix socket path'), () => { ... });
 *
 * Every skip states its reason. Never skip a whole file that also holds
 * portable tests, and never skip a test to hide a real Windows bug: fix the
 * product, or leave the test failing and report it. A test that fails only
 * because of a test side assumption (CRLF, path separators, a POSIX literal
 * path, a short 8.3 temp path) is made portable, not skipped.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const onWindows = process.platform === 'win32';

/** Whether this account may make symbolic links. A normal Windows account may
 *  not (it takes Developer Mode or an administrator); CI's may. */
const canLink = (() => {
  if (!onWindows) return true;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'md-can-link-'));
  try { fs.symlinkSync(path.join(dir, 'a'), path.join(dir, 'b')); return true; } catch { return false; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})();

/** Runs on macOS and Linux; skipped on Windows. */
const posixOnly = (reason) => ({ skip: onWindows && `POSIX only: ${reason}` });

/** Runs on Windows; skipped on macOS and Linux. */
const windowsOnly = (reason) => ({ skip: !onWindows && `Windows only: ${reason}` });

/** Runs wherever symbolic links can be made, Windows included; skipped on a
 *  Windows account without the right to make them. */
const needsLinks = { skip: !canLink && 'this Windows account may not make symbolic links (turn on Developer Mode to run it)' };

/** Runs on macOS; skipped on Windows and Linux. */
const macOnly = (reason) => ({ skip: process.platform !== 'darwin' && `macOS only: ${reason}` });

module.exports = { onWindows, canLink, posixOnly, windowsOnly, macOnly, needsLinks };
