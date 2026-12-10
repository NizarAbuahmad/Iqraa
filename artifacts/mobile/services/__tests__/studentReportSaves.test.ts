import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createLatestGate, createSaveLanes } from '../studentReportSaves.ts';

/** A send the test settles by hand, recording when it started. */
function deferred(log: string[], name: string) {
  let resolve!: () => void;
  let reject!: (e: Error) => void;
  const send = () => {
    log.push(`start ${name}`);
    return new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });
  };
  return { send, ok: () => resolve(), fail: () => reject(new Error(name)) };
}

const tick = () => new Promise(r => setTimeout(r, 0));

describe('createSaveLanes', () => {
  it('sends saves to one key in tap order: the second waits for the first', async () => {
    const lanes = createSaveLanes<number | null>();
    lanes.reset([['k', null]]);
    const log: string[] = [];
    const a = deferred(log, 'a');
    const b = deferred(log, 'b');
    const pa = lanes.save('k', 1, a.send);
    const pb = lanes.save('k', 2, b.send);
    await tick();
    assert.deepEqual(log, ['start a']);
    a.ok();
    assert.deepEqual(await pa, { kind: 'superseded' });
    await tick();
    assert.deepEqual(log, ['start a', 'start b']);
    b.ok();
    assert.deepEqual(await pb, { kind: 'saved' });
    assert.equal(lanes.confirmed('k'), 2);
  });

  it('does not hold one key behind another', async () => {
    const lanes = createSaveLanes<number>();
    const log: string[] = [];
    const a = deferred(log, 'a');
    const b = deferred(log, 'b');
    void lanes.save('x', 1, a.send);
    void lanes.save('y', 1, b.send);
    await tick();
    assert.deepEqual(log, ['start a', 'start b']);
  });

  it('rolls the newest failed save back to what the server last confirmed', async () => {
    const lanes = createSaveLanes<number | null>();
    lanes.reset([['k', null]]);
    const log: string[] = [];
    const a = deferred(log, 'a');
    const b = deferred(log, 'b');
    const pa = lanes.save('k', 1, a.send);
    const pb = lanes.save('k', 2, b.send);
    await tick();
    a.ok();
    await pa;
    await tick();
    b.fail();
    // The first save landed, so the cell goes back to 1, not to the unrated it started from.
    assert.deepEqual(await pb, { kind: 'failed', confirmed: 1 });
  });

  it('ignores an older failure while a newer save is still deciding', async () => {
    const lanes = createSaveLanes<number | null>();
    lanes.reset([['k', null]]);
    const log: string[] = [];
    const a = deferred(log, 'a');
    const b = deferred(log, 'b');
    const pa = lanes.save('k', 1, a.send);
    const pb = lanes.save('k', 2, b.send);
    await tick();
    a.fail();
    assert.deepEqual(await pa, { kind: 'superseded' });
    await tick();
    b.fail();
    // Both failed: back to the starting value.
    assert.deepEqual(await pb, { kind: 'failed', confirmed: null });
  });

  it('reports a save that outlived a reset (another semester or student) as stale', async () => {
    const lanes = createSaveLanes<number | null>();
    lanes.reset([['k', null]]);
    const log: string[] = [];
    const a = deferred(log, 'a');
    const pa = lanes.save('k', 3, a.send);
    lanes.reset([['k', 4]]);
    await tick();
    a.fail();
    assert.deepEqual(await pa, { kind: 'stale' });
    // The new semester's confirmed value is untouched by the old save.
    assert.equal(lanes.confirmed('k'), 4);
  });

  it('a stale success does not write into the new confirmed values', async () => {
    const lanes = createSaveLanes<number | null>();
    lanes.reset([['k', null]]);
    const log: string[] = [];
    const a = deferred(log, 'a');
    const pa = lanes.save('k', 3, a.send);
    lanes.reset([['k', 1]]);
    await tick();
    a.ok();
    assert.deepEqual(await pa, { kind: 'stale' });
    assert.equal(lanes.confirmed('k'), 1);
  });

  it('settled() waits for every save in flight, so a reload reads them back', async () => {
    const lanes = createSaveLanes<number>();
    const log: string[] = [];
    const a = deferred(log, 'a');
    void lanes.save('k', 1, a.send);
    let done = false;
    void lanes.settled().then(() => { done = true; });
    await tick();
    assert.equal(done, false);
    a.fail();
    await tick();
    await tick();
    assert.equal(done, true);
  });

  it('keeps a lane ordered across resets: a semester flip-flop mid-save cannot reorder two PUTs', async () => {
    // The class grid keys a cell by semester, student and skill. Tap in semester
    // 1, switch to 2 and back before the save answers, then tap the same cell.
    const lanes = createSaveLanes<number | null>();
    const key = '1:s1:teamwork';
    lanes.reset([[key, null]]);
    const log: string[] = [];
    const a = deferred(log, 'a');
    const b = deferred(log, 'b');
    const pa = lanes.save(key, 1, a.send);
    lanes.reset(); // semester 2 loads
    lanes.reset(); // back to semester 1 before the save answered
    let reloaded = false;
    const reload = lanes.settled().then(() => {
      reloaded = true;
      lanes.reset([[key, 1]]); // the reload reads the first save back
    });
    await tick();
    assert.equal(reloaded, false, 'the reload waits for the save in flight');
    a.ok();
    assert.deepEqual(await pa, { kind: 'stale' });
    await reload;
    const pb = lanes.save(key, 2, b.send);
    await tick();
    assert.deepEqual(log, ['start a', 'start b']);
    b.fail();
    // The newest tap failed: back to what the reload confirmed, not to unrated.
    assert.deepEqual(await pb, { kind: 'failed', confirmed: 1 });
  });

  it('holds a tap made during the reload behind the save from before it', async () => {
    const lanes = createSaveLanes<number | null>();
    const key = '1:s1:teamwork';
    lanes.reset([[key, null]]);
    const log: string[] = [];
    const a = deferred(log, 'a');
    const b = deferred(log, 'b');
    void lanes.save(key, 1, a.send);
    lanes.reset();
    void lanes.save(key, 2, b.send);
    await tick();
    assert.deepEqual(log, ['start a'], 'the chain survived the reset');
    a.ok();
    await tick();
    await tick();
    assert.deepEqual(log, ['start a', 'start b']);
    b.ok();
  });
});

describe('createLatestGate', () => {
  it('lets only the newest load through', () => {
    const gate = createLatestGate();
    const first = gate.begin();
    const second = gate.begin();
    assert.equal(gate.isCurrent(first), false);
    assert.equal(gate.isCurrent(second), true);
    gate.invalidate();
    assert.equal(gate.isCurrent(second), false);
  });
});
