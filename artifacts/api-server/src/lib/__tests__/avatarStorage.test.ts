/**
 * Which bucket a profile photo lives in, by its key. New photos are private
 * (`user-avatars/`, a signed URL); those stored before 2026-12-27 sit public
 * under `avatars/` and must keep their URL, and be deleted from the public
 * bucket, until they are moved. Getting this wrong either serves a private
 * photo from a public URL where it is not, or deletes from the wrong bucket.
 */
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

import { avatarUrlFor, isPrivateAvatarKey } from "../avatarStorage.ts";
import { newAvatarKey } from "../r2.ts";

const saved = process.env.R2_PUBLIC_BASE_URL;
afterEach(() => {
  if (saved === undefined) delete process.env.R2_PUBLIC_BASE_URL;
  else process.env.R2_PUBLIC_BASE_URL = saved;
});

test("a new key is private, an old avatars/ key is not", () => {
  assert.equal(isPrivateAvatarKey(newAvatarKey(".jpg")), true);
  assert.equal(isPrivateAvatarKey("avatars/0b1c.jpg"), false);
});

test("an old avatars/ key keeps its public URL", async () => {
  process.env.R2_PUBLIC_BASE_URL = "https://pub-abc.r2.dev";
  assert.equal(await avatarUrlFor("avatars/0b1c.jpg"), "https://pub-abc.r2.dev/avatars/0b1c.jpg");
});

test("a private key never gets a public URL, even with the public bucket configured", async () => {
  process.env.R2_PUBLIC_BASE_URL = "https://pub-abc.r2.dev";
  const url = await avatarUrlFor(newAvatarKey(".jpg"));
  // No R2 client in this process, so the signer answers null: never the public URL.
  assert.ok(url === null || !url.startsWith("https://pub-abc.r2.dev"), String(url));
});

test("no key, no URL", async () => {
  assert.equal(await avatarUrlFor(null), null);
});
