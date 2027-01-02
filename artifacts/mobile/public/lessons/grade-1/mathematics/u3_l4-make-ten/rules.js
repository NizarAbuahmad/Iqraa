// قواعد «حافلة العشرة»: كل حافلة لها 10 مقاعد، وكل مجموعة أطفال تركب كاملةً أو لا تركب.
export const SEATS = 10;

// حافلة واحدة في كل مرحلة: أول أربع بمجموعة واحدة، ثم بمجموعتين أو ثلاث.
export const LEVELS = [
  { buses: [7], groups: [3, 1, 5] },
  { buses: [4], groups: [5, 6, 2] },
  { buses: [9], groups: [2, 1, 3] },
  { buses: [2], groups: [7, 8, 6] },
  { buses: [5], groups: [2, 4, 3] },
  { buses: [6], groups: [2, 1, 3] },
  { buses: [0], groups: [7, 6, 5, 4] },
  { buses: [1], groups: [2, 5, 4, 3] },
];

export const startLevel = index => ({
  level: index,
  buses: LEVELS[index].buses.map(n => ({ start: n, riders: [] })),
  groups: LEVELS[index].groups.map(n => ({ n, used: false })),
});

export const seated = bus => bus.start + bus.riders.reduce((sum, n) => sum + n, 0);
export const isFull = bus => seated(bus) === SEATS;
export const isCleared = state => state.buses.every(isFull);

/** 'boarded' أو 'too-many' أو 'ignored'. الحالة لا تتغير إلا عند 'boarded'. */
export function board(state, busIndex, groupIndex) {
  const bus = state.buses[busIndex];
  const group = state.groups[groupIndex];
  if (!bus || !group || group.used || isFull(bus)) return { result: 'ignored', state };
  if (seated(bus) + group.n > SEATS) return { result: 'too-many', state };
  return {
    result: 'boarded',
    state: {
      ...state,
      buses: state.buses.map((b, i) => (i === busIndex ? { ...b, riders: [...b.riders, group.n] } : b)),
      groups: state.groups.map((g, i) => (i === groupIndex ? { ...g, used: true } : g)),
    },
  };
}

/** هل ما زال بالإمكان ملء كل الحافلات من المجموعات الباقية؟ */
export function canStillClear(state) {
  if (isCleared(state)) return true;
  const busIndex = state.buses.findIndex(b => !isFull(b));
  return state.groups.some((_, g) => {
    const next = board(state, busIndex, g);
    return next.result === 'boarded' && canStillClear(next.state);
  });
}
