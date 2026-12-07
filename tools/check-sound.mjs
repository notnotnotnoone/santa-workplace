/*
 * tools/check-sound.mjs: the 3D desk's sound passes (phase 5). Daniel-owned. Called once from tools/check.mjs.
 *
 * Room tone: silent and context-free until the first key or click; then the room tone fades in. Picking up an App
 * fades the desk's sound out over half a second; putting it down brings it back.
 * No tone under an App: when the first gesture lands on an App (a #app deep link), the room tone stays silent until
 * the App is put down.
 *
 * Sound is timed by the audio clock, and the headless browser can be very slow: poll with long limits, never sleep.
 */
export async function runSoundChecks({ browser, INDEX_URL, VIEWPORTS, OUT, watchPage, booted, fail, sleep, firstApp }) {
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
}
