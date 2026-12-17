// Copies the book items into the shared question catalog. Idempotent; prints the counts.
// Run: pnpm --filter @workspace/api-server run seed:question-bank  (needs DATABASE_URL)
import { seedBookItems } from "../src/modules/questionBank/seedBook.ts";

const r = await seedBookItems();
console.log(JSON.stringify(r));
process.exit(0);
