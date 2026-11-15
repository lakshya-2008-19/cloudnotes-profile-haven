import {
  getProfile,
  hasProfile,
  saveProfile,
  type AuthMode,
  type AvatarPreset,
  type Profile,
} from "@/lib/cloudnotes";
import { request, usesCloudNotes } from "@/lib/notes-service";

/**
 * Profile (display name + avatar) sync.
 *
 * Account sessions keep the profile in Supabase through /api/profile so it follows the account
 * to every device; the browser keeps a copy for instant loading. Local and guest profiles
 * stay in this browser only.
 */

interface ApiProfile {
  name: string;
  preset: AvatarPreset;
  avatar: string;
}

async function fetchCloudProfile(): Promise<Profile | null> {
  const payload = await request<{ profile: ApiProfile | null }>("/api/profile");
  return payload?.profile ?? null;
}

async function putCloudProfile(profile: Profile): Promise<Profile> {
  const payload = await request<{ profile: ApiProfile }>("/api/profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  if (!payload) return profile;
  return {
    name: payload.profile.name,
    preset: payload.profile.preset,
    avatar: payload.profile.avatar,
  };
}

/**
 * Called when the dashboard opens. For Account sessions the cloud profile wins and is copied
 * into this browser; if the account has no cloud profile yet, this browser's profile is
 * uploaded as the starting point. Other modes just return the local profile.
 */
export async function syncProfileOnLoad(mode: AuthMode | undefined): Promise<Profile> {
  if (!usesCloudNotes(mode)) return getProfile();
  const cloud = await fetchCloudProfile();
  if (cloud) {
    saveProfile(cloud);
    return cloud;
  }
  if (hasProfile()) {
    const saved = await putCloudProfile(getProfile());
    saveProfile(saved);
    return saved;
  }
  return getProfile();
}

/** Save the edited profile: to the account for Account sessions, then to this browser. */
export async function saveProfileEverywhere(
  mode: AuthMode | undefined,
  profile: Profile,
): Promise<Profile> {
  const saved = usesCloudNotes(mode) ? await putCloudProfile(profile) : profile;
  saveProfile(saved);
  return saved;
}
