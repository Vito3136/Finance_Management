/**
 * Face ID tramite passkey (WebAuthn) verificate da Supabase Auth.
 *
 * - La passkey vive nel portachiavi iCloud dell'utente: sul dispositivo non si
 *   salva nessuna password, chiave o token.
 * - Supabase Auth genera le challenge, verifica le firme e restituisce una
 *   normale sessione (endpoint /auth/v1/passkeys/*).
 * - Le opzioni WebAuthn vengono richieste in anticipo, così al tocco del
 *   pulsante `navigator.credentials.get/create` parte subito e Safari su iOS
 *   apre Face ID senza perdere il "gesto utente".
 *
 * L'unico dato locale è `faceid_hint` ("1"/assente): un indizio per mostrare
 * il pulsante nella schermata di login, sincronizzato con il server a ogni
 * accesso. Non è un segreto e non concede alcun accesso.
 */

const HINT_KEY = 'faceid_hint';
const REENROLL_NOTICE_KEY = 'faceid_reenroll_notice';
const LEGACY_KEYS = ['faceid_cred_id', 'faceid_bundle', 'faceid_email'];

// Le challenge di Supabase scadono dopo 5 minuti: le rinnoviamo prima.
const OPTIONS_MAX_AGE_MS = 4 * 60 * 1000;

let preparedSignIn = null;     // { challengeId, publicKey, fetchedAt }
let preparedRegister = null;   // { challengeId, publicKey, fetchedAt }
let signInInFlight = null;
let registerInFlight = null;

// ---------- Utilità base64url ----------

function bufferToBase64Url(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(value) {
    const b64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const raw = atob(padded);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes.buffer;
}

// ---------- Conversione opzioni JSON <-> WebAuthn ----------

function parseRequestOptions(json) {
    const opts = { ...json, userVerification: 'required' };
    if (typeof PublicKeyCredential.parseRequestOptionsFromJSON === 'function') {
        return PublicKeyCredential.parseRequestOptionsFromJSON(opts);
    }
    const result = { ...opts, challenge: base64UrlToBuffer(opts.challenge) };
    if (opts.allowCredentials && opts.allowCredentials.length) {
        result.allowCredentials = opts.allowCredentials.map(c => ({ ...c, id: base64UrlToBuffer(c.id) }));
    } else {
        delete result.allowCredentials; // passkey rilevabili: iOS propone la passkey del sito
    }
    return result;
}

function parseCreationOptions(json) {
    const opts = {
        ...json,
        authenticatorSelection: {
            ...(json.authenticatorSelection || {}),
            authenticatorAttachment: 'platform',
            residentKey: 'required',
            requireResidentKey: true,
            userVerification: 'required'
        }
    };
    if (typeof PublicKeyCredential.parseCreationOptionsFromJSON === 'function') {
        return PublicKeyCredential.parseCreationOptionsFromJSON(opts);
    }
    const result = {
        ...opts,
        challenge: base64UrlToBuffer(opts.challenge),
        user: { ...opts.user, id: base64UrlToBuffer(opts.user.id) }
    };
    if (opts.excludeCredentials && opts.excludeCredentials.length) {
        result.excludeCredentials = opts.excludeCredentials.map(c => ({ ...c, id: base64UrlToBuffer(c.id) }));
    }
    return result;
}

function serializeAssertion(credential) {
    if (typeof credential.toJSON === 'function') return credential.toJSON();
    const r = credential.response;
    return {
        id: credential.id,
        rawId: credential.id,
        type: 'public-key',
        response: {
            authenticatorData: bufferToBase64Url(r.authenticatorData),
            clientDataJSON: bufferToBase64Url(r.clientDataJSON),
            signature: bufferToBase64Url(r.signature),
            userHandle: r.userHandle ? bufferToBase64Url(r.userHandle) : undefined
        },
        clientExtensionResults: credential.getClientExtensionResults(),
        authenticatorAttachment: credential.authenticatorAttachment || undefined
    };
}

function serializeAttestation(credential) {
    if (typeof credential.toJSON === 'function') return credential.toJSON();
    const r = credential.response;
    return {
        id: credential.id,
        rawId: credential.id,
        type: 'public-key',
        response: {
            attestationObject: bufferToBase64Url(r.attestationObject),
            clientDataJSON: bufferToBase64Url(r.clientDataJSON),
            transports: typeof r.getTransports === 'function' ? r.getTransports() : undefined
        },
        clientExtensionResults: credential.getClientExtensionResults(),
        authenticatorAttachment: credential.authenticatorAttachment || undefined
    };
}

function isFresh(prepared) {
    return !!prepared && (Date.now() - prepared.fetchedAt) < OPTIONS_MAX_AGE_MS;
}

function makeError(code, message, cause) {
    const err = new Error(message);
    err.code = code;
    if (cause) err.cause = cause;
    return err;
}

// ---------- Disponibilità, indizio locale e migrazione ----------

export async function isFaceIdAvailable() {
    try {
        if (!window.isSecureContext || !window.PublicKeyCredential || !navigator.credentials) return false;
        if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') return false;
        return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch (e) {
        return false;
    }
}

export function hasFaceIdHint() {
    return localStorage.getItem(HINT_KEY) === '1';
}

function setFaceIdHint(enabled) {
    if (enabled) localStorage.setItem(HINT_KEY, '1');
    else localStorage.removeItem(HINT_KEY);
}

/**
 * Rimuove i dati della vecchia implementazione (password cifrata in localStorage).
 * Restituisce true se ne ha trovati: in quel caso va proposto di riattivare Face ID.
 */
export function migrateLegacyFaceId() {
    const found = LEGACY_KEYS.some(k => localStorage.getItem(k) !== null);
    LEGACY_KEYS.forEach(k => localStorage.removeItem(k));
    if (found) localStorage.setItem(REENROLL_NOTICE_KEY, '1');
    return found;
}

export function needsReenrollNotice() {
    return localStorage.getItem(REENROLL_NOTICE_KEY) === '1';
}

export function clearReenrollNotice() {
    localStorage.removeItem(REENROLL_NOTICE_KEY);
}

// ---------- Stato lato server ----------

/** Elenco delle passkey dell'utente (richiede una sessione attiva). */
export async function listFaceIds(auth) {
    const { data, error } = await auth.passkey.list();
    if (error) throw error;
    return Array.isArray(data) ? data : [];
}

/** Legge dal server se l'utente ha almeno una passkey e aggiorna l'indizio locale. */
export async function syncFaceIdStatus(auth) {
    const passkeys = await listFaceIds(auth);
    setFaceIdHint(passkeys.length > 0);
    return passkeys.length > 0;
}

// ---------- Accesso ----------

/** Richiede in anticipo le opzioni di accesso (nessuna sessione necessaria). */
export async function prepareFaceIdSignIn(auth) {
    if (isFresh(preparedSignIn)) return preparedSignIn;
    if (signInInFlight) return signInInFlight;
    signInInFlight = (async () => {
        try {
            const { data, error } = await auth.passkey.startAuthentication();
            if (error || !data) throw error || makeError('options_failed', 'Opzioni di accesso non disponibili.');
            preparedSignIn = {
                challengeId: data.challenge_id,
                publicKey: parseRequestOptions(data.options),
                fetchedAt: Date.now()
            };
            return preparedSignIn;
        } finally {
            signInInFlight = null;
        }
    })();
    return signInInFlight;
}

/**
 * Accesso con Face ID: va chiamata direttamente nel gestore del tocco.
 * Restituisce { session, user } come signInWithPassword.
 */
export async function signInWithFaceId(auth) {
    // Usa le opzioni già pronte, così la richiesta WebAuthn parte subito dal gesto.
    const prepared = isFresh(preparedSignIn) ? preparedSignIn : await prepareFaceIdSignIn(auth);
    preparedSignIn = null; // ogni challenge è monouso

    let credential;
    try {
        credential = await navigator.credentials.get({ publicKey: prepared.publicKey });
    } catch (err) {
        // Annullato dall'utente o nessuna passkey: rinnova le opzioni per il prossimo tentativo.
        prepareFaceIdSignIn(auth).catch(() => {});
        throw err;
    }
    if (!credential) throw makeError('no_credential', 'Verifica biometrica annullata.');

    const { data, error } = await auth.passkey.verifyAuthentication({
        challengeId: prepared.challengeId,
        credential: serializeAssertion(credential)
    });

    if (error) {
        if (error.code === 'webauthn_credential_not_found' && typeof PublicKeyCredential.signalUnknownCredential === 'function') {
            // Passkey sconosciuta al server (es. creata dalla vecchia versione di Face ID
            // o eliminata dal menu): chiedi a iOS di rimuoverla dal portachiavi.
            // L'indizio locale resta: potrebbe esistere un'altra passkey valida.
            PublicKeyCredential.signalUnknownCredential({
                rpId: prepared.publicKey.rpId || location.hostname,
                credentialId: credential.id
            }).catch(() => {});
        }
        prepareFaceIdSignIn(auth).catch(() => {});
        throw error;
    }

    setFaceIdHint(true);
    return data;
}

// ---------- Registrazione ----------

/** Richiede in anticipo le opzioni di registrazione (serve una sessione attiva). */
export async function prepareFaceIdRegistration(auth) {
    if (isFresh(preparedRegister)) return preparedRegister;
    if (registerInFlight) return registerInFlight;
    registerInFlight = (async () => {
        try {
            const { data, error } = await auth.passkey.startRegistration();
            if (error || !data) throw error || makeError('options_failed', 'Opzioni di registrazione non disponibili.');
            preparedRegister = {
                challengeId: data.challenge_id,
                publicKey: parseCreationOptions(data.options),
                fetchedAt: Date.now()
            };
            return preparedRegister;
        } finally {
            registerInFlight = null;
        }
    })();
    return registerInFlight;
}

/** Crea la passkey sul dispositivo e la registra su Supabase. Da chiamare nel gestore del tocco. */
export async function registerFaceId(auth) {
    const prepared = isFresh(preparedRegister) ? preparedRegister : await prepareFaceIdRegistration(auth);
    preparedRegister = null;

    const credential = await navigator.credentials.create({ publicKey: prepared.publicKey });
    if (!credential) throw makeError('no_credential', 'Registrazione biometrica annullata.');

    const { data, error } = await auth.passkey.verifyRegistration({
        challengeId: prepared.challengeId,
        credential: serializeAttestation(credential)
    });
    if (error) throw error;

    setFaceIdHint(true);
    clearReenrollNotice();
    return data;
}

// ---------- Disattivazione ----------

/** Elimina tutte le passkey dell'utente dal server e azzera l'indizio locale. */
export async function removeAllFaceIds(auth) {
    const passkeys = await listFaceIds(auth);
    for (const pk of passkeys) {
        const { error } = await auth.passkey.delete({ passkeyId: pk.id });
        if (error) throw error;
    }
    setFaceIdHint(false);
    preparedSignIn = null;
    return passkeys.length;
}

export function forgetPreparedFaceIdOptions() {
    preparedSignIn = null;
    preparedRegister = null;
}
