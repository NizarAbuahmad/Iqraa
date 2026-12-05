/**
 * The frozen sheets' JSON, alone in a module so `premade.ts` can reach it with a
 * plain `import('./premadeData.ts')`. Metro's parser rejects the `with { type:
 * 'json' }` argument on a dynamic import, which Node needs for a JSON file; a
 * static import with it is accepted by both.
 *
 * Import this only from `premade.ts`, and only dynamically (a static import puts
 * 3+ MiB back into the web entry bundle — see the note there).
 */
import raw from './data/premade_worksheets.json' with { type: 'json' };

export default raw;
