/*
 * tools/check-sound.mjs: the 3D desk's sound passes (phase 5). Daniel-owned. Called once from tools/check.mjs.
 *
 * Room tone: silent and context-free until the first key or click; then the room tone fades in. Picking up an App
 * fades the desk's sound out over half a second; putting it down brings it back.
 * No tone under an App: when the first gesture lands on an App (a #app deep link), the room tone stays silent until
 * the App is put down.
 * Carols: the boombox's play key starts a carol and ducks the room tone; it keeps playing, quieter and panned, once
 * put down; an App pauses it at its beat and it carries on from there without doubled notes; a 10 s clock jump never
 * schedules more than 0.25 s of music in a tick.
 * Mute: M and the button mute everything and a reload remembers it; muting before any sound keeps the first one silent.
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

  /* Carols: helpers to reach the boombox on the real roster, Inspect it and press its play key. */
  const boomboxReady = async (page, until) => {
    await page.keyboard.press('Shift'); // the first gesture
    await until(() => NOEL.desk3d._debug.opening() === 'done' && NOEL.desk3d._debug.objects().some((o) => o.id === 'boombox'));
    return until(() => NOEL.desk3d._debug.sound().started);
  };
  const inspectBoombox = async (page, until) => {
    const pt = await page.evaluate(() => NOEL.desk3d._debug.screenPoint('boombox'));
    await page.mouse.click(pt.x, pt.y);
    return until(() => NOEL.desk3d._debug.inspect().settled && NOEL.desk3d._debug.inspect().id === 'boombox');
  };
  const pressPlay = async (page) => {
    const p = await page.evaluate(() => NOEL.desk3d.inspect.partPoint('play', [0, 0, 0]));
    if (!p) throw new Error('the boombox has no play key');
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await sleep(80);
    await page.mouse.up();
  };
  const putDown = async (page, until) => {
    await page.keyboard.press('Escape');
    return until(() => !NOEL.desk3d._debug.inspect().open && NOEL.desk3d._debug.inspect().deskShown);
  };

  await pass('Carols', '?desk=3d', async (page, until) => {
    const where = 'Carols';
    if (!(await boomboxReady(page, until))) { fail(where, 'sound never started after a key'); return; }
    if (!(await inspectBoombox(page, until))) { fail(where, 'the boombox never finished lifting'); return; }
    await pressPlay(page);
    const playing = await until(() => NOEL.desk3d.carols.player && NOEL.desk3d.carols.player.position().beat > 0);
    if (!playing) { fail(where, `pressing play started no carol (${JSON.stringify(await snd(page))})`); return; }
    const ducked = await until((room) => Math.abs(NOEL.desk3d.sound.buses().room.gain.value - room * 0.5) < 0.004, SOUND_ROOM);
    if (!ducked) fail(where, `the room tone did not duck to half while the carol plays (${JSON.stringify(await snd(page))})`);
    // Inspected: centred, at the knob's full volume (level and pan glide there).
    const centred = await until(() => {
      const m = NOEL.desk3d._debug.sound().music;
      return m.held && Math.abs(m.level - NOEL.desk3d.boombox.state().volume) < 0.02 && Math.abs(m.pan) < 0.02;
    });
    if (!centred) fail(where, `while Inspected the carol should be centred at full volume (${JSON.stringify(await snd(page))})`);
    const cones = await page.evaluate(() => NOEL.desk3d._debug.group('boombox').userData.playing);
    if (cones !== true) fail(where, 'the boombox does not know it is playing (its cones would not pulse)');

    if (!(await putDown(page, until))) { fail(where, 'Escape did not put the boombox back'); return; }
    const onDesk = await until(() => {
      const m = NOEL.desk3d._debug.sound().music;
      const v = NOEL.desk3d.boombox.state().volume;
      return m.playing && !m.held && Math.abs(m.level - v * 0.6) < 0.02;
    });
    if (!onDesk) fail(where, `the carol should keep playing quietly from the boombox once it is put down (${JSON.stringify(await snd(page))})`);
    const pan = await page.evaluate(() => NOEL.desk3d._debug.sound().music.pan);
    if (!(Math.abs(pan) <= 0.6 + 1e-6)) fail(where, `the music's pan on the desk is out of range: ${pan}`);

    if (!(await inspectBoombox(page, until))) { fail(where, 'the boombox never lifted the second time'); return; }
    await pressPlay(page);
    const stopped = await until((room) => !NOEL.desk3d.carols.player.playing()
      && Math.abs(NOEL.desk3d.sound.buses().room.gain.value - room) < 0.004, SOUND_ROOM);
    if (!stopped) fail(where, `pressing play again should stop the carol and bring the room tone back (${JSON.stringify(await snd(page))})`);
    await putDown(page, until);
  });

  await pass('Carol survives an App', '?desk=3d', async (page, until) => {
    const where = 'Carol survives an App';
    if (!(await boomboxReady(page, until))) { fail(where, 'sound never started after a key'); return; }
    if (!(await inspectBoombox(page, until))) { fail(where, 'the boombox never finished lifting'); return; }
    await pressPlay(page);
    if (!(await until(() => NOEL.desk3d.carols.player && NOEL.desk3d.carols.player.position().beat > 0.5))) {
      fail(where, 'pressing play started no carol'); return;
    }
    await putDown(page, until);
    await page.evaluate((id) => NOEL.open(id), firstApp);
    if (!(await until((id) => NOEL.isRunning(id) && NOEL.desk3d._debug.sound().paused, firstApp))) { fail(where, `${firstApp} did not open`); return; }
    const p1 = await page.evaluate(() => NOEL.desk3d.carols.player.position());
    await sleep(1000);
    const p2 = await page.evaluate(() => NOEL.desk3d.carols.player.position());
    // The carols play on across the whole site: under an App the carol keeps going, and the now-playing pill shows.
    if (p1.track === p2.track && p2.beat <= p1.beat) fail(where, `the carol stopped under the App: ${JSON.stringify(p1)} -> ${JSON.stringify(p2)}`);
    if (!(await page.evaluate(() => { const p = document.querySelector('.carol-pill'); return !!p && !p.hidden; }))) fail(where, 'no now-playing pill while the carol plays under an App');

    await page.keyboard.press('Escape');
    if (!(await until((id) => !NOEL.isRunning(id), firstApp))) { fail(where, 'Escape did not put the App down'); return; }
    const start = await page.evaluate(() => ({ s: NOEL.desk3d._debug.sound().scheduled, p: NOEL.desk3d.carols.player.position() }));
    if (!(await until((b) => NOEL.desk3d.carols.player.position().beat > b, start.p.beat))) {
      fail(where, 'the carol did not carry on after the App was put down'); return;
    }
    if (start.p.beat < p2.beat - 1e-6) fail(where, `the carol went back to beat ${start.p.beat}; it paused at ${p2.beat}`);
    await sleep(2000);
    // Only one note per event: the notes scheduled since resuming match the carol's events in the beats covered.
    const r = await page.evaluate((s0) => {
      const pl = NOEL.desk3d.carols.player;
      const pos = pl.position();
      const carol = NOEL.desk3d.carols.list[pos.track];
      const ahead = (0.12 + 0.25) * carol.bpm / 60; // the lookahead and one tick's cap, in beats
      const count = (notes, from, to) => {
        let beat = 0;
        let n = 0;
        for (const [midi, len] of notes) { if (midi !== null && beat >= from - 1e-6 && beat < to) n++; beat += len; }
        return n;
      };
      return {
        got: NOEL.desk3d._debug.sound().scheduled - s0.s,
        max: count(carol.notes, s0.p.beat, pos.beat + ahead) + count(carol.bass || [], s0.p.beat, pos.beat + ahead),
        sameTrack: pos.track === s0.p.track
      };
    }, start);
    if (r.sameTrack && r.got > r.max + 2) fail(where, `${r.got} notes were scheduled after resuming; the carol has only ${r.max} there (notes doubled?)`);
  });

  await pass('No burst after hidden', '?desk=3d', async (page, until) => {
    const where = 'No burst after hidden';
    if (!(await boomboxReady(page, until))) { fail(where, 'sound never started after a key'); return; }
    if (!(await inspectBoombox(page, until))) { fail(where, 'the boombox never finished lifting'); return; }
    await pressPlay(page);
    if (!(await until(() => NOEL.desk3d.carols.player && NOEL.desk3d.carols.player.position().beat > 0)))  {
      fail(where, 'pressing play started no carol'); return;
    }
    // Fake a 10 s clock jump, then watch the ticks that follow: each schedules at most 0.25 s of music.
    const ticks = await page.evaluate(() => new Promise((resolve) => {
      const seen = [];
      let lastSeen = NOEL.desk3d._debug.sound().lastTick;
      NOEL.desk3d._debug.sound().jumpClock(10);
      const id = setInterval(() => {
        const t = NOEL.desk3d._debug.sound().lastTick;
        if (t && t !== lastSeen) { lastSeen = t; seen.push({ span: t.to - t.from, notes: t.notes, resynced: t.resynced }); }
        if (seen.length >= 4) { clearInterval(id); resolve(seen); }
      }, 5);
      setTimeout(() => { clearInterval(id); resolve(seen); }, 5000);
    }));
    if (!ticks.length) { fail(where, 'no scheduler tick ran after the clock jump'); return; }
    if (!ticks[0].resynced) fail(where, `the first tick after a 10 s jump did not resync (${JSON.stringify(ticks[0])})`);
    const worst = Math.max(...ticks.map((t) => t.span));
    if (worst > 0.25 + 1e-6) fail(where, `a tick after the jump scheduled ${worst.toFixed(3)} s of music (max 0.25)`);
    await putDown(page, until);
  });

  // Mute: M toggles it on the desk, the button says so, and a reload remembers it.
  await pass('Mute', '?desk=3d', async (page, until) => {
    const where = 'Mute';
    await until(() => !!document.querySelector('.desk3d__mute'));
    const read = () => page.evaluate(() => ({
      muted: NOEL.audio.muted(),
      pressed: document.querySelector('.desk3d__mute') && document.querySelector('.desk3d__mute').getAttribute('aria-pressed'),
      label: document.querySelector('.desk3d__mute') && document.querySelector('.desk3d__mute').getAttribute('aria-label'),
      svg: !!document.querySelector('.desk3d__mute svg')
    }));
    let m = await read();
    if (m.muted !== false || m.pressed !== 'false') fail(where, `a fresh visit should start unmuted (${JSON.stringify(m)})`);
    if (m.label !== 'Mute sound' || !m.svg) fail(where, `the mute button needs aria-label="Mute sound" and an inline SVG (${JSON.stringify(m)})`);
    await page.keyboard.press('m');
    m = await read();
    if (m.muted !== true || m.pressed !== 'true') fail(where, `M did not mute (${JSON.stringify(m)})`);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
    if (!(await booted(page))) { fail(where, 'never finished booting after the reload'); return; }
    await until(() => !!document.querySelector('.desk3d__mute'));
    m = await read();
    if (m.muted !== true || m.pressed !== 'true') fail(where, `the reload forgot the mute (${JSON.stringify(m)})`);
    await page.keyboard.press('m');
    m = await read();
    if (m.muted !== false || m.pressed !== 'false') fail(where, `M did not unmute (${JSON.stringify(m)})`);
  });

  // Mute first: muted before any sound exists, the room tone still starts on the first click, silently.
  await pass('Mute first', '?desk=3d', async (page, until) => {
    const where = 'Mute first';
    await until(() => !!document.querySelector('.desk3d__mute'));
    await page.keyboard.press('m');
    await page.mouse.click(8, VIEWPORTS[0].height / 2);
    const started = await until((room) => {
      const s = NOEL.desk3d._debug.sound();
      return s.started && s.room > 0.8 * room;
    }, SOUND_ROOM);
    if (!started) { fail(where, `the room tone never started after the click (${JSON.stringify(await snd(page))})`); return; }
    const master = await page.evaluate(() => ({ muted: NOEL.audio.muted(), gain: NOEL.audio.master.gain.value }));
    if (!master.muted || master.gain !== 0) fail(where, `muted before any sound, the master bus should be silent (${JSON.stringify(master)})`);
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
