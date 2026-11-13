CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT 'Guest Wanderer',
  avatar_path TEXT NOT NULL DEFAULT '',
  avatar_preset TEXT NOT NULL DEFAULT 'knight',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE TABLE public.notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  tags TEXT[] NOT NULL DEFAULT '{}',
  attachment_path TEXT NOT NULL DEFAULT '',
  attachment_name TEXT NOT NULL DEFAULT '',
  attachment_size BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notes TO authenticated;
GRANT ALL ON public.notes TO service_role;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own notes" ON public.notes FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE INDEX notes_user_updated_idx ON public.notes (user_id, updated_at DESC);

CREATE OR REPLACE FUNCTION public.create_cloudnotes_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  normalized_username TEXT;
BEGIN
  normalized_username := lower(coalesce(NEW.raw_user_meta_data ->> 'username', split_part(NEW.email, '@', 1)));
  IF normalized_username !~ '^[a-z0-9][a-z0-9._-]{2,31}$' THEN
    RAISE EXCEPTION 'Username must be 3 to 32 characters and use letters, numbers, dots, underscores, or hyphens.';
  END IF;
  INSERT INTO public.profiles (id, username, display_name)
  VALUES (NEW.id, normalized_username, coalesce(nullif(trim(NEW.raw_user_meta_data ->> 'display_name'), ''), normalized_username));
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_cloudnotes_profile
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.create_cloudnotes_profile();

CREATE POLICY "CloudNotes users read own files" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'cloudnotes-files' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "CloudNotes users upload own files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'cloudnotes-files' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "CloudNotes users update own files" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'cloudnotes-files' AND (storage.foldername(name))[1] = auth.uid()::text) WITH CHECK (bucket_id = 'cloudnotes-files' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "CloudNotes users delete own files" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'cloudnotes-files' AND (storage.foldername(name))[1] = auth.uid()::text);