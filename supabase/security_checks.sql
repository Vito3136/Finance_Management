-- Controlli di sicurezza da eseguire nell'SQL Editor della dashboard di Supabase.
-- Le sezioni 1-3 sono SOLO LETTURA. La sezione 4 (logout globale) modifica dati:
-- eseguila una sola volta, dopo il rilascio della nuova versione con le passkey.

-- =====================================================================
-- 1. RLS: tutte le tabelle dello schema public devono avere RLS attivo
--    (rls_attivo = true). Le righe con rls_attivo = false sono un problema.
-- =====================================================================
SELECT c.relname                AS tabella,
       c.relrowsecurity         AS rls_attivo,
       c.relforcerowsecurity    AS rls_forzato,
       (SELECT count(*) FROM pg_policies p
         WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS numero_policy
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
ORDER BY c.relrowsecurity, c.relname;

-- =====================================================================
-- 2. Policy: ogni policy delle tabelle con dati personali deve limitare
--    l'accesso a auth.uid() (colonne "usando" / "controllo").
--    Eccezione attesa: security_logs (INSERT anonimo per i tentativi falliti).
-- =====================================================================
SELECT tablename      AS tabella,
       policyname     AS policy,
       cmd            AS comando,
       roles          AS ruoli,
       qual           AS usando,
       with_check     AS controllo
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

-- Policy sospette: nessun riferimento a auth.uid()
SELECT tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND coalesce(qual, '') NOT ILIKE '%auth.uid()%'
  AND coalesce(with_check, '') NOT ILIKE '%auth.uid()%';

-- Viste nello schema public (le viste non applicano RLS se non sono security_invoker)
SELECT c.relname AS vista, c.reloptions AS opzioni
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'v';

-- =====================================================================
-- 3. Accessi anomali
-- =====================================================================
-- 3a. Tentativi di accesso falliti registrati dall'app (ultimi 90 giorni)
SELECT created_at, attempted_email, failed_count, is_locked, user_agent
FROM public.security_logs
WHERE created_at > now() - interval '90 days'
ORDER BY created_at DESC;

-- 3b. Accessi riusciti e altri eventi di Supabase Auth (ultimi 90 giorni)
SELECT created_at,
       ip_address,
       payload ->> 'action'      AS azione,
       payload ->> 'actor_username' AS utente,
       payload -> 'traits'       AS dettagli
FROM auth.audit_log_entries
WHERE created_at > now() - interval '90 days'
ORDER BY created_at DESC
LIMIT 500;

-- 3c. Sessioni attive (dispositivo, IP, ultimo aggiornamento)
SELECT s.id, u.email, s.created_at, s.updated_at, s.refreshed_at, s.user_agent, s.ip, s.aal
FROM auth.sessions s
JOIN auth.users u ON u.id = s.user_id
ORDER BY s.updated_at DESC NULLS LAST;

-- 3d. Ultima modifica di password / email dell'utente
SELECT email, last_sign_in_at, updated_at, email_change, email_change_sent_at, recovery_sent_at
FROM auth.users;

-- =====================================================================
-- 4. LOGOUT GLOBALE (MODIFICA DATI) - equivale a signOut({ scope: 'global' })
--    Revoca tutte le sessioni e i refresh token. I token di accesso già emessi
--    restano validi fino alla scadenza (di default 1 ora).
--    Togli il commento ed esegui una sola volta, dopo il rilascio.
-- =====================================================================
-- DELETE FROM auth.sessions;
