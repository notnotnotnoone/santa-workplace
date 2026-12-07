/*
 * tools/check-feel.mjs: the 3D desk's Feel passes (phase 4), run by tools/check.mjs. Daniel-owned.
 * Kept in its own file so the main check changes by one line. Each pass opens its own context, watches the page for
 * errors, polls (headless frames are slow, so it never sleeps on motion), and closes the context.
 *
 *   Hover: hovering an Object lifts it a few millimetres and inks its label, and leaving lets both go; the bare desk
 *   and the clock (a Decoration) hold nothing. Hover and keyboard focus share an Object: it stays lifted and inked
 *   while either still holds it. Under reduced motion the label still inks, but nothing lifts.
 *   Opening: a fresh desk starts dark and the lamp clicks on; the light spills out from it and the window fades in,
 *   then the veil is gone and the lights stand at their base. A click or key skips straight to the end (the click
 *   still picks), a deep link skips it, and under reduced motion it is one plain short fade with the lamp never dimmed.
 *   If the opening breaks, it ends anyway: the desk is never left dark.
 *   Roll call: after the lamp, the Objects lift and ink one after another, left to right, in about a second, then all
 *   settle; none under reduced motion.
 *   Pick up: an App's Object floats up toward the lamp as the desk dips to black, then the App opens; put down, the
 *   Object lands back on its Spot. Later pick-ups are quick, a double click opens one App, Escape or Back mid-float
 *   cancels cleanly, Enter floats it too, and under reduced motion the App just opens.
 *   Inspect feel: a Toy lifted by hover is Inspected from, and put back at, its rest height; the blur behind it grows
 *   with the lift, from nothing to 7px.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const POLL = 120000; // ms: the longest a poll waits (a live 3D world in headless Chrome draws slowly)

/* Waits for `fn` to be true in the page; resolves false (rather than throwing) on timeout. */
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: POLL }).then(() => true, () => false);

/* The desk is ready: the test Objects stand, and the opening (once there is one) has finished. */
async function ready(page) {
  await page.waitForFunction(() => NOEL.desk3d._debug.objects().some((o) => o.id === 'test-toy'), null, { timeout: 15000 });
  await until(page, () => (NOEL.desk3d._debug.opening ? NOEL.desk3d._debug.opening() === 'done' : true));
}

/*
 * Moves the mouse onto what `where` names on screen (computed in the page), then again once the head has turned toward
 * it (head-follow moves the view, and so the point), until the point holds still.
 */
async function aim(page, where) {
  let last = null;
  for (let i = 0; i < 4; i++) {
    const p = await page.evaluate(where);
    if (!p) throw new Error('nothing to aim at');
    await page.mouse.move(p.x, p.y, { steps: 4 });
    if (last && Math.hypot(p.x - last.x, p.y - last.y) < 2) return p;
    last = p;
    const f = await page.evaluate(() => NOEL.desk3d._debug.frames());
    await until(page, (n) => NOEL.desk3d._debug.frames() > n + 30, f);
  }
  return last;
}

/* After the pointer moved: give the picking a few frames to re-test, then report every Object anyone holds. */
async function heldObjects(page) {
  const f = await page.evaluate(() => NOEL.desk3d._debug.frames());
  await until(page, (n) => NOEL.desk3d._debug.frames() > n + 10, f);
  return page.evaluate(() => NOEL.desk3d._debug.objects()
    .map((o) => ({ id: o.id, s: NOEL.desk3d._debug.feel(o.id) }))
    .filter((o) => o.s && o.s.holders.length)
    .map((o) => `${o.id} (${o.s.holders.join(', ')})`));
}

/* The opening's state in the page: its phase, the veil's opacity (0 when hidden or gone) and the lights against base. */
function openingState() {
  const veil = document.querySelector('.desk3d__veil');
  const L = NOEL.desk3d.lights;
  return {
    phase: NOEL.desk3d._debug.opening(),
    veil: !veil || veil.hidden ? 0 : Number(getComputedStyle(veil).opacity),
    lamp: L.lamp.intensity, lampBase: L.base.lamp,
    atBase: ['hemisphere', 'lamp', 'fill'].every((k) => Math.abs(L[k].intensity - L.base[k]) < 1e-6),
  };
}

/* The first App in the roster that is built (it has apps/<id>/app.js), for the deep-link pass. */
function firstBuiltApp(INDEX_URL) {
  const root = path.dirname(fileURLToPath(INDEX_URL));
  const manifest = fs.readFileSync(path.join(root, 'core', 'manifest.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const slots = [...manifest.matchAll(/\{\s*id\s*:\s*'([a-z0-9-]+)'[^}]*?kind\s*:\s*'(\w+)'/g)];
  const hit = slots.find((m) => m[2] === 'app' && fs.existsSync(path.join(root, 'apps', m[1], 'app.js')));
  return hit ? hit[1] : null;
}

/* `only` (optional): run just the passes with these names (for working on one; the main check runs them all). */
export async function runFeelChecks({ browser, INDEX_URL, VIEWPORTS, OUT, watchPage, booted, fail, sleep, only }) {
  const vp = { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height };
  const want = (where) => !only || only.includes(where);

  /*
   * Opening (step 4.2): just after boot the lamp is clicking on (below its base) behind a mostly dark veil; then the
   * opening finishes with the veil gone and every light at its base.
   */
  if (want('Opening')) {
    const where = 'Opening';
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();
    const errors = await watchPage(page);
    await page.goto(INDEX_URL + '?desk=3d');
    if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
    else {
      try {
        const early = await page.evaluate(openingState);
        if (early.phase !== 'lamp') fail(where, `just after boot the opening is "${early.phase}"; expected "lamp"`);
        if (!(early.veil > 0.5)) fail(where, `just after boot the veil's opacity is ${early.veil}; expected over 0.5`);
        if (!(early.lamp < early.lampBase)) fail(where, `just after boot the lamp is at ${early.lamp} (base ${early.lampBase}); it should still be coming on`);
        // Hold the opening still at about 0.5 s for its picture (a headless screenshot takes several slow frames).
        const held = await until(page, () => {
          if (NOEL.desk3d._debug.openingTime() < 0.5) return false;
          NOEL.desk3d.opening.freeze(true);
          return true;
        });
        if (!held) fail(where, 'the opening never reached 0.5 s');
        await page.screenshot({ path: path.join(OUT, 'feel-opening-early.png') });
        await page.evaluate(() => NOEL.desk3d.opening.freeze(false));
        const done = await until(page, () => NOEL.desk3d._debug.opening() === 'done');
        const end = await page.evaluate(openingState);
        if (!done) fail(where, `the opening never finished (${JSON.stringify(end)})`);
        else {
          if (end.veil !== 0) fail(where, `the veil is still showing (opacity ${end.veil}) after the opening`);
          if (!end.atBase) fail(where, `the lights are not at their base after the opening (${JSON.stringify(await page.evaluate(() => NOEL.desk3d.lights))})`);
          await page.screenshot({ path: path.join(OUT, 'feel-opening-done.png') });
        }
      } catch (err) {
        fail(where, `${String(err && err.message).split('\n')[0]}`);
      }
    }
    errors.splice(0).forEach((e) => fail(where, e));
    await context.close();
  }

  /* Click skips and picks: a click on the test Toy during the opening ends the opening at once and Inspects the Toy. */
  if (want('Opening click skips and picks')) {
    const where = 'Opening click skips and picks';
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();
    const errors = await watchPage(page);
    await page.goto(INDEX_URL + '?desk=3d&test=1');
    try {
      await page.waitForFunction(() => window.NOEL && NOEL.desk3d && NOEL.desk3d._debug.screenPoint('test-toy'), null, { timeout: 15000 });
      const p = await page.evaluate(() => (NOEL.desk3d._debug.opening() !== 'done' ? NOEL.desk3d._debug.screenPoint('test-toy') : null));
      if (!p) fail(where, 'the opening was already done when the test Toy stood (nothing left to skip)');
      else {
        // The phase on the first frame after the press (the press itself is what skips).
        await page.evaluate(() => {
          window.__phaseAfterPress = null;
          addEventListener('pointerdown', () => requestAnimationFrame(() => { window.__phaseAfterPress = NOEL.desk3d._debug.opening(); }), { capture: true, once: true });
        });
        await page.mouse.click(p.x, p.y);
        await until(page, () => window.__phaseAfterPress !== null);
        const phase = await page.evaluate(() => window.__phaseAfterPress);
        if (phase !== 'done') fail(where, `one frame after the click the opening was "${phase}"; expected "done"`);
        if (!(await until(page, () => NOEL.desk3d._debug.inspect().open))) fail(where, 'the click that skipped the opening did not Inspect the test Toy');
      }
    } catch (err) {
      fail(where, `${String(err && err.message).split('\n')[0]}`);
    }
    errors.splice(0).forEach((e) => fail(where, e));
    await context.close();
  }

  /* Deep link skips: #app=<first built App> opens the App with the opening already over. */
  if (want('Opening deep link skips')) {
    const where = 'Opening deep link skips';
    const id = firstBuiltApp(INDEX_URL);
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();
    const errors = await watchPage(page);
    if (!id) fail(where, 'no built App in the roster to deep-link to');
    else {
      await page.goto(INDEX_URL + '?desk=3d#app=' + id);
      if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
      else {
        try {
          const s = await page.evaluate((i) => ({ phase: NOEL.desk3d._debug.opening(), open: NOEL.isRunning(i) }), id);
          if (s.phase !== 'done') fail(where, `the opening is "${s.phase}" right after a deep-link boot; expected "done"`);
          if (!s.open) fail(where, `#app=${id} did not open the App`);
        } catch (err) {
          fail(where, `${String(err && err.message).split('\n')[0]}`);
        }
      }
    }
    errors.splice(0).forEach((e) => fail(where, e));
    await context.close();
  }

  /*
   * A failing opening never leaves the desk dark: with GSAP's timeline broken (check-only sabotage, injected before the
   * page's scripts run), the opening logs the error and ends, the veil gone and every light at its base.
   */
  if (want('Opening failure')) {
    const where = 'Opening failure';
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();
    const errors = await watchPage(page);
    await page.addInitScript(() => {
      addEventListener('DOMContentLoaded', () => { gsap.timeline = () => { throw new Error('check: timeline broken on purpose'); }; });
    });
    await page.goto(INDEX_URL + '?desk=3d');
    if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
    else {
      try {
        const done = await until(page, () => NOEL.desk3d._debug.opening() === 'done');
        const s = await page.evaluate(openingState);
        if (!done) fail(where, `with its timeline broken the opening never ended (${JSON.stringify(s)})`);
        else {
          if (s.veil !== 0) fail(where, `with its timeline broken the veil stayed (opacity ${s.veil}): the desk is dark`);
          if (!s.atBase) fail(where, 'with its timeline broken the lights were left below their base');
        }
      } catch (err) {
        fail(where, `${String(err && err.message).split('\n')[0]}`);
      }
    }
    // The opening's own report of the sabotage is expected; anything else is not.
    errors.filter((e) => !e.startsWith('[NOEL] the opening failed')).forEach((e) => fail(where, e));
    await context.close();
  }

  /* Reduced motion: the opening is one plain fade, done within 0.6 s of boot, and the lamp is never below its base. */
  if (want('Opening reduced motion')) {
    const where = 'Opening reduced motion';
    const context = await browser.newContext({ viewport: vp, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = await watchPage(page);
    // Watches the lamp every frame from the moment the lights exist: the lowest it went, against its base.
    await page.addInitScript(() => {
      window.__lampLow = null;
      const watch = () => {
        const L = window.NOEL && NOEL.desk3d && NOEL.desk3d.lights;
        if (L) {
          const r = L.lamp.intensity / L.base.lamp;
          if (window.__lampLow === null || r < window.__lampLow) window.__lampLow = r;
          // And whether any Object ever took part in a roll call (there is none under reduced motion).
          NOEL.desk3d._debug.objects().forEach((o) => {
            const f = NOEL.desk3d._debug.feel(o.id);
            if (f && f.holders.includes('roll')) window.__rolled = o.id;
          });
        }
        requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    });
    await page.goto(INDEX_URL + '?desk=3d');
    if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
    else {
      try {
        const done = await page.waitForFunction(() => NOEL.desk3d._debug.opening() === 'done', null, { timeout: 600 }).then(() => true, () => false);
        const s = await page.evaluate(openingState);
        if (!done) fail(where, `under reduced motion the opening was not done within 0.6 s (${JSON.stringify(s)})`);
        else if (s.veil !== 0) fail(where, `under reduced motion the veil is still showing (opacity ${s.veil}) after the opening`);
        const low = await page.evaluate(() => window.__lampLow);
        if (low === null || low < 1 - 1e-6) fail(where, `under reduced motion the lamp went down to ${low === null ? 'nothing (never seen)' : `${Math.round(low * 100)}%`} of its base; it should never dim`);
        const f = await page.evaluate(() => NOEL.desk3d._debug.frames());
        await until(page, (n) => NOEL.desk3d._debug.frames() > n + 20, f);
        const rolled = await page.evaluate(() => window.__rolled || null);
        if (rolled) fail(where, `under reduced motion ${rolled} took part in a roll call; there should be none`);
      } catch (err) {
        fail(where, `${String(err && err.message).split('\n')[0]}`);
      }
    }
    errors.splice(0).forEach((e) => fail(where, e));
    await context.close();
  }

  /*
   * Roll call (step 4.3): after the lamp, every Object lifts and inks in turn, left to right as the Seat sees them at
   * rest, the whole roll taking about a second (on the opening's own clock, which a slow headless frame can't rush),
   * and then they all settle back to rest. Watched every frame from inside the page, from before the desk boots.
   */
  if (want('Roll call')) {
    const where = 'Roll call';
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();
    const errors = await watchPage(page);
    await page.addInitScript(() => {
      const r = window.__roll = { order: [], joined: {}, last: null, sawRoll: false, done: false };
      const tick = () => {
        const D = window.NOEL && NOEL.desk3d;
        if (D && D.feel && D.opening && D._debug) {
          const phase = D._debug.opening();
          const t = D.opening.time();
          if (phase === 'roll') { r.sawRoll = true; if (t !== null) r.last = t; }
          D._debug.objects().forEach((o) => {
            const f = D._debug.feel(o.id);
            if (f && f.holders.includes('roll') && !(o.id in r.joined)) { r.joined[o.id] = t; r.order.push(o.id); }
          });
          if (r.sawRoll && phase === 'done') { r.done = true; return; }
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.goto(INDEX_URL + '?desk=3d&test=1');
    if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
    else {
      try {
        await ready(page);
        const r = await page.evaluate(() => window.__roll);
        if (!r.sawRoll) fail(where, 'the opening never had a roll call (its phase was never "roll")');
        else {
          const expected = await page.evaluate(() => NOEL.desk3d._debug.objects()
            .map((o) => ({ id: o.id, x: NOEL.desk3d._debug.screenPoint(o.id, true).x }))
            .sort((a, b) => a.x - b.x).map((o) => o.id));
          if (JSON.stringify(r.order) !== JSON.stringify(expected)) fail(where, `the Objects joined the roll as ${r.order.join(', ')}; left to right they are ${expected.join(', ')}`);
          const first = Math.min(...Object.values(r.joined));
          const lasted = r.last - first;
          if (!(lasted >= 0.8 && lasted <= 1.4)) fail(where, `the roll call lasted ${lasted.toFixed(2)} s; expected 0.8-1.4 s`);
          const settled = await until(page, () => NOEL.desk3d._debug.objects().every((o) => NOEL.desk3d._debug.feel(o.id).lift < 0.05));
          if (!settled) fail(where, `after the roll call some Objects stayed lifted (${JSON.stringify(await page.evaluate(() => NOEL.desk3d._debug.objects().map((o) => [o.id, NOEL.desk3d._debug.feel(o.id).lift])))})`);
        }
      } catch (err) {
        fail(where, `${String(err && err.message).split('\n')[0]}`);
      }
    }
    errors.splice(0).forEach((e) => fail(where, e));
    await context.close();
  }

  /*
   * Pick up (step 4.4): clicking the test App floats its Object up toward the lamp and dips the desk to black, then the
   * App opens; Escape puts it down, the Object landing back exactly on its Spot; the next pick-up is the quick one.
   * A double click opens one App; Escape or Back while it floats cancels it (no App, the Object on its Spot, no black);
   * Enter on the focused Object floats it the same way. All on one page, as a boot is slow.
   */
  if (want('Pick up')) {
    const where = 'Pick up';
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();
    const errors = await watchPage(page);
    await page.goto(INDEX_URL + '?desk=3d&test=1');
    if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
    else {
      try {
        await ready(page);
        const pick = () => page.evaluate(() => NOEL.desk3d._debug.pickup());
        const bare = () => NOEL.desk3d._debug.screenOf(-0.2, 0.75, 0.12); // bare desk between the front Objects
        // Where test-app stands, and how far it is from there now (mm, rad), measured off any hover.
        await aim(page, bare);
        await until(page, () => NOEL.desk3d._debug.feel('test-app').lift < 0.01);
        const rest = await page.evaluate(() => {
          const g = NOEL.desk3d._debug.group('test-app');
          const p = g.getWorldPosition(new THREE.Vector3());
          return { x: p.x, y: p.y, z: p.z, r: g.rotation.y };
        });
        const offSpot = () => page.evaluate((r) => {
          const g = NOEL.desk3d._debug.group('test-app');
          const p = g.getWorldPosition(new THREE.Vector3());
          return { mm: Math.hypot(p.x - r.x, p.y - r.y, p.z - r.z) * 1000, rad: Math.abs(g.rotation.y - r.r), onDesk: g.parent.isScene === true };
        }, rest);
        const clickApp = async () => {
          const p = await page.evaluate(() => NOEL.desk3d._debug.screenPoint('test-app'));
          await page.mouse.click(p.x, p.y);
        };
        // Records every pick-up phase seen, frame by frame, from now on.
        const watchPhases = () => page.evaluate(() => {
          const seen = window.__pickPhases = [];
          const tick = () => {
            const ph = NOEL.desk3d._debug.pickup().phase;
            if (seen[seen.length - 1] !== ph) seen.push(ph);
            if (seen.length < 50) requestAnimationFrame(tick);
          };
          tick();
        });
        const putDown = async (label) => {
          // Off the Object, so no hover lifts it once it is back. A plain move: the desk is not drawing behind the App.
          const b = await page.evaluate(bare);
          await page.mouse.move(b.x, b.y, { steps: 4 });
          await watchPhases();
          await page.keyboard.press('Escape');
          const idle = await until(page, () => !NOEL.isRunning('test-app') && NOEL.desk3d._debug.pickup().phase === 'idle');
          const phases = await page.evaluate(() => window.__pickPhases);
          if (!idle) fail(where, `${label}: Escape did not put the test App down and land its Object (${JSON.stringify(await pick())})`);
          else if (!phases.includes('landing')) fail(where, `${label}: putting the test App down never landed its Object (phases ${phases.join(' > ')})`);
        };
        const atSpot = async (label) => {
          const o = await offSpot();
          if (!o.onDesk) fail(where, `${label}: the test App's Object is not back on the desk`);
          if (!(o.mm <= 1)) fail(where, `${label}: the test App's Object is ${o.mm.toFixed(2)} mm off its Spot`);
          if (!(o.rad <= 0.01)) fail(where, `${label}: the test App's Object is turned ${o.rad.toFixed(3)} rad off its Spot`);
        };

        // The first pick-up floats, then opens; a picture half way.
        await clickApp();
        const mid = await until(page, () => {
          const s = NOEL.desk3d._debug.pickup();
          if (s.phase !== 'lifting' || s.progress < 0.45) return false;
          NOEL.desk3d.pickup.freeze(true);
          return true;
        });
        if (!mid) fail(where, `clicking the test App never floated it (${JSON.stringify(await pick())})`);
        else {
          const s = await pick();
          if (s.id !== 'test-app' || s.quick) fail(where, `the first pick-up should be the test App's full one (${JSON.stringify(s)})`);
          const o = await offSpot();
          if (!(o.mm > 20)) fail(where, `half way through the pick-up the test App's Object has moved only ${o.mm.toFixed(1)} mm`);
          await page.screenshot({ path: path.join(OUT, 'feel-pickup-mid.png') });
          await page.evaluate(() => NOEL.desk3d.pickup.freeze(false));
        }
        if (!(await until(page, () => NOEL.isRunning('test-app')))) fail(where, 'the pick-up never opened the test App');
        else {
          await putDown('first pick-up');
          await atSpot('after Put down');
        }

        // The second pick-up is the quick one.
        await clickApp();
        if (!(await until(page, () => NOEL.desk3d._debug.pickup().phase === 'lifting'))) fail(where, 'the second click on the test App did not float it');
        else if (!(await pick()).quick) fail(where, 'the second pick-up of the visit is not the quick one');
        await until(page, () => NOEL.isRunning('test-app'));
        await putDown('second pick-up');

        // Double click picks once: two clicks 50 ms apart open exactly one App.
        await page.evaluate(() => { window.__opened = 0; NOEL.events.on('app:opened', () => { window.__opened++; }); });
        const p = await page.evaluate(() => NOEL.desk3d._debug.screenPoint('test-app'));
        await page.mouse.click(p.x, p.y);
        await sleep(50);
        await page.mouse.click(p.x, p.y);
        await until(page, () => NOEL.isRunning('test-app'));
        const f = await page.evaluate(() => NOEL.desk3d._debug.frames());
        await until(page, (n) => NOEL.desk3d._debug.frames() > n + 5 || !NOEL.desk3d._debug.running(), f);
        const opened = await page.evaluate(() => window.__opened);
        if (opened !== 1) fail(where, `a double click on the test App opened it ${opened} times; expected once`);
        if (await page.evaluate(() => NOEL.isRunning('test-app'))) await putDown('double click');

        // Escape, then Back, while it floats: no App, the Object on its Spot, no black, no history left behind.
        for (const how of ['Escape', 'Back']) {
          const label = `${how} mid pick-up`;
          await clickApp();
          const floating = await until(page, () => {
            if (NOEL.desk3d._debug.pickup().phase !== 'lifting') return false;
            NOEL.desk3d.pickup.freeze(true); // so the cancel lands while it floats
            return true;
          });
          if (!floating) { fail(where, `${label}: the click did not float the test App`); continue; }
          await aim(page, bare);
          if (how === 'Escape') await page.keyboard.press('Escape');
          else await page.goBack();
          await page.evaluate(() => NOEL.desk3d.pickup.freeze(false));
          const back = await until(page, () => NOEL.desk3d._debug.pickup().phase === 'idle');
          const s = await page.evaluate(() => {
            const dip = document.querySelector('.desk3d__dip');
            return { open: NOEL.isRunning('test-app'), dip: !dip || dip.hidden ? 0 : Number(getComputedStyle(dip).opacity), hash: location.hash };
          });
          if (!back) fail(where, `${label}: the pick-up did not stop (${JSON.stringify(await pick())})`);
          if (s.open) fail(where, `${label}: the test App opened anyway`);
          if (s.dip !== 0) fail(where, `${label}: the desk stayed dipped (opacity ${s.dip})`);
          await until(page, () => location.hash === '');
          if ((await page.evaluate(() => location.hash)) !== '') fail(where, `${label}: the App's history entry was left behind (${await page.evaluate(() => location.hash)})`);
          if (!page.url().startsWith(INDEX_URL)) { fail(where, `${label}: left the desk`); break; }
          await atSpot(label);
        }

        // Enter on the focused test App floats it the same way.
        const order = await page.evaluate(() => NOEL.desk3d.keyboard.order());
        for (let i = 0; i < order.length && (await page.evaluate(() => NOEL.desk3d.keyboard.focused())) !== 'test-app'; i++) await page.keyboard.press('Tab');
        if ((await page.evaluate(() => NOEL.desk3d.keyboard.focused())) !== 'test-app') fail(where, 'Tab never reached the test App');
        else {
          await watchPhases();
          await page.keyboard.press('Enter');
          await until(page, () => NOEL.isRunning('test-app'));
          const phases = await page.evaluate(() => window.__pickPhases);
          if (!phases.includes('lifting')) fail(where, `Enter on the focused test App opened it without the float (phases ${phases.join(' > ')})`);
          if (await page.evaluate(() => NOEL.isRunning('test-app'))) await putDown('Enter');
        }
      } catch (err) {
        fail(where, `${String(err && err.message).split('\n')[0]}`);
      }
    }
    errors.splice(0).forEach((e) => fail(where, e));
    await context.close();
  }

  /* Pick up under reduced motion: the App opens straight away; nothing floats. */
  if (want('Pick up reduced motion')) {
    const where = 'Pick up reduced motion';
    const context = await browser.newContext({ viewport: vp, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = await watchPage(page);
    await page.goto(INDEX_URL + '?desk=3d&test=1');
    if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
    else {
      try {
        await ready(page);
        await page.evaluate(() => {
          const seen = window.__pickPhases = [];
          const tick = () => {
            const ph = NOEL.desk3d._debug.pickup().phase;
            if (seen[seen.length - 1] !== ph) seen.push(ph);
            if (!NOEL.isRunning('test-app')) requestAnimationFrame(tick);
          };
          tick();
        });
        const p = await page.evaluate(() => NOEL.desk3d._debug.screenPoint('test-app'));
        await page.mouse.click(p.x, p.y);
        if (!(await until(page, () => NOEL.isRunning('test-app')))) fail(where, 'clicking the test App under reduced motion did not open it');
        const phases = await page.evaluate(() => window.__pickPhases);
        if (phases.some((ph) => ph !== 'idle')) fail(where, `under reduced motion the pick-up went ${phases.join(' > ')}; it should open the App straight away`);
      } catch (err) {
        fail(where, `${String(err && err.message).split('\n')[0]}`);
      }
    }
    errors.splice(0).forEach((e) => fail(where, e));
    await context.close();
  }

  /*
   * Inspect polish (step 4.5): a Toy lifted by hover goes into Inspect from its rest height and comes back at rest
   * (not lifted forever), and the blur behind it grows with the lift, from nothing to its full 7px.
   */
  if (want('Inspect feel')) {
    const where = 'Inspect feel';
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();
    const errors = await watchPage(page);
    await page.goto(INDEX_URL + '?desk=3d&test=1');
    if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
    else {
      try {
        await ready(page);
        const restY = await page.evaluate(() => NOEL.desk3d._debug.group('test-toy').getWorldPosition(new THREE.Vector3()).y);

        // Inspect after hover: hovered (lifted), clicked, put down: it stands at rest the moment it is back.
        await aim(page, () => NOEL.desk3d._debug.screenPoint('test-toy'));
        if (!(await until(page, () => NOEL.desk3d._debug.feel('test-toy').lift > 0.9))) fail(where, 'hovering the test Toy did not lift it');
        const p = await page.evaluate(() => NOEL.desk3d._debug.screenPoint('test-toy'));
        await page.mouse.click(p.x, p.y);
        if (!(await until(page, () => NOEL.desk3d._debug.inspect().settled))) fail(where, 'clicking the hovered test Toy did not Inspect it');
        else {
          // Watched every frame from the Escape on: the first frame the Object is back on the desk.
          await page.evaluate(() => {
            window.__back = null;
            const tick = () => {
              if (NOEL.desk3d._debug.inspect().deskShown) {
                window.__back = {
                  y: NOEL.desk3d._debug.group('test-toy').getWorldPosition(new THREE.Vector3()).y,
                  lift: NOEL.desk3d._debug.feel('test-toy').lift
                };
              } else requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          });
          await page.keyboard.press('Escape');
          if (!(await until(page, () => window.__back !== null))) fail(where, 'Escape did not put the test Toy back on the desk');
          else {
            const back = await page.evaluate(() => window.__back);
            if (Math.abs(back.y - restY) > 0.0005) fail(where, `the test Toy came back from Inspect ${((back.y - restY) * 1000).toFixed(2)} mm off its rest height`);
            if (!(back.lift < 0.05)) fail(where, `the test Toy came back from Inspect still lifted (lift ${back.lift.toFixed(3)})`);
          }
        }

        // Inspect blur grows: next to nothing as the lift starts, the full 7px once it has arrived.
        await aim(page, () => NOEL.desk3d._debug.screenOf(-0.2, 0.75, 0.12));
        const first = await page.evaluate(() => {
          NOEL.desk3d.inspect.open('test-toy');
          return parseFloat(getComputedStyle(document.querySelector('.inspect')).getPropertyValue('--inspect-blur'));
        });
        await until(page, () => NOEL.desk3d._debug.inspect().settled);
        const last = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.inspect')).getPropertyValue('--inspect-blur')));
        if (!(first < 3)) fail(where, `as the lift starts the blur is ${first}px; expected under 3px`);
        if (last !== 7) fail(where, `once the test Toy has arrived the blur is ${last}px; expected 7px`);
        await page.keyboard.press('Escape');
      } catch (err) {
        fail(where, `${String(err && err.message).split('\n')[0]}`);
      }
    }
    errors.splice(0).forEach((e) => fail(where, e));
    await context.close();
  }

  /*
   * Hover (step 4.1): the test Toy lifts 5-8 mm and its label inks while hovered, and lets go when the mouse leaves.
   * The bare desk and the clock hold nothing. Hover and keyboard focus share the Object.
   */
  if (want('Hover')) {
    const where = 'Hover';
    const context = await browser.newContext({ viewport: vp });
    const page = await context.newPage();
    const errors = await watchPage(page);
    await page.goto(INDEX_URL + '?desk=3d&test=1');
    if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
    else {
      try {
        await ready(page);
        const feel = (id) => page.evaluate((i) => NOEL.desk3d._debug.feel(i), id);
        const worldY = () => page.evaluate(() => NOEL.desk3d._debug.group('test-toy').getWorldPosition(new THREE.Vector3()).y);
        const restY = await worldY();

        // Hover the test Toy: it lifts and inks.
        await aim(page, () => NOEL.desk3d._debug.screenPoint('test-toy'));
        const up = await until(page, () => { const s = NOEL.desk3d._debug.feel('test-toy'); return s.lift > 0.9 && s.ink > 0.9; });
        let s = await feel('test-toy');
        if (!up) fail(where, `hovering the test Toy did not lift and ink it (${JSON.stringify(s)})`);
        else {
          await until(page, () => Math.abs(NOEL.desk3d._debug.feel('test-toy').lift - 1) < 0.02); // the overshoot has settled
          const rose = (await worldY()) - restY;
          if (!(rose >= 0.005 && rose <= 0.008)) fail(where, `the hovered test Toy rose ${(rose * 1000).toFixed(2)} mm; expected 5-8 mm`);
          await page.screenshot({ path: path.join(OUT, 'feel-hover.png') });
        }

        // Move away: both let go.
        await aim(page, () => NOEL.desk3d._debug.screenOf(-0.2, 0.75, 0.12)); // bare desk between the front Objects
        const down = await until(page, () => { const s = NOEL.desk3d._debug.feel('test-toy'); return s.lift < 0.05 && s.ink < 0.05; });
        s = await feel('test-toy');
        if (!down) fail(where, `the test Toy did not settle back when the mouse left it (${JSON.stringify(s)})`);
        const yBack = (await worldY()) - restY;
        if (Math.abs(yBack) > 0.0005) fail(where, `the test Toy came back ${(yBack * 1000).toFixed(2)} mm off its Spot`);

        // The bare desk holds nothing; neither does the clock (Decorations never react).
        let held = await heldObjects(page);
        if (held.length) fail(where, `hovering the bare desk holds ${held.join(', ')}`);
        await aim(page, () => NOEL.desk3d._debug.clockPoint());
        held = await heldObjects(page);
        if (held.length) fail(where, `hovering the clock holds ${held.join(', ')}; Decorations never react`);

        // Hover and focus share: focus the test Toy, hover it, move away; focus still holds it inked.
        await aim(page, () => NOEL.desk3d._debug.screenOf(-0.2, 0.75, 0.12));
        const order = await page.evaluate(() => NOEL.desk3d.keyboard.order());
        for (let i = 0; i < order.length && (await page.evaluate(() => NOEL.desk3d.keyboard.focused())) !== 'test-toy'; i++) await page.keyboard.press('Tab');
        if ((await page.evaluate(() => NOEL.desk3d.keyboard.focused())) !== 'test-toy') fail(where, 'Tab never reached the test Toy');
        else {
          await aim(page, () => NOEL.desk3d._debug.screenPoint('test-toy'));
          const both = await until(page, () => NOEL.desk3d._debug.feel('test-toy').holders.length === 2);
          if (!both) fail(where, `hovering the focused test Toy should hold it twice (${JSON.stringify(await feel('test-toy'))})`);
          await aim(page, () => NOEL.desk3d._debug.screenOf(-0.2, 0.75, 0.12));
          await until(page, () => NOEL.desk3d._debug.feel('test-toy').holders.length < 2);
          s = await feel('test-toy');
          if (JSON.stringify(s.holders) !== '["focus"]' || !(s.ink > 0.9)) fail(where, `after the mouse left the focused test Toy, focus should still hold it inked (${JSON.stringify(s)})`);
          if (!(await page.evaluate(() => NOEL.desk3d.keyboard.labelInked()))) fail(where, 'keyboard.labelInked() is false while the focused label is inked');
          await page.keyboard.press('Escape');
          s = await feel('test-toy');
          if (s.holders.length) fail(where, `Escape cleared the focus but the test Toy is still held by ${s.holders.join(', ')}`);
          if (!(await until(page, () => NOEL.desk3d._debug.feel('test-toy').ink < 0.05))) fail(where, 'the label did not go back to pencil after Escape');
        }

        // rest() while Inspect has the Object off the desk: put down, it stands at its rest height, not lifted.
        await aim(page, () => NOEL.desk3d._debug.screenPoint('test-toy'));
        if (!(await until(page, () => NOEL.desk3d._debug.feel('test-toy').lift > 0.9))) fail(where, 'the test Toy did not lift before Inspect');
        const p = await page.evaluate(() => NOEL.desk3d._debug.screenPoint('test-toy'));
        await page.mouse.click(p.x, p.y);
        if (!(await until(page, () => NOEL.desk3d._debug.inspect().settled))) fail(where, 'clicking the hovered test Toy did not Inspect it');
        else {
          await page.evaluate(() => NOEL.desk3d.feel.rest('test-toy'));
          await page.keyboard.press('Escape');
          await until(page, () => !NOEL.desk3d._debug.inspect().open && NOEL.desk3d._debug.inspect().deskShown);
          const landed = await until(page, (y) => Math.abs(NOEL.desk3d._debug.group('test-toy').getWorldPosition(new THREE.Vector3()).y - y) < 0.0005, restY);
          if (!landed) fail(where, `after rest() during Inspect, the test Toy was put down ${(((await worldY()) - restY) * 1000).toFixed(2)} mm off its Spot`);
        }
      } catch (err) {
        fail(where, `${String(err && err.message).split('\n')[0]}`);
      }
    }
    errors.splice(0).forEach((e) => fail(where, e));
    await context.close();
  }

  /* Hover under reduced motion: the label inks, nothing lifts. */
  if (want('Hover reduced motion')) {
    const where = 'Hover reduced motion';
    const context = await browser.newContext({ viewport: vp, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = await watchPage(page);
    await page.goto(INDEX_URL + '?desk=3d&test=1');
    if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
    else {
      try {
        await ready(page);
        await aim(page, () => NOEL.desk3d._debug.screenPoint('test-toy'));
        const inked = await until(page, () => NOEL.desk3d._debug.feel('test-toy').ink > 0.9);
        const s = await page.evaluate(() => NOEL.desk3d._debug.feel('test-toy'));
        if (!inked) fail(where, `hovering the test Toy under reduced motion did not ink its label (${JSON.stringify(s)})`);
        if (s.lift !== 0) fail(where, `the test Toy lifted (${s.lift.toFixed(3)}) under reduced motion`);
      } catch (err) {
        fail(where, `${String(err && err.message).split('\n')[0]}`);
      }
    }
    errors.splice(0).forEach((e) => fail(where, e));
    await context.close();
  }
}
