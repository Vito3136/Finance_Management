/**
 * Cronologia accessi (voce del menu laterale).
 *
 * I dati arrivano dalla funzione Postgres get_access_history(), che restituisce
 * solo gli accessi dell'utente autenticato (vedi supabase/access_logs.sql).
 * IP e user agent provengono dall'esterno: si scrivono sempre con textContent.
 */

/** Riassume lo user agent. La versione di iOS non si mostra: Safari la dichiara bloccata. */
export function describeDevice(userAgent) {
    const ua = userAgent || '';
    const device = /iPhone/.test(ua) ? 'iPhone'
        : /iPad/.test(ua) ? 'iPad'
        : /Android/.test(ua) ? 'Android'
        : /Macintosh/.test(ua) ? 'Mac'
        : /Windows/.test(ua) ? 'Windows'
        : /Linux/.test(ua) ? 'Linux'
        : '';

    const browsers = [
        [/(?:Edg|EdgiOS|EdgA)\/([\d]+)/, 'Edge'],
        [/(?:Firefox|FxiOS)\/([\d]+)/, 'Firefox'],
        [/(?:Chrome|CriOS)\/([\d]+)/, 'Chrome'],
        [/Version\/([\d.]+).*Safari/, 'Safari']
    ];
    let browser = '';
    for (const [pattern, name] of browsers) {
        const match = ua.match(pattern);
        if (match) {
            browser = `${name} ${match[1]}`;
            break;
        }
    }
    return [device, browser].filter(Boolean).join(' · ');
}

function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
}

function renderEntry(entry, t, locale) {
    const failed = entry.kind === 'failed';
    const item = element('div', `access-item${failed ? ' access-item-failed' : ''}`);

    const icon = failed ? 'ph-shield-warning' : entry.method === 'passkey' ? 'ph-user-focus' : 'ph-key';
    item.appendChild(element('i', `ph ${icon} access-item-icon`));

    const info = element('div', 'access-item-info');
    let title = t('access_method_other');
    if (failed) title = t('access_failed');
    else if (entry.method === 'passkey') title = t('access_method_passkey');
    else if (entry.method === 'password') title = t('access_method_password');
    info.appendChild(element('div', 'access-item-title', title));

    info.appendChild(element('div', 'access-item-line', new Date(entry.created_at).toLocaleString(locale, {
        weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
    })));
    info.appendChild(element('div', 'access-item-line', describeDevice(entry.user_agent) || t('access_unknown_device')));
    if (failed && entry.attempted_email) {
        info.appendChild(element('div', 'access-item-line', `${t('access_attempted_email')}: ${entry.attempted_email}`));
    }
    info.appendChild(element('div', 'access-item-line', `IP: ${entry.ip || t('access_unknown_ip')}`));

    let badge = '';
    if (entry.is_current) badge = t('access_badge_current');
    else if (entry.is_active) badge = t('access_badge_active');
    else if (entry.is_locked) badge = t('access_badge_locked');
    if (badge) info.appendChild(element('span', 'access-item-badge', badge));

    if (entry.user_agent) {
        const details = element('details', 'access-item-details');
        details.appendChild(element('summary', '', t('access_details')));
        details.appendChild(element('div', '', entry.user_agent));
        info.appendChild(details);
    }

    item.appendChild(info);
    return item;
}

function showMessage(listEl, text) {
    listEl.replaceChildren(element('p', 'access-message', text));
}

let lastRequest = 0;

/** fetchEntries: funzione che restituisce { data, error } come le query Supabase. */
export async function showAccessHistory(listEl, fetchEntries, t, locale) {
    const request = ++lastRequest;
    showMessage(listEl, t('access_loading'));

    let data = null;
    let error = null;
    try {
        ({ data, error } = await fetchEntries());
    } catch (err) {
        error = err;
    }
    if (request !== lastRequest) return; // superata da una richiesta più recente

    if (error) {
        console.error('Cronologia accessi non disponibile:', error);
        showMessage(listEl, t('access_error'));
    } else if (!data || data.length === 0) {
        showMessage(listEl, t('access_empty'));
    } else {
        listEl.replaceChildren(...data.map(entry => renderEntry(entry, t, locale)));
    }
}
