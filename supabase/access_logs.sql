-- Cronologia accessi (voce di menu "Cronologia accessi")
-- Da eseguire dopo security_logs.sql. Si può rieseguire senza effetti collaterali.
--
-- * Accessi riusciti: li scrive il database con un trigger su Supabase Auth, non l'app.
--   Nessun client può quindi inventarli, modificarli o cancellarli.
-- * Tentativi falliti: li segnala l'app (security_logs); IP e orario li mette il server.

BEGIN;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 1. Accessi riusciti
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.access_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    session_id UUID NOT NULL, -- senza foreign key: la riga deve restare dopo il logout
    method TEXT NOT NULL,     -- 'password', 'passkey', ...
    ip TEXT,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (session_id, method)
);

CREATE INDEX IF NOT EXISTS access_logs_user_created_idx
    ON public.access_logs (user_id, created_at DESC);

-- Nessun accesso diretto dal client: si legge solo con get_access_history()
ALTER TABLE public.access_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.access_logs FROM PUBLIC, anon, authenticated;

-- mfa_amr_claims riceve una riga per ogni accesso, con il metodo usato
CREATE OR REPLACE FUNCTION private.log_successful_access()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.access_logs (user_id, session_id, method, ip, user_agent, created_at)
    SELECT s.user_id, s.id, NEW.authentication_method, host(s.ip), left(s.user_agent, 400), NEW.created_at
    FROM auth.sessions s
    WHERE s.id = NEW.session_id
    ON CONFLICT (session_id, method) DO NOTHING;
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    -- Un errore nel registro non deve mai impedire il login
    RAISE WARNING 'access_logs: %', SQLERRM;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.log_successful_access() FROM PUBLIC;

DROP TRIGGER IF EXISTS log_successful_access ON auth.mfa_amr_claims;
CREATE TRIGGER log_successful_access
    AFTER INSERT ON auth.mfa_amr_claims
    FOR EACH ROW EXECUTE FUNCTION private.log_successful_access();

-- Recupera le sessioni ancora aperte (gli accessi precedenti non sono ricostruibili)
INSERT INTO public.access_logs (user_id, session_id, method, ip, user_agent, created_at)
SELECT s.user_id, s.id, a.authentication_method, host(s.ip), left(s.user_agent, 400), a.created_at
FROM auth.sessions s
JOIN auth.mfa_amr_claims a ON a.session_id = s.id
ON CONFLICT (session_id, method) DO NOTHING;

-- ---------------------------------------------------------------------
-- 2. Tentativi falliti
--    Ad anon mancava il permesso INSERT: i tentativi non venivano salvati.
-- ---------------------------------------------------------------------
ALTER TABLE public.security_logs ADD COLUMN IF NOT EXISTS ip TEXT;

REVOKE ALL ON public.security_logs FROM PUBLIC, anon, authenticated;
GRANT INSERT (attempted_email, failed_count, is_locked, user_agent)
    ON public.security_logs TO anon;

-- La lettura passa da get_access_history()
DROP POLICY IF EXISTS "Allow authenticated read security logs" ON public.security_logs;

CREATE OR REPLACE FUNCTION private.stamp_security_log()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    headers json := nullif(current_setting('request.headers', true), '')::json;
BEGIN
    NEW.created_at := now();
    NEW.ip := left(coalesce(
        headers ->> 'cf-connecting-ip',
        trim(split_part(headers ->> 'x-forwarded-for', ',', 1))
    ), 45);
    NEW.attempted_email := left(NEW.attempted_email, 254);
    NEW.user_agent := left(NEW.user_agent, 400);
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.stamp_security_log() FROM PUBLIC;

DROP TRIGGER IF EXISTS stamp_security_log ON public.security_logs;
CREATE TRIGGER stamp_security_log
    BEFORE INSERT ON public.security_logs
    FOR EACH ROW EXECUTE FUNCTION private.stamp_security_log();

-- ---------------------------------------------------------------------
-- 3. Lettura dall'app: solo i dati dell'utente autenticato.
--    I tentativi falliti con un'altra email si vedono solo finché l'app ha un
--    unico utente: con più utenti ognuno vede soltanto quelli sulla propria email.
-- ---------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_access_history();
CREATE FUNCTION public.get_access_history()
RETURNS TABLE (
    kind TEXT,            -- 'success' | 'failed'
    created_at TIMESTAMPTZ,
    method TEXT,
    ip TEXT,
    user_agent TEXT,
    is_current BOOLEAN,   -- sessione da cui si sta leggendo
    is_active BOOLEAN,    -- sessione ancora aperta
    is_locked BOOLEAN,    -- tentativo che ha attivato il blocco
    attempted_email TEXT  -- email digitata (solo tentativi falliti)
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    (SELECT 'success', l.created_at, l.method, l.ip, l.user_agent,
            l.session_id::text = coalesce(auth.jwt() ->> 'session_id', ''),
            EXISTS (SELECT 1 FROM auth.sessions s
                    WHERE s.id = l.session_id AND (s.not_after IS NULL OR s.not_after > now())),
            false, NULL
     FROM public.access_logs l
     WHERE l.user_id = auth.uid()
     ORDER BY l.created_at DESC
     LIMIT 100)
    UNION ALL
    (SELECT 'failed', f.created_at, 'password', f.ip, f.user_agent,
            false, false, coalesce(f.is_locked, false), f.attempted_email
     FROM public.security_logs f
     JOIN auth.users u ON u.id = auth.uid()
     WHERE lower(u.email) = lower(trim(f.attempted_email))
        OR (SELECT count(*) FROM auth.users) = 1
     ORDER BY f.created_at DESC
     LIMIT 100)
    ORDER BY 2 DESC;
$$;

REVOKE ALL ON FUNCTION public.get_access_history() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_access_history() TO authenticated;

COMMIT;
