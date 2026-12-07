/*
 * tools/check-sound.mjs: the 3D desk's sound passes (phase 5). Daniel-owned. Called once from tools/check.mjs.
 *
 * Room tone: silent and context-free until the first key or click; then the room tone fades in. Picking up an App
 * fades the desk's sound out over half a second; putting it down brings it back.
 * No tone under an App: when the first gesture lands on an App (a #app deep link), the room tone stays silent until
 * the App is put down.
 * Desk sounds: a hover inks with a scratch, Inspect lifts with a whoosh and lands with a thump; a fast sweep across
 * every Object never has more than one desk sound playing.
 *
 * Sound is timed by the audio clock, and the headless browser can be very slow: poll with long limits, never sleep.
 */
export async function runSoundChecks({ browser, INDEX_URL, VIEWPORTS, OUT, watchPage, booted, fail, sleep, firstApp }) {
  await boomboxPass({ browser, INDEX_URL, VIEWPORTS, OUT, watchPage, fail, sleep });
  const SOUND_ROOM = 0.09; // SOUND.room in core/desk3d/sound.js

  async function pass(where, url, body) {
    const context = await browser.newContext({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height } });
    const page = await context.newPage();
    const errors = await watchPage(page);
    await page.goto(INDEX_URL + url, { waitUntil: 'domcontentloaded', timeout: 120000 }); // booted() is the real gate
    if (!(await booted(page))) fail(where, 'never finished booting (is-booted not set within 15s)');
    else {
      const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 120000 }).then(() => true, () => false);
      try {
        await body(page, until);
      } catch (err) {
        fail(where, `${String(err && err.message).split('\n')[0]}`);
      }
    }
    errors.splice(0).forEach((e) => fail(where, e));
    await context.close();
  }

  const snd = (page) => page.evaluate(() => {
    const s = NOEL.desk3d._debug.sound ? NOEL.desk3d._debug.sound() : null;
    const b = NOEL.desk3d.sound && NOEL.desk3d.sound.buses();
    return { s, desk: b ? b.desk.gain.value : null, ctx: NOEL.audio.master ? NOEL.audio.context().state : null };
  });

  await pass('Room tone', '?desk=3d', async (page, until) => {
    const before = await page.evaluate(() => ({
      sound: NOEL.desk3d._debug.sound ? NOEL.desk3d._debug.sound() : null,
      master: NOEL.audio.master
    }));
    if (!before.sound) { fail('Room tone', 'NOEL.desk3d._debug.sound is missing'); return; }
    if (before.sound.started !== false) fail('Room tone', 'sound started before any key or click');
    if (before.master !== null) fail('Room tone', 'an AudioContext exists before any key or click');

    await page.keyboard.press('Shift');
    const rose = await until((room) => {
      const s = NOEL.desk3d._debug.sound();
      return s.started && s.room > 0.8 * room;
    }, SOUND_ROOM);
    if (!rose) { fail('Room tone', `the room tone never faded in after a key (${JSON.stringify(await snd(page))})`); return; }

    // Pick up the first App: click its Object (NOEL.open if the click misses), then the desk fades out.
    await page.waitForFunction(() => NOEL.desk3d._debug.objects().length > 0, null, { timeout: 120000 });
    const pt = await page.evaluate((id) => NOEL.desk3d._debug.screenPoint(id), firstApp);
    if (pt) await page.mouse.click(pt.x, pt.y);
    if (!(await until((id) => NOEL.isRunning(id), firstApp))) await page.evaluate((id) => NOEL.open(id), firstApp);
    if (!(await until((id) => NOEL.isRunning(id), firstApp))) { fail('Room tone', `${firstApp} did not open`); return; }
    const faded = await until(() => {
      const s = NOEL.desk3d._debug.sound();
      return s.paused && NOEL.desk3d.sound.buses().desk.gain.value < 0.01;
    });
    if (!faded) fail('Room tone', `the desk's sound did not fade out under ${firstApp} (${JSON.stringify(await snd(page))})`);

    await page.keyboard.press('Escape');
    const back = await until(() => !NOEL.desk3d._debug.sound().paused && NOEL.desk3d.sound.buses().desk.gain.value > 0.9);
    if (!back) fail('Room tone', `the desk's sound did not come back after Put down (${JSON.stringify(await snd(page))})`);
  });

  await pass('No tone under an App', '?desk=3d#app=' + firstApp, async (page, until) => {
    if (!(await until((id) => NOEL.isRunning(id), firstApp))) { fail('No tone under an App', `#app=${firstApp} did not open`); return; }
    // The first gesture lands inside the App.
    await page.mouse.click(VIEWPORTS[0].width / 2, VIEWPORTS[0].height / 2);
    // Wait until the audio clock has run for a while (longer than the fade-in) before judging.
    const ran = await until(() => NOEL.audio.master && NOEL.audio.context().state === 'running' && NOEL.audio.context().currentTime > 3.5);
    const s = await snd(page);
    if (!ran) fail('No tone under an App', `the audio clock never ran after a click inside the App (${JSON.stringify(s)})`);
    if (!s.s) { fail('No tone under an App', 'NOEL.desk3d._debug.sound is missing'); return; }
    if (s.desk !== null && s.desk >= 0.01) fail('No tone under an App', `the desk's sound plays under ${firstApp} (desk gain ${s.desk.toFixed(3)})`);
    if (s.s.started && s.s.room >= 0.01 && !(s.desk < 0.01)) fail('No tone under an App', 'the room tone started under the App');

    await page.keyboard.press('Escape');
    if (!(await until((id) => !NOEL.isRunning(id), firstApp))) { fail('No tone under an App', 'Escape did not put the App down'); return; }
    const back = await until((room) => {
      const s = NOEL.desk3d._debug.sound();
      const b = NOEL.desk3d.sound.buses();
      return s.started && !s.paused && b && b.desk.gain.value > 0.9 && s.room > 0.8 * room;
    }, SOUND_ROOM);
    if (!back) fail('No tone under an App', `the room tone did not start after Put down (${JSON.stringify(await snd(page))})`);
  });

  // Desk sounds: a hover's ink, Inspect's lift, and the thump once it is back on its Spot.
  await pass('Desk sounds', '?desk=3d&test=1', async (page, until) => {
    await page.keyboard.press('Shift'); // the first gesture: buses and the desk sounds' buffers
    await until(() => NOEL.desk3d._debug.opening() === 'done' && NOEL.desk3d._debug.objects().some((o) => o.id === 'test-toy'));
    if (!(await until(() => NOEL.desk3d._debug.sound().started))) { fail('Desk sounds', 'sound never started after a key'); return; }
    const pt = await page.evaluate(() => NOEL.desk3d._debug.screenPoint('test-toy'));
    await page.mouse.move(pt.x - 40, pt.y - 40);
    await page.mouse.move(pt.x, pt.y, { steps: 4 });
    if (!(await until(() => NOEL.desk3d._debug.sound().last === 'ink'))) {
      fail('Desk sounds', `hovering test-toy made no ink sound (${JSON.stringify(await snd(page))})`);
    }
    await page.mouse.click(pt.x, pt.y);
    if (!(await until(() => NOEL.desk3d._debug.sound().last === 'lift'))) {
      fail('Desk sounds', `Inspecting test-toy made no lift sound (${JSON.stringify(await snd(page))})`);
    }
    await until(() => NOEL.desk3d._debug.inspect().settled);
    await page.keyboard.press('Escape');
    if (!(await until(() => !NOEL.desk3d._debug.inspect().open && NOEL.desk3d._debug.inspect().deskShown))) {
      fail('Desk sounds', 'Escape did not put test-toy back'); return;
    }
    const last = await page.evaluate(() => NOEL.desk3d._debug.sound().last);
    if (last !== 'thump') fail('Desk sounds', `putting test-toy down made no thump (last: ${last})`);
  });

  // Never stack: sweep across every Object five times in about a second; at most one desk sound at a time.
  await pass('Desk sounds never stack', '?desk=3d&test=1', async (page, until) => {
    await page.keyboard.press('Shift');
    await until(() => NOEL.desk3d._debug.opening() === 'done' && NOEL.desk3d._debug.objects().length > 0);
    await until(() => NOEL.desk3d._debug.sound().started);
    const points = await page.evaluate(() => NOEL.desk3d._debug.objects()
      .map((o) => NOEL.desk3d._debug.screenPoint(o.id)).filter(Boolean));
    await page.evaluate(() => {
      window.__voices = { max: 0, frames: 0, on: true };
      const sample = () => {
        const v = NOEL.desk3d._debug.sound().voices;
        if (v > window.__voices.max) window.__voices.max = v;
        window.__voices.frames++;
        if (window.__voices.on) requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    const per = Math.max(1, Math.floor(200 / Math.max(1, points.length))); // ~1 s over 5 sweeps
    for (let sweep = 0; sweep < 5; sweep++) {
      for (const p of points) {
        await page.mouse.move(p.x, p.y);
        await sleep(per);
      }
    }
    const v = await page.evaluate(() => { window.__voices.on = false; return window.__voices; });
    if (v.max > 1) fail('Desk sounds never stack', `${v.max} desk sounds played at once while sweeping (${v.frames} frames sampled)`);
    const last = await page.evaluate(() => NOEL.desk3d._debug.sound().last);
    if (last !== 'ink') fail('Desk sounds never stack', `sweeping across the Objects made no ink sound (last: ${last})`);
  });
}

/* Boombox pass (merged from desk/phase-5-boombox):
 * tools/check-sound.mjs: the desk's Sound passes (phase 5), run from tools/check.mjs. Daniel-owned.
 * Each pass is one self-contained function; runSoundChecks runs them in order.
 */
import path from 'node:path';

/*
 * Boombox (phase 5): the real roster puts the boombox Gadget on the desk. Clicking it Inspects it; the play key
 * toggles `on`; dragging the volume knob right turns it up, clicking into one of its 8 detents (steps of 1/7).
 */
async function boomboxPass({ browser, INDEX_URL, VIEWPORTS, OUT, watchPage, fail, sleep }) {
  const where = 'Boombox';
  const context = await browser.newContext({ viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height } });
  const page = await context.newPage();
  const errors = await watchPage(page);
  // Motion is timed by frames and the headless browser draws slowly: poll, with long limits, rather than sleeping.
  const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 120000 }).then(() => true, () => false);
  await page.goto(INDEX_URL + '?desk=3d', { timeout: 180000 });
  if (!(await until(() => document.documentElement.classList.contains('is-booted')))) fail(where, 'never finished booting');
  else {
    try {
      const ready = await until(() => NOEL.desk3d._debug.objects().some((o) => o.id === 'boombox'));
      const obj = await page.evaluate(() => NOEL.desk3d._debug.objects().find((o) => o.id === 'boombox') || null);
      if (!ready || !obj) throw new Error('the real roster has no boombox Object on the desk');
      if (obj.kind !== 'gadget') fail(where, `the boombox is a ${obj.kind}; expected a gadget`);
      const api = await page.evaluate(() => {
        const b = NOEL.desk3d.boombox;
        return b && typeof b.onChange === 'function' && typeof b.state === 'function' ? b.state() : null;
      });
      if (!api) throw new Error('NOEL.desk3d.boombox { onChange, state } does not exist');
      if (api.on !== false || api.volume !== 0.6 || typeof api.track !== 'number') {
        fail(where, `the boombox should start off at volume 0.6 with a track number (got ${JSON.stringify(api)})`);
      }
      // Count onChange calls, so the player (a later task) can rely on them.
      await page.evaluate(() => { window.__boomboxChanges = 0; NOEL.desk3d.boombox.onChange(() => { window.__boomboxChanges++; }); });

      const pt = await page.evaluate(() => NOEL.desk3d._debug.screenPoint('boombox'));
      await page.mouse.click(pt.x, pt.y);
      if (!(await until(() => NOEL.desk3d._debug.inspect().settled))) fail(where, 'the boombox never finished lifting');
      const s = await page.evaluate(() => NOEL.desk3d._debug.inspect());
      if (!s.open || s.id !== 'boombox') throw new Error(`clicking the boombox did not Inspect it (${JSON.stringify(s)})`);

      const state = () => page.evaluate(() => NOEL.desk3d.boombox.state());
      const press = async (name) => {
        const p = await page.evaluate((n) => NOEL.desk3d.inspect.partPoint(n, [0, 0, 0]), name);
        if (!p) throw new Error(`the boombox has no part "${name}"`);
        await page.mouse.move(p.x, p.y);
        await page.mouse.down();
        await sleep(80);
        await page.mouse.up();
      };

      await press('play');
      if ((await state()).on !== true) fail(where, 'pressing play did not switch the boombox on');
      await press('play');
      if ((await state()).on !== false) fail(where, 'pressing play again did not switch it off');
      const track = (await state()).track;
      await press('next');
      if ((await state()).track === track) fail(where, 'pressing next did not change the track');
      if (!(await page.evaluate(() => window.__boomboxChanges >= 3))) fail(where, 'onChange did not fire for each key press');

      const before = (await state()).volume;
      const k = await page.evaluate(() => NOEL.desk3d.inspect.partPoint('volume', [0, 0, 0]));
      await page.mouse.move(k.x, k.y);
      await page.mouse.down();
      await page.mouse.move(k.x + 60, k.y, { steps: 6 });
      await page.mouse.up();
      const after = (await state()).volume;
      const onDetent = Math.abs(after * 7 - Math.round(after * 7)) < 1e-9;
      if (!(after >= before + 1 / 7 - 1e-9) || !onDetent) {
        fail(where, `dragging the volume knob 60 px right should turn it up into a detent (k/7): ${before} -> ${after}`);
      }
      await sleep(300);
      await page.screenshot({ path: path.join(OUT, 'boombox.png') });

      await page.keyboard.press('Escape');
      if (!(await until(() => !NOEL.desk3d._debug.inspect().open && NOEL.desk3d._debug.inspect().deskShown))) {
        fail(where, 'Escape did not put the boombox back on its Spot');
      }
      if ((await state()).volume !== after) fail(where, 'the volume changed when the boombox was put down');
    } catch (err) {
      fail(where, `${String(err && err.message).split('\n')[0]}`);
    }
  }
  errors.splice(0).forEach((e) => fail(where, e));
  await context.close();
}
