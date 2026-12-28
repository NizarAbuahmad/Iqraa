/**
 * Where a profile photo lives, by its key. New photos are private
 * (`user-avatars/`, `newAvatarKey` in r2.ts) and handed out as signed URLs;
 * photos stored before 2026-12-27 are in the public bucket under `avatars/`
 * and keep their public URL until they are moved.
 */
import { deleteObject, deletePublicObject, presignedGetUrl, publicUrl } from "./r2.ts";

/** Seven days, the longest an S3 signature may last. `/auth/me` signs afresh on every launch. */
export const AVATAR_URL_TTL_SECONDS = 7 * 24 * 60 * 60;

export function isPrivateAvatarKey(key: string): boolean {
  return key.startsWith("user-avatars/");
}

/** null key -> null url, so every response-building site can stay a one-liner. */
export async function avatarUrlFor(key: string | null): Promise<string | null> {
  if (!key) return null;
  return isPrivateAvatarKey(key) ? presignedGetUrl(key, AVATAR_URL_TTL_SECONDS) : publicUrl(key);
}

/** Deletes the object from whichever bucket holds it. */
export function deleteAvatarObject(key: string): Promise<void> {
  return isPrivateAvatarKey(key) ? deleteObject(key) : deletePublicObject(key);
}
