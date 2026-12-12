-- ============================================================================
-- MÔNA AFRICA — Schéma SQL complet pour Supabase (PostgreSQL)
-- À coller et exécuter dans : Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Types ENUM (idempotents)
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('client', 'pro');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.account_status AS ENUM (
    'pending',    -- Compte / dossier en attente de validation
    'approved',   -- Compte approuvé et actif
    'rejected',   -- Demande refusée
    'suspended',  -- Compte suspendu temporairement
    'deleted'     -- Compte supprimé (soft delete)
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.expert_status AS ENUM (
    'none',       -- Pas encore demandé à devenir expert
    'pending',    -- Dossier expert en attente de validation
    'approved',   -- Expert validé
    'rejected'    -- Dossier expert refusé
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.user_level AS ENUM (
    'niveau_1_nouveau',           -- Téléphone vérifié (OTP)
    'niveau_2_profil_complet',    -- Profil client complété
    'niveau_3_expert_en_attente', -- Dossier expert soumis, en attente
    'niveau_4_expert_approuve',   -- Expert validé et actif
    'niveau_5_expert_confirme'    -- Expert vérifié / top prestataire
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.expert_gender AS ENUM ('Homme', 'Femme', 'Autre');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Table principale des utilisateurs : public.users
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,

  -- Identité & coordonnées (Cameroun +237 + 9 chiffres)
  phone TEXT NOT NULL CHECK (phone ~ '^\+2376[0-9]{8}$'),
  email TEXT,
  password_hash TEXT,
  first_name TEXT,
  last_name TEXT,
  city TEXT,
  district TEXT,
  language TEXT NOT NULL DEFAULT 'fr' CHECK (language IN ('fr', 'en')),
  profile_photo_path TEXT,

  -- Rôle, statut du compte et niveau
  role public.user_role NOT NULL DEFAULT 'client',
  account_status public.account_status NOT NULL DEFAULT 'approved',
  expert_status public.expert_status NOT NULL DEFAULT 'none',
  level_number SMALLINT NOT NULL DEFAULT 1 CHECK (level_number BETWEEN 1 AND 5),
  level_code public.user_level NOT NULL DEFAULT 'niveau_1_nouveau',

  -- Suivi de validation & suppression logique
  approved_at TIMESTAMPTZ,
  approved_by UUID,
  rejected_reason TEXT,
  deleted_at TIMESTAMPTZ,
  deleted_reason TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Un seul compte actif par téléphone et par email (permet la réinscription après suppression)
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_active_phone
  ON public.users (phone)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_active_email
  ON public.users (LOWER(email))
  WHERE email IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_users_account_status
  ON public.users (account_status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_users_expert_status
  ON public.users (expert_status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_users_level
  ON public.users (level_number, level_code)
  WHERE deleted_at IS NULL;

-- ----------------------------------------------------------------------------
-- 3. Table des dossiers « Devenir expert » : public.expert_applications
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expert_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,

  -- Informations personnelles & pro (étapes 1 & 2)
  email TEXT NOT NULL,
  professional_name TEXT NOT NULL CHECK (char_length(trim(professional_name)) >= 2),
  age SMALLINT NOT NULL CHECK (age BETWEEN 18 AND 100),
  gender public.expert_gender NOT NULL,

  -- Informations métier optionnelles (profil-1)
  trade TEXT,
  experience_years SMALLINT CHECK (experience_years IS NULL OR experience_years >= 0),
  zones TEXT[],
  description TEXT,

  -- Pièces & photos (étapes 1, 3 & 4 — chemins dans Supabase Storage)
  profile_photo_path TEXT NOT NULL,      -- Selfie caméra avant
  cni_recto_path TEXT NOT NULL,
  cni_verso_path TEXT NOT NULL,
  neighborhood_proof_path TEXT NOT NULL, -- Facture ENEO / Camwater
  professional_doc_path TEXT NOT NULL,   -- Diplôme / attestation / registre
  portfolio_photo_1_path TEXT NOT NULL,
  portfolio_photo_2_path TEXT NOT NULL,
  portfolio_photo_3_path TEXT NOT NULL,

  -- Validation administrateur
  status public.expert_status NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID,
  deleted_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expert_applications_status
  ON public.expert_applications (status, created_at DESC)
  WHERE deleted_at IS NULL;

-- ----------------------------------------------------------------------------
-- 4. Table des codes OTP SMS (pour persistance Postgres si besoin)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.otp_codes (
  id BIGSERIAL PRIMARY KEY,
  phone TEXT NOT NULL CHECK (phone ~ '^\+2376[0-9]{8}$'),
  otp_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0,
  ip INET,
  sent_ok BOOLEAN NOT NULL DEFAULT FALSE,
  consumed_at TIMESTAMPTZ,
  invalidated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_phone_created
  ON public.otp_codes (phone, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_otp_expires
  ON public.otp_codes (expires_at);

-- ----------------------------------------------------------------------------
-- 5. Journal d'audit des comptes (attentes, approbations, niveaux, suppressions)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.account_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (
    action IN (
      'expert_submitted',
      'approved',
      'rejected',
      'suspended',
      'level_changed',
      'soft_deleted',
      'restored'
    )
  ),
  previous_status TEXT,
  new_status TEXT,
  reason TEXT,
  actor_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_user_created
  ON public.account_audit_logs (user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. Fonctions & Triggers automatiques
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_expert_applications_updated_at ON public.expert_applications;
CREATE TRIGGER trg_expert_applications_updated_at
  BEFORE UPDATE ON public.expert_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Synchronise automatiquement public.users quand un dossier expert est soumis/approuvé/refusé
CREATE OR REPLACE FUNCTION public.sync_user_from_expert_application()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'pending' THEN
    UPDATE public.users
    SET
      email = NEW.email,
      role = 'pro',
      expert_status = 'pending',
      account_status = 'pending',
      level_number = GREATEST(level_number, 3),
      level_code = 'niveau_3_expert_en_attente',
      profile_photo_path = NEW.profile_photo_path,
      rejected_reason = NULL
    WHERE id = NEW.user_id AND deleted_at IS NULL;

  ELSIF NEW.status = 'approved' THEN
    UPDATE public.users
    SET
      email = NEW.email,
      role = 'pro',
      expert_status = 'approved',
      account_status = 'approved',
      level_number = GREATEST(level_number, 4),
      level_code = CASE
        WHEN level_number >= 5 THEN 'niveau_5_expert_confirme'::public.user_level
        ELSE 'niveau_4_expert_approuve'::public.user_level
      END,
      profile_photo_path = NEW.profile_photo_path,
      approved_at = COALESCE(approved_at, NOW()),
      approved_by = COALESCE(NEW.reviewed_by, approved_by),
      rejected_reason = NULL
    WHERE id = NEW.user_id AND deleted_at IS NULL;

  ELSIF NEW.status = 'rejected' THEN
    UPDATE public.users
    SET
      expert_status = 'rejected',
      account_status = 'rejected',
      level_number = 2,
      level_code = 'niveau_2_profil_complet',
      rejected_reason = NEW.rejection_reason
    WHERE id = NEW.user_id AND deleted_at IS NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_user_expert_application ON public.expert_applications;
CREATE TRIGGER trg_sync_user_expert_application
  AFTER INSERT OR UPDATE OF status, email, profile_photo_path, rejection_reason
  ON public.expert_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_user_from_expert_application();

-- ----------------------------------------------------------------------------
-- 7. Fonctions de gestion Admin (approuver, refuser, niveau, supprimer, restaurer)
-- ----------------------------------------------------------------------------

-- Approuver un compte en attente
CREATE OR REPLACE FUNCTION public.approve_expert_account(
  p_user_id UUID,
  p_admin_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev_status TEXT;
BEGIN
  SELECT account_status::TEXT INTO v_prev_status
  FROM public.users
  WHERE id = p_user_id AND deleted_at IS NULL;

  IF v_prev_status IS NULL THEN
    RAISE EXCEPTION 'Utilisateur introuvable ou déjà supprimé';
  END IF;

  UPDATE public.expert_applications
  SET
    status = 'approved',
    rejection_reason = NULL,
    reviewed_at = NOW(),
    reviewed_by = p_admin_id
  WHERE user_id = p_user_id AND deleted_at IS NULL;

  IF NOT FOUND THEN
    UPDATE public.users
    SET
      account_status = 'approved',
      approved_at = NOW(),
      approved_by = p_admin_id,
      rejected_reason = NULL
    WHERE id = p_user_id;
  END IF;

  INSERT INTO public.account_audit_logs (
    user_id, action, previous_status, new_status, actor_id
  ) VALUES (
    p_user_id, 'approved', v_prev_status, 'approved', p_admin_id
  );
END;
$$;

-- Refuser un dossier expert en attente
CREATE OR REPLACE FUNCTION public.reject_expert_account(
  p_user_id UUID,
  p_reason TEXT DEFAULT 'Documents incomplets ou illisibles',
  p_admin_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev_status TEXT;
BEGIN
  SELECT account_status::TEXT INTO v_prev_status
  FROM public.users
  WHERE id = p_user_id AND deleted_at IS NULL;

  IF v_prev_status IS NULL THEN
    RAISE EXCEPTION 'Utilisateur introuvable ou déjà supprimé';
  END IF;

  UPDATE public.expert_applications
  SET
    status = 'rejected',
    rejection_reason = p_reason,
    reviewed_at = NOW(),
    reviewed_by = p_admin_id
  WHERE user_id = p_user_id AND deleted_at IS NULL;

  IF NOT FOUND THEN
    UPDATE public.users
    SET
      account_status = 'rejected',
      rejected_reason = p_reason
    WHERE id = p_user_id;
  END IF;

  INSERT INTO public.account_audit_logs (
    user_id, action, previous_status, new_status, reason, actor_id
  ) VALUES (
    p_user_id, 'rejected', v_prev_status, 'rejected', p_reason, p_admin_id
  );
END;
$$;

-- Changer le niveau d'un utilisateur (1 à 5)
CREATE OR REPLACE FUNCTION public.set_user_level(
  p_user_id UUID,
  p_level SMALLINT,
  p_admin_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code public.user_level;
  v_prev_level SMALLINT;
BEGIN
  SELECT level_number INTO v_prev_level
  FROM public.users
  WHERE id = p_user_id AND deleted_at IS NULL;

  IF v_prev_level IS NULL THEN
    RAISE EXCEPTION 'Utilisateur introuvable ou supprimé';
  END IF;

  v_code := CASE p_level
    WHEN 1 THEN 'niveau_1_nouveau'::public.user_level
    WHEN 2 THEN 'niveau_2_profil_complet'::public.user_level
    WHEN 3 THEN 'niveau_3_expert_en_attente'::public.user_level
    WHEN 4 THEN 'niveau_4_expert_approuve'::public.user_level
    WHEN 5 THEN 'niveau_5_expert_confirme'::public.user_level
    ELSE NULL
  END;

  IF v_code IS NULL THEN
    RAISE EXCEPTION 'Niveau invalide (attendu : 1 à 5)';
  END IF;

  UPDATE public.users
  SET level_number = p_level, level_code = v_code
  WHERE id = p_user_id;

  INSERT INTO public.account_audit_logs (
    user_id, action, previous_status, new_status, actor_id
  ) VALUES (
    p_user_id, 'level_changed', v_prev_level::TEXT, p_level::TEXT, p_admin_id
  );
END;
$$;

-- Supprimer un compte (suppression logique traçable / soft delete)
CREATE OR REPLACE FUNCTION public.soft_delete_user(
  p_user_id UUID,
  p_reason TEXT DEFAULT 'Suppression demandée',
  p_admin_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev_status TEXT;
BEGIN
  SELECT account_status::TEXT INTO v_prev_status
  FROM public.users
  WHERE id = p_user_id AND deleted_at IS NULL;

  IF v_prev_status IS NULL THEN
    RAISE EXCEPTION 'Utilisateur introuvable ou déjà supprimé';
  END IF;

  UPDATE public.users
  SET
    account_status = 'deleted',
    deleted_at = NOW(),
    deleted_reason = p_reason
  WHERE id = p_user_id;

  UPDATE public.expert_applications
  SET deleted_at = NOW()
  WHERE user_id = p_user_id AND deleted_at IS NULL;

  INSERT INTO public.account_audit_logs (
    user_id, action, previous_status, new_status, reason, actor_id
  ) VALUES (
    p_user_id, 'soft_deleted', v_prev_status, 'deleted', p_reason, p_admin_id
  );
END;
$$;

-- Restaurer un compte supprimé
CREATE OR REPLACE FUNCTION public.restore_user(
  p_user_id UUID,
  p_admin_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_expert_status public.expert_status;
  v_target_status public.account_status;
BEGIN
  SELECT expert_status INTO v_expert_status
  FROM public.users
  WHERE id = p_user_id AND deleted_at IS NOT NULL;

  IF v_expert_status IS NULL THEN
    RAISE EXCEPTION 'Compte supprimé introuvable';
  END IF;

  v_target_status := CASE
    WHEN v_expert_status = 'pending' THEN 'pending'::public.account_status
    WHEN v_expert_status = 'rejected' THEN 'rejected'::public.account_status
    ELSE 'approved'::public.account_status
  END;

  UPDATE public.users
  SET
    account_status = v_target_status,
    deleted_at = NULL,
    deleted_reason = NULL
  WHERE id = p_user_id;

  UPDATE public.expert_applications
  SET deleted_at = NULL
  WHERE user_id = p_user_id;

  INSERT INTO public.account_audit_logs (
    user_id, action, previous_status, new_status, actor_id
  ) VALUES (
    p_user_id, 'restored', 'deleted', v_target_status::TEXT, p_admin_id
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. Vues pratiques pour suivre les comptes (en attente, approuvés, supprimés)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_users_pending
WITH (security_invoker = true) AS
SELECT
  u.id,
  u.phone,
  u.email,
  u.first_name,
  u.last_name,
  u.city,
  u.district,
  u.role,
  u.account_status,
  u.expert_status,
  u.level_number,
  u.level_code,
  ea.professional_name,
  ea.age,
  ea.gender,
  ea.profile_photo_path,
  ea.cni_recto_path,
  ea.cni_verso_path,
  ea.neighborhood_proof_path,
  ea.professional_doc_path,
  ea.portfolio_photo_1_path,
  ea.portfolio_photo_2_path,
  ea.portfolio_photo_3_path,
  u.created_at,
  ea.updated_at AS application_submitted_at
FROM public.users u
LEFT JOIN public.expert_applications ea ON ea.user_id = u.id
WHERE u.deleted_at IS NULL
  AND (u.account_status = 'pending' OR u.expert_status = 'pending');

CREATE OR REPLACE VIEW public.v_users_approved
WITH (security_invoker = true) AS
SELECT
  u.id,
  u.phone,
  u.email,
  u.first_name,
  u.last_name,
  u.city,
  u.district,
  u.role,
  u.account_status,
  u.expert_status,
  u.level_number,
  u.level_code,
  u.profile_photo_path,
  ea.professional_name,
  u.approved_at,
  u.created_at
FROM public.users u
LEFT JOIN public.expert_applications ea ON ea.user_id = u.id
WHERE u.deleted_at IS NULL
  AND u.account_status = 'approved';

CREATE OR REPLACE VIEW public.v_users_deleted
WITH (security_invoker = true) AS
SELECT
  u.id,
  u.phone,
  u.email,
  u.first_name,
  u.last_name,
  u.role,
  u.level_number,
  u.level_code,
  u.deleted_at,
  u.deleted_reason,
  u.created_at
FROM public.users u
WHERE u.deleted_at IS NOT NULL OR u.account_status = 'deleted';

-- ----------------------------------------------------------------------------
-- 9. Sécurité Row Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expert_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_audit_logs ENABLE ROW LEVEL SECURITY;

-- L'utilisateur connecté voit uniquement son propre profil non supprimé
DROP POLICY IF EXISTS "users_select_own" ON public.users;
CREATE POLICY "users_select_own"
  ON public.users FOR SELECT
  TO authenticated
  USING (auth.uid() = auth_user_id AND deleted_at IS NULL);

-- L'utilisateur connecté ne peut modifier que ses infos de base (pas son statut/niveau)
DROP POLICY IF EXISTS "users_update_own" ON public.users;
CREATE POLICY "users_update_own"
  ON public.users FOR UPDATE
  TO authenticated
  USING (auth.uid() = auth_user_id AND deleted_at IS NULL)
  WITH CHECK (auth.uid() = auth_user_id AND deleted_at IS NULL);

REVOKE UPDATE ON public.users FROM authenticated;
GRANT UPDATE (
  first_name, last_name, city, district, language, profile_photo_path
) ON public.users TO authenticated;

-- L'utilisateur connecté peut voir et soumettre son propre dossier expert
DROP POLICY IF EXISTS "expert_app_select_own" ON public.expert_applications;
CREATE POLICY "expert_app_select_own"
  ON public.expert_applications FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = expert_applications.user_id
        AND u.auth_user_id = auth.uid()
        AND u.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "expert_app_insert_own" ON public.expert_applications;
CREATE POLICY "expert_app_insert_own"
  ON public.expert_applications FOR INSERT
  TO authenticated
  WITH CHECK (
    status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = expert_applications.user_id
        AND u.auth_user_id = auth.uid()
        AND u.deleted_at IS NULL
    )
  );

-- Note : les tables otp_codes et account_audit_logs n'ont aucune policy pour anon/authenticated,
-- elles sont uniquement accessibles via service_role (votre backend sécurisé).

-- Limiter l'exécution des fonctions admin et des vues au rôle serveur / SQL Editor uniquement
REVOKE ALL ON FUNCTION public.approve_expert_account(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reject_expert_account(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_user_level(UUID, SMALLINT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.soft_delete_user(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.restore_user(UUID, UUID) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.approve_expert_account(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.reject_expert_account(UUID, TEXT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_user_level(UUID, SMALLINT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.soft_delete_user(UUID, TEXT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.restore_user(UUID, UUID) TO service_role;

REVOKE ALL ON public.v_users_pending, public.v_users_approved, public.v_users_deleted FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.v_users_pending, public.v_users_approved, public.v_users_deleted TO service_role;

-- ----------------------------------------------------------------------------
-- 10. Bucket Supabase Storage privé pour selfies, CNI et réalisations
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'mona-documents',
  'mona-documents',
  FALSE,
  10485760, -- 10 Mo max par fichier
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "storage_own_folder_insert" ON storage.objects;
CREATE POLICY "storage_own_folder_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'mona-documents'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

DROP POLICY IF EXISTS "storage_own_folder_select" ON storage.objects;
CREATE POLICY "storage_own_folder_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'mona-documents'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

DROP POLICY IF EXISTS "storage_own_folder_delete" ON storage.objects;
CREATE POLICY "storage_own_folder_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'mona-documents'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );
