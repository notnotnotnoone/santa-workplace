/*
 * tools/check-carols.mjs: checks for the boombox's carols (core/desk3d/carols.js). Called once from tools/check.mjs.
 *
 * Everything runs in an OfflineAudioContext (allowed here, in a check only), whose clock never moves on its own, so the
 * scheduler is driven by hand: player._debug.tick(t) pretends the clock reads t (seconds) and runs one scheduler tick.
 * Checks: five titles, each carol 30-60 s with a bass line as long as its tune, rendered output is audible and never
 * clips, one note per tune event (no doubles), pause/resume keeps the beat, a 10 s clock jump schedules at most 0.25 s
 * of notes in the next tick (no burst), and stop() leaves no interval running.
 * Also writes ~8 s of Jingle Bells to .check/carol-jingle-bells.wav, to listen to.
 */
import fs from 'node:fs';
import path from 'node:path';

export async function runCarolsChecks({ browser, INDEX_URL, OUT, watchPage, booted, fail }) {
  const where = 'carols';
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = await watchPage(page);
  await page.goto(INDEX_URL + '?desk=classic'); // the carols only need the scripts loaded: the light desk
  if (!(await booted(page))) {
    fail(where, 'never finished booting (is-booted not set within 15s)');
    await context.close();
    return;
  }

  const result = await page.evaluate(async () => {
    const out = [];
    const C = window.NOEL && NOEL.desk3d && NOEL.desk3d.carols;
    if (!C || !Array.isArray(C.list) || typeof C.createPlayer !== 'function') {
      return { out: ['NOEL.desk3d.carols with list and createPlayer() is missing'] };
    }

    // Count live intervals, so stop() and pause() can be shown to leave none running.
    const live = new Set();
    const setI = window.setInterval;
    const clearI = window.clearInterval;
    window.setInterval = function () { const id = setI.apply(window, arguments); live.add(id); return id; };
    window.clearInterval = function (id) { live.delete(id); return clearI.call(window, id); };

    const WANT = ['Jingle Bells', 'Deck the Halls', 'We Wish You a Merry Christmas', 'Silent Night', 'O Christmas Tree'];
    const titles = C.list.map((c) => c.title);
    for (const t of WANT) if (!titles.includes(t)) out.push(`no carol called "${t}"`);
    if (C.list.length !== 5) out.push(`expected 5 carols, found ${C.list.length}`);
    const sum = (part) => part.reduce((s, n) => s + n[1], 0);
    for (const c of C.list) {
      const seconds = sum(c.notes) * 60 / c.bpm;
      if (!(seconds >= 30 && seconds <= 60)) out.push(`"${c.title}" lasts ${seconds.toFixed(1)} s; must be 30-60 s`);
      if (!c.bass || Math.abs(sum(c.bass) - sum(c.notes)) > 1e-6) out.push(`"${c.title}" bass line is ${c.bass ? sum(c.bass) : 'missing'} beats, the tune ${sum(c.notes)}`);
      for (const [m, b] of c.notes.concat(c.bass || [])) {
        if (!(m === null || (Number.isInteger(m) && m >= 36 && m <= 96)) || !(b > 0)) { out.push(`"${c.title}" has a bad note [${m}, ${b}]`); break; }
      }
    }

    const STEP = 0.025;
    const drive = (p, from, to) => { for (let t = from; t <= to + 1e-9; t += STEP) p._debug.tick(t); };

    // 1. Render ~8 s of Jingle Bells: audible, never clips, one note per tune event.
    const RATE = 44100;
    const SECONDS = 8;
    const off = new OfflineAudioContext(2, RATE * SECONDS, RATE);
    const p = C.createPlayer(off, off.destination);
    p.play(0);
    if (!p.playing()) out.push('playing() is false right after play()');
    if (live.size !== 1) out.push(`play() should run exactly one interval, ${live.size} are running`);
    drive(p, 0, SECONDS);
    const jb = C.list[0];
    let expected = 0;
    let beat = 0;
    const first = p._debug.startTime; // when beat 0 sounds
    for (const part of [jb.notes, jb.bass]) {
      beat = 0;
      for (const [m, b] of part) { if (m !== null && first + beat * 60 / jb.bpm < SECONDS + 0.12) expected++; beat += b; }
    }
    if (Math.abs(p._debug.scheduled - expected) > 2) out.push(`8 s of Jingle Bells scheduled ${p._debug.scheduled} notes; the tune has ${expected}`);
    const buf = await off.startRendering();
    let peak = 0;
    let sq = 0;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sq += d[i] * d[i]; }
    }
    const rms = Math.sqrt(sq / (buf.length * buf.numberOfChannels));
    if (!(rms > 0.01)) out.push(`the rendered carol is (nearly) silent: rms ${rms.toFixed(4)}`);
    if (!(peak < 1)) out.push(`the rendered carol clips: peak ${peak.toFixed(3)}`);
    p.stop();
    if (p.playing()) out.push('playing() is still true after stop()');
    if (p.position().beat !== 0) out.push(`stop() should reset the beat, it is ${p.position().beat}`);
    if (live.size !== 0) out.push(`stop() left ${live.size} interval(s) running`);

    // 16-bit WAV of the render, for the human to listen to.
    const n = buf.length;
    const ch = buf.numberOfChannels;
    const bytes = new Uint8Array(44 + n * ch * 2);
    const v = new DataView(bytes.buffer);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, RATE, true);
    v.setUint32(28, RATE * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * ch * 2, true);
    const chans = [];
    for (let c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { v.setInt16(o, Math.max(-1, Math.min(1, chans[c][i])) * 32767, true); o += 2; }
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const wav = btoa(bin);

    // 2. Pause keeps the beat, nothing is scheduled while paused, resume carries on from that beat.
    const off2 = new OfflineAudioContext(1, RATE, RATE);
    const p2 = C.createPlayer(off2, off2.destination);
    p2.play(1);
    drive(p2, 0, 3);
    p2.pause();
    const b1 = p2.position().beat;
    const s1 = p2._debug.scheduled;
    if (p2.playing()) out.push('playing() is still true after pause()');
    if (!(b1 > 0)) out.push(`position().beat should be past 0 after 3 s, it is ${b1}`);
    if (live.size !== 0) out.push(`pause() left ${live.size} interval(s) running`);
    drive(p2, 3.025, 5);
    if (p2.position().beat !== b1) out.push(`the beat moved while paused: ${b1} -> ${p2.position().beat}`);
    if (p2._debug.scheduled !== s1) out.push(`${p2._debug.scheduled - s1} note(s) were scheduled while paused`);
    p2.resume();
    if (!p2.playing()) out.push('playing() is false after resume()');
    if (p2.position().beat !== b1) out.push(`resume() should start from beat ${b1}, it is at ${p2.position().beat}`);
    drive(p2, 5.025, 6);
    if (!(p2.position().beat > b1)) out.push('the beat did not advance after resume()');
    if (!(p2._debug.scheduled > s1)) out.push('nothing was scheduled after resume()');
    if (p2.position().track !== 1) out.push(`resume() changed the track to ${p2.position().track}`);
    p2.next();
    if (p2.position().track !== 2) out.push(`next() should go to track 2, it is on ${p2.position().track}`);
    p2.stop();

    // 3. No burst after a clock jump (a hidden tab): the next tick schedules at most 0.25 s of notes.
    const off3 = new OfflineAudioContext(1, RATE, RATE);
    const p3 = C.createPlayer(off3, off3.destination);
    p3.play(0);
    drive(p3, 0, 2);
    const s3 = p3._debug.scheduled;
    p3._debug.jumpClock(10);
    p3._debug.tick(2.025);
    const last = p3._debug.lastTick;
    if (!(last.to - last.from <= 0.25 + 1e-9)) out.push(`after a 10 s clock jump one tick scheduled ${(last.to - last.from).toFixed(2)} s of notes (max 0.25 s)`);
    const burst = p3._debug.scheduled - s3;
    if (burst > 4) // 0.25 s of Jingle Bells holds at most a couple of notes per part out.push(`after a 10 s clock jump one tick scheduled ${burst} notes`);
    if (last.earliest !== null && last.earliest < 12.025) out.push('after a clock jump a note was scheduled in the past (catching up instead of resyncing)');
    drive(p3, 2.05, 3);
    if (!(p3._debug.scheduled > s3 + burst)) out.push('the carol did not carry on after a clock jump');
    p3.stop();

    if (live.size !== 0) out.push(`${live.size} interval(s) still running after every player stopped`);
    window.setInterval = setI;
    window.clearInterval = clearI;
    return { out, wav, peak, rms, titles };
  });

  for (const m of result.out) fail(where, m);
  if (result.wav) fs.writeFileSync(path.join(OUT, 'carol-jingle-bells.wav'), Buffer.from(result.wav, 'base64'));
  errors.splice(0).forEach((e) => fail(where, e));
  await context.close();
  return result;
}
