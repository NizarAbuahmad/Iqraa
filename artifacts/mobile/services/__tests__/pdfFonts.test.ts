import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadedFaces } from '../pdfFonts.ts';

// A frame as it is on a first export: its font stylesheet is still downloading, so
// there are no faces yet, and a face starts loading only once layout asks for it.
function coldFrame() {
  const faces: { status: string; loaded: Promise<unknown> }[] = [];
  const face = { status: 'unloaded', loaded: Promise.resolve() as Promise<unknown> };
  const link = { sheet: null as object | null, addEventListener: (type: string, done: () => void) => {
    if (type === 'load') setTimeout(() => { link.sheet = {}; faces.push(face); done(); }, 5);
  } };
  return {
    querySelectorAll: () => [link],
    body: {
      get offsetHeight() {
        if (faces.length && face.status === 'unloaded') {
          face.status = 'loading';
          face.loaded = new Promise<void>(r => setTimeout(() => { face.status = 'loaded'; r(); }, 5));
        }
        return 100;
      },
    },
    fonts: faces,
  } as unknown as Document;
}

test('waits for the stylesheet and the faces of a frame that has loaded nothing yet', async () => {
  const faces = await loadedFaces(coldFrame(), 1000);
  assert.equal(faces.length, 1);
  assert.equal(faces[0]!.status, 'loaded');
});

test('gives up on a stylesheet that never arrives', async () => {
  const doc = { querySelectorAll: () => [{ sheet: null, addEventListener: () => {} }], body: { offsetHeight: 0 }, fonts: [] };
  assert.deepEqual(await loadedFaces(doc as unknown as Document, 20), []);
});
