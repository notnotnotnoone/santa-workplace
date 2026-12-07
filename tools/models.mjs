#!/usr/bin/env node
/*
 * tools/models.mjs: makes the desk's Blender models. Daniel-owned.
 *
 *   npm run models                  every tools/models/<name>.py
 *   npm run models -- mug tree      just these
 *   node tools/models.mjs --self-test
 *
 * Runs Blender headless on each model script (blender -b --factory-startup --python tools/models/<name>.py -- <glb>),
 * which builds the model with tools/models/common.py and exports a .glb. Then writes core/desk3d/models/<name>.js:
 * a classic script that registers the .glb (base64) with NOEL.desk3d.models, with its source, the source's SHA-256
 * (common.py's bytes then the script's, so the check can tell a model is stale) and the Blender version. Prints each
 * model's triangles and file size. --self-test builds one rounded_box through common.py and checks the .glb comes out.
 * Blender: the BLENDER environment variable, else the Mac app, else Daniel's portable 5.3.0. Only this tool needs
 * Blender: the generated files are committed, so the site and the check never do.
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'tools', 'models');
const OUT = path.join(ROOT, 'core', 'desk3d', 'models');
const BLENDERS = [
  '/Applications/Blender.app/Contents/MacOS/Blender',
  'C:\\projects\\tools\\blender\\blender-5.3.0-windows-x64\\blender.exe',
];
const BUDGET = { triangles: 8000, bytes: 400 * 1024 }; // per model (the check enforces both)

const rel = (p) => path.relative(ROOT, p).replaceAll('\\', '/');

/* A failure to report (without a stack trace) after cleaning up. */
class Stop extends Error {}
const quit = (message) => {
  throw new Stop(message);
};

function findBlender() {
  if (process.env.BLENDER) {
    if (!fs.existsSync(process.env.BLENDER)) quit(`BLENDER is set to ${process.env.BLENDER}, which does not exist`);
    return process.env.BLENDER;
  }
  const found = BLENDERS.find((p) => fs.existsSync(p));
  if (!found) quit(`Blender not found. Set the BLENDER environment variable to its executable (tried ${BLENDERS.join(', ')})`);
  return found;
}

/* Runs `script` in Blender, which writes a .glb to `glb`. Returns the Blender version it printed (e.g. "5.1.0"). */
function runBlender(blender, script, glb) {
  // --python-exit-code: a Python error in the script fails the run (Blender would otherwise carry on and exit 0).
  // dont_write_bytecode: importing common.py leaves no __pycache__ folder in tools/models.
  const run = spawnSync(blender, [
    '-b', '--factory-startup', '--python-exit-code', '1',
    '--python-expr', 'import sys; sys.dont_write_bytecode = True',
    '--python', script, '--', glb,
  ], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const output = `${run.stdout || ''}${run.stderr || ''}`;
  if (run.error || run.status !== 0 || !fs.existsSync(glb)) {
    quit(`Blender failed on ${rel(script)}${run.error ? `: ${run.error.message}` : ` (exit ${run.status})`}\n${output.trim()}`);
  }
  const version = /^Blender (\d+\.\d+\.\d+)/m.exec(output);
  if (!version) quit(`Blender ran ${rel(script)} but never printed its version\n${output.trim()}`);
  return version[1];
}

/* The .glb's JSON chunk, or null when the bytes are not a .glb. */
function glbJson(bytes) {
  if (bytes.length < 20 || bytes.toString('latin1', 0, 4) !== 'glTF') return null;
  return JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
}

/* Triangles drawn: each node's mesh, every primitive (indexed or not) as a triangle list. */
function triangles(json) {
  let count = 0;
  for (const node of json.nodes || []) {
    if (node.mesh === undefined) continue;
    for (const prim of json.meshes[node.mesh].primitives) {
      const accessor = json.accessors[prim.indices !== undefined ? prim.indices : prim.attributes.POSITION];
      count += accessor.count / 3;
    }
  }
  return count;
}

function sourceHash(name) {
  return crypto.createHash('sha256')
    .update(fs.readFileSync(path.join(SRC, 'common.py')))
    .update(fs.readFileSync(path.join(SRC, `${name}.py`)))
    .digest('hex');
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'noel-models-'));
const args = process.argv.slice(2);

try {
  const blender = findBlender();
  if (args.includes('--self-test')) {
    // A throwaway script that imports common.py the way a model script does, and exports one rounded box.
    const script = path.join(tmp, 'self-test.py');
    const glb = path.join(tmp, 'self-test.glb');
    fs.writeFileSync(script, [
      'import sys',
      `sys.path.insert(0, ${JSON.stringify(SRC)})`,
      'from common import *',
      'reset()',
      "bake_ao(merge_by_material([rounded_box('self-test', (0.12, 0.09, 0.06), 0.012, mat('giftRed'))]))",
      'export_glb(output_path())',
      '',
    ].join('\n'));
    const version = runBlender(blender, script, glb);
    const json = glbJson(fs.readFileSync(glb));
    if (!json) quit(`self-test: Blender ${version} wrote ${rel(glb)}, but it does not start with glTF`);
    console.log(`self-test: Blender ${version} (${blender}) built a rounded box through common.py: ${triangles(json)} triangles, a valid .glb`);
  } else {
    const all = fs.readdirSync(SRC).filter((f) => f.endsWith('.py') && f !== 'common.py').map((f) => f.slice(0, -3)).sort();
    const names = args.length ? args : all;
    const unknown = names.filter((n) => !all.includes(n));
    if (unknown.length) quit(`No model script for: ${unknown.join(', ')} (have: ${all.join(', ') || 'none'})`);
    fs.mkdirSync(OUT, { recursive: true });
    for (const name of names) {
      const script = path.join(SRC, `${name}.py`);
      const glb = path.join(tmp, `${name}.glb`);
      const version = runBlender(blender, script, glb);
      const bytes = fs.readFileSync(glb);
      const json = glbJson(bytes);
      if (!json) quit(`${rel(script)} wrote a file that is not a .glb`);
      const meta = { source: rel(script), sha256: sourceHash(name), blender: version };
      const file = path.join(OUT, `${name}.js`);
      fs.writeFileSync(file,
        `/* Generated by tools/models.mjs from ${rel(script)}. Do not edit. */\n` +
        `NOEL.desk3d.models.register(${JSON.stringify(name)}, ${JSON.stringify(bytes.toString('base64'))}, ${JSON.stringify(meta)});\n`);
      const tris = triangles(json);
      const size = fs.statSync(file).size;
      const over = [tris > BUDGET.triangles && `over ${BUDGET.triangles} triangles`, size > BUDGET.bytes && `over ${BUDGET.bytes / 1024} KB`]
        .filter(Boolean);
      console.log(`${name}: ${tris} triangles, ${(size / 1024).toFixed(1)} KB → ${rel(file)}${over.length ? `  (${over.join(', ')}!)` : ''}`);
    }
  }
} catch (err) {
  if (!(err instanceof Stop)) throw err;
  console.error(err.message);
  process.exitCode = 1;
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
