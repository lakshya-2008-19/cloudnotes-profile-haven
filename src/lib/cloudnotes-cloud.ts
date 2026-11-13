import { supabase } from "@/integrations/supabase/client";
import type { Note } from "@/lib/cloudnotes";
import type { NoteAttachment } from "@/lib/note-attachments";
import type { Tables } from "@/integrations/supabase/types";
import type { Profile } from "@/lib/cloudnotes";

type CloudNote = Tables<"notes">;

function toNote(row: CloudNote, attachmentUrl = ""): Note {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    body: row.body,
    tags: row.tags,
    updatedAt: new Date(row.updated_at).getTime(),
    ...(row.attachment_path && attachmentUrl
      ? {
          attachment: {
            name: row.attachment_name,
            size: row.attachment_size,
            dataUrl: attachmentUrl,
          },
        }
      : {}),
  };
}

async function requireUserId() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Please sign in again to continue.");
  return data.user.id;
}

async function uploadDataUrl(path: string, dataUrl: string, contentType?: string) {
  const response = await fetch(dataUrl);
  const file = await response.blob();
  const { error } = await supabase.storage.from("cloudnotes-files").upload(path, file, {
    contentType: contentType ?? file.type,
    upsert: false,
  });
  if (error) throw error;
}

async function signedFileUrl(path: string) {
  const { data, error } = await supabase.storage
    .from("cloudnotes-files")
    .createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}

export async function getCloudNotes(): Promise<Note[]> {
  const { data, error } = await supabase
    .from("notes")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return Promise.all(
    data.map(async (row) =>
      toNote(row, row.attachment_path ? await signedFileUrl(row.attachment_path) : ""),
    ),
  );
}

export async function addCloudNote(
  input: Pick<Note, "title" | "category" | "body" | "tags" | "attachment">,
) {
  const userId = await requireUserId();
  let attachmentPath = "";
  if (input.attachment?.dataUrl.startsWith("data:")) {
    const extension = input.attachment.name.split(".").pop()?.toLowerCase() || "file";
    attachmentPath = `${userId}/notes/${crypto.randomUUID()}.${extension}`;
    await uploadDataUrl(attachmentPath, input.attachment.dataUrl);
  }

  const { data, error } = await supabase
    .from("notes")
    .insert({
      user_id: userId,
      title: input.title,
      category: input.category,
      body: input.body,
      tags: input.tags,
      attachment_path: attachmentPath,
      attachment_name: attachmentPath ? input.attachment?.name ?? "" : "",
      attachment_size: attachmentPath ? input.attachment?.size ?? 0 : 0,
    })
    .select("*")
    .single();

  if (error) {
    if (attachmentPath) await supabase.storage.from("cloudnotes-files").remove([attachmentPath]);
    throw error;
  }
  const attachmentUrl = attachmentPath ? await signedFileUrl(attachmentPath) : "";
  return toNote(data, attachmentUrl);
}

export async function deleteCloudNote(id: string) {
  const { data: existing, error: readError } = await supabase
    .from("notes")
    .select("attachment_path")
    .eq("id", id)
    .maybeSingle();
  if (readError) throw readError;

  const { error } = await supabase.from("notes").delete().eq("id", id);
  if (error) throw error;
  if (existing?.attachment_path) {
    const { error: storageError } = await supabase.storage
      .from("cloudnotes-files")
      .remove([existing.attachment_path]);
    if (storageError) throw storageError;
  }
}

export async function getCloudProfile(): Promise<Profile> {
  const { data, error } = await supabase.from("profiles").select("*").single();
  if (error) throw error;
  return {
    name: data.display_name,
    avatar: data.avatar_path ? await signedFileUrl(data.avatar_path) : "",
    avatarPath: data.avatar_path,
    preset: data.avatar_preset as Profile["preset"],
  };
}

export async function saveCloudProfile(profile: Profile): Promise<Profile> {
  const userId = await requireUserId();
  let avatarPath = profile.avatarPath ?? "";
  if (profile.avatar.startsWith("data:")) {
    const mimeType = profile.avatar.match(/^data:([^;]+);/)?.[1] ?? "image/jpeg";
    const extension = mimeType.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
    avatarPath = `${userId}/avatars/${crypto.randomUUID()}.${extension}`;
    await uploadDataUrl(avatarPath, profile.avatar, mimeType);
  } else if (!profile.avatar) {
    avatarPath = "";
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: profile.name.trim() || "Guest Wanderer",
      avatar_path: avatarPath,
      avatar_preset: profile.preset,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);
  if (error) {
    if (avatarPath && avatarPath !== profile.avatarPath) {
      await supabase.storage.from("cloudnotes-files").remove([avatarPath]);
    }
    throw error;
  }

  if (profile.avatarPath && profile.avatarPath !== avatarPath) {
    const { error: storageError } = await supabase.storage
      .from("cloudnotes-files")
      .remove([profile.avatarPath]);
    if (storageError) throw storageError;
  }

  return {
    ...profile,
    name: profile.name.trim() || "Guest Wanderer",
    avatar: avatarPath ? await signedFileUrl(avatarPath) : "",
    avatarPath,
  };
}

export type CloudAttachment = NoteAttachment;