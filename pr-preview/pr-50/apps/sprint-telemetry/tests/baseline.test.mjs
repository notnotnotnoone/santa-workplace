/*
 * apps/sprint-telemetry/tests/baseline.test.mjs
 * The real ChatGPT Free page (issue #40) that Act 0 shows in a sandboxed iframe: verbatim, minus the one web-font line.
 * Run: node --test 'apps/sprint-telemetry/tests/*.test.mjs'
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClassic } from './load.mjs';

const { STX } = loadClassic(['baseline.js']);
const B = STX.BASELINE;

test('the prompt is Daniel\'s exact words, typo kept', () => {
  assert.equal(B.prompt, 'gimme a html christmas website, dont ask qeustions.');
});

test('the page is a whole HTML document', () => {
  assert.equal(typeof B.html, 'string');
  assert.ok(B.html.trim().startsWith('<!DOCTYPE html>'));
  assert.ok(B.html.trim().endsWith('</html>'));
});

test('the page is the real ChatGPT output', () => {
  assert.ok(B.html.includes('Let it be<br><em>Christmas.</em>'));
  assert.ok(B.html.includes('<title>North Pole — Christmas, Delivered</title>'));
  assert.ok(B.html.includes('setInterval(tick,1000);'));
});

test('the page never reaches the network', () => {
  assert.ok(!B.html.includes('googleapis'));
  assert.ok(!B.html.includes('@import'));
  assert.ok(!B.html.includes('http://'));
  assert.ok(!B.html.includes('https://'));
});

test('only the @import line was removed: 58 of the 59 original lines remain', () => {
  assert.equal(B.html.split('\n').length, 58);
  assert.ok(B.html.includes('<style>\n:root{--pine:#10251f;'));
});
