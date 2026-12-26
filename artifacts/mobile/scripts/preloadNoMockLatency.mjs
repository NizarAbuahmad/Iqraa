// The offline generators wait 1–2 s per call to look like the live API
// (`services/ai/mockLatency.ts`). Tests turn that off: it was most of the
// suite's wall time, and two files alone slept for 8 and 4½ minutes.
const { setMockLatency } = await import('../services/ai/mockLatency.ts');
setMockLatency(false);
