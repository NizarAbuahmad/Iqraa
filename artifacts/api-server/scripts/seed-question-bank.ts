// Copies the book items into the shared question catalog. Idempotent; prints the counts.
// Run: pnpm --filter @workspace/api-server run seed:question-bank  (needs DATABASE_URL)
import { seedBookItems } from "../src/modules/questionBank/seedBook.ts";

const { basisChanged, ...counts } = await seedBookItems();
console.log(JSON.stringify(counts));
for (const c of basisChanged) console.warn(`KEY BASIS CHANGED ${c.originRef}: ${c.from} -> ${c.to}`);
process.exit(0);
