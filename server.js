/**
 * ============================================================
 *  INVENTORYFLOW  —  Node.js / Express Server
 *  Serves the dashboard on http://172.16.9.102 (port 80)
 *  and exposes a local /api/* proxy to Supabase.
 * ============================================================
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const http = require('http');
const https = require('https');
const fs = require('fs');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { google } = require('googleapis');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');

// ── Load .env.local if present ────────────────────────────────
try {
    const envPath = path.join(__dirname, '.env.local');
    if (fs.existsSync(envPath)) {
        const envContent = fs.readFileSync(envPath, 'utf8');
        envContent.split('\n').forEach(line => {
            const trimmed = line.trim();
            if (trimmed && !trimmed.startsWith('#')) {
                const [k, ...v] = trimmed.split('=');
                if (k && v.length) process.env[k.trim()] = v.join('=').trim().replace(/^["']|["']$/g, '');
            }
        });
    }
} catch (e) { }

// ── Configuration ────────────────────────────────────────────
const HOST = '0.0.0.0';          // listen on all interfaces
const PORT = parseInt(process.env.PORT, 10) || 80;
const SUPABASE_URL = 'https://iamxgzkxtmcfmnfgozox.supabase.co';
const SUPABASE_KEY = 'sb_publishable_h5tljDDYTqftX9aQX9opjQ_cVkNlTiX';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// ── Google / Gmail Email Configuration ───────────────────────
const GMAIL_USER = process.env.GMAIL_USER || '';
const GMAIL_APP_PASS = process.env.GMAIL_APP_PASS || '';
const GMAIL_CLIENT_ID = process.env.GMAIL_CLIENT_ID || '';
const GMAIL_CLIENT_SECRET = process.env.GMAIL_CLIENT_SECRET || '';
const GMAIL_REFRESH_TOKEN = process.env.GMAIL_REFRESH_TOKEN || '';
const EMAIL_FROM = process.env.EMAIL_FROM || `"ITPSS InventoryFlow" <${GMAIL_USER}>`;

// ── Determine email send method ───────────────────────────────
// Priority: 1) Gmail REST API (OAuth2) if credentials set
//           2) Gmail SMTP (App Password) as fallback
const USE_OAUTH = !!(GMAIL_CLIENT_ID && GMAIL_CLIENT_SECRET && GMAIL_REFRESH_TOKEN);

// Gmail REST API via OAuth2 (bypasses SMTP port blocks)
let oauth2Client = null;
let gmailApi = null;
if (USE_OAUTH) {
    oauth2Client = new google.auth.OAuth2(
        GMAIL_CLIENT_ID,
        GMAIL_CLIENT_SECRET,
        'https://developers.google.com/oauthplayground'
    );
    oauth2Client.setCredentials({ refresh_token: GMAIL_REFRESH_TOKEN });
    gmailApi = google.gmail({ version: 'v1', auth: oauth2Client });
    console.log('✓ Gmail REST API (OAuth2) configured — SMTP ports not required.');
} else if (GMAIL_USER && GMAIL_APP_PASS) {
    console.log('✓ Gmail SMTP (App Password) configured as fallback.');
} else {
    console.warn('⚠ No email credentials configured. Reset emails will show the link instead.');
}

// SMTP fallback transporter (only used when OAuth2 is not configured)
const mailTransporter = (!USE_OAUTH && GMAIL_USER && GMAIL_APP_PASS)
    ? nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: GMAIL_USER,
            pass: GMAIL_APP_PASS.replace(/\s+/g, '')
        }
    })
    : null;

/**
 * Core send function — tries OAuth2 Gmail API first, falls back to SMTP.
 */
async function sendEmail(to, subject, htmlBody, textBody) {
    if (USE_OAUTH && gmailApi) {
        // Build RFC 2822 message encoded in base64url
        const rawLines = [
            `From: ${EMAIL_FROM}`,
            `To: ${to}`,
            `Subject: ${subject}`,
            'MIME-Version: 1.0',
            'Content-Type: text/html; charset=UTF-8',
            '',
            htmlBody
        ];
        const raw = Buffer.from(rawLines.join('\r\n'))
            .toString('base64')
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=+$/, '');

        const response = await gmailApi.users.messages.send({
            userId: 'me',
            requestBody: { raw }
        });
        return { messageId: response.data.id, method: 'Gmail API (OAuth2)' };
    }

    if (mailTransporter) {
        const info = await mailTransporter.sendMail({
            from: EMAIL_FROM, to, subject, html: htmlBody, text: textBody
        });
        return { messageId: info.messageId, method: 'Gmail SMTP' };
    }

    throw new Error('No email transport configured. Add Gmail credentials to .env.local.');
}

const TABLES = [
    'products',
    'product_stock',
    'stock_in',
    'stock_out',
    'adjustments',
    'audit_trail',
    'inventory management'
];

// ── Express App ──────────────────────────────────────────────
const app = express();
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
}));

// ── CORS Configuration (Restrict to Allowed Origins) ────────
const ALLOWED_ORIGINS = new Set([
    'https://localhost',
    'https://127.0.0.1',
    'https://172.16.9.102',
    'https://172.16.9.102.nip.io',
    'http://localhost',
    'http://127.0.0.1',
    'http://172.16.9.102',
    'http://172.16.9.102.nip.io',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://172.16.9.102:3000',
    'http://172.16.9.102.nip.io:3000'
]);

app.use(cors({
    origin: (origin, callback) => {
        // Allow requests with no origin (e.g. mobile apps, curl, server-to-server)
        if (!origin || ALLOWED_ORIGINS.has(origin)) {
            callback(null, true);
        } else {
            callback(null, false);
        }
    },
    credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Rate Limiting for Email & Sensitive Endpoints ────────────
const perAccountIpKey = req => {
    const id = String(req.body?.identifier || req.body?.to || req.body?.email || '').trim().toLowerCase();
    return `${req.ip}:${id || 'anon'}`;
};

const emailRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5,                   // Limit each IP + account to 5 requests per windowMs
    keyGenerator: perAccountIpKey,
    validate: false,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: 'Too many requests. Please wait 15 minutes before trying again.'
    }
});

// ── Static files (your dashboard HTML/JS/CSS) ────────────────
const HTTPS_KEY_PATH = path.join(__dirname, 'certs', 'server.key');
const HTTPS_CERT_PATH = path.join(__dirname, 'certs', 'server.cert');
const HTTPS_ENABLED = fs.existsSync(HTTPS_KEY_PATH) && fs.existsSync(HTTPS_CERT_PATH);

const BLOCKED_EXTENSIONS = ['.env', '.bat', '.vbs', '.json', '.lock', '.ts', '.tsx', '.key', '.cert', '.pem'];
const BLOCKED_FILES = new Set(['server.js', 'package.json', 'package-lock.json', 'skills-lock.json', 'server-hidden.vbs']);

app.use((req, res, next) => {
    const reqPath = req.path.toLowerCase();
    const requestedFile = path.basename(reqPath);

    // Block any dotfile (e.g. .env, .env.local, .git), certs directory, explicit blocked files, or dangerous extensions
    if (
        reqPath.startsWith('/certs') ||
        requestedFile.startsWith('.') ||
        BLOCKED_FILES.has(requestedFile) ||
        BLOCKED_EXTENSIONS.some(ext => requestedFile.endsWith(ext) || requestedFile.includes('.env'))
    ) {
        return res.status(404).send('Not Found');
    }

    next();
});

const PUBLIC_DIR = __dirname;
app.use(express.static(PUBLIC_DIR, {
    index: 'index.html',
    dotfiles: 'ignore',
    etag: false,
    maxAge: 0
}));



// ── Logging Middleware ───────────────────────────────────────
app.use((req, res, next) => {
    const ts = new Date().toLocaleTimeString('en-US', { hour12: false });
    console.log(`[${ts}] ${req.method} ${req.url}`);
    next();
});

// ═══════════════════════════════════════════════════════════
//  SUPABASE PROXY  (/api/*)
//  All API calls from the browser hit this server,
//  which forwards them to Supabase and returns the response.
//  This avoids CORS / key exposure issues on other devices.
// ═══════════════════════════════════════════════════════════

/**
 * Forward a request to Supabase REST API.
 */
async function supabaseProxy(method, table, query, body, authHeader) {
    return new Promise((resolve, reject) => {
        const qs = query ? `?${query}` : '';
        const url = `${SUPABASE_URL}/rest/v1/${encodeURIComponent(table)}${qs}`;
        const parsed = new URL(url);
        const upperMethod = method.toUpperCase();

        const headers = {
            'apikey': SUPABASE_KEY,
            'Authorization': authHeader || `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Prefer': upperMethod === 'DELETE' ? 'return=minimal' : 'return=representation'
        };

        const bodyStr = body ? JSON.stringify(body) : undefined;
        if (bodyStr) headers['Content-Length'] = Buffer.byteLength(bodyStr);

        const options = {
            hostname: parsed.hostname,
            port: 443,
            path: parsed.pathname + parsed.search,
            method: upperMethod,
            headers
        };

        const req = https.request(options, res => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                if (res.statusCode === 204 || !data) {
                    return resolve({ status: res.statusCode, body: null });
                }
                try {
                    resolve({ status: res.statusCode, body: JSON.parse(data) });
                } catch {
                    resolve({ status: res.statusCode, body: data });
                }
            });
        });

        req.on('error', reject);
        if (bodyStr) req.write(bodyStr);
        req.end();
    });
}

/**
 * Query/update Supabase REST using SUPABASE_SERVICE_ROLE_KEY (server-only, e.g. for legacy table)
 */
function supabaseServiceRest(method, table, query, body) {
    return new Promise((resolve, reject) => {
        const key = SUPABASE_SERVICE_ROLE_KEY || SUPABASE_KEY;
        const qs = query ? `?${query}` : '';
        const url = `${SUPABASE_URL}/rest/v1/${encodeURIComponent(table)}${qs}`;
        const parsed = new URL(url);
        const upperMethod = method.toUpperCase();

        const headers = {
            'apikey': key,
            'Authorization': `Bearer ${key}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Prefer': 'return=representation'
        };

        const bodyStr = body ? JSON.stringify(body) : undefined;
        if (bodyStr) headers['Content-Length'] = Buffer.byteLength(bodyStr);

        const req = https.request({
            hostname: parsed.hostname,
            port: 443,
            path: parsed.pathname + parsed.search,
            method: upperMethod,
            headers
        }, res => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                if (res.statusCode === 204 || !data) {
                    return resolve({ status: res.statusCode, body: null });
                }
                try {
                    resolve({ status: res.statusCode, body: JSON.parse(data) });
                } catch {
                    resolve({ status: res.statusCode, body: data });
                }
            });
        });

        req.on('error', reject);
        if (bodyStr) req.write(bodyStr);
        req.end();
    });
}

// ═══════════════════════════════════════════════════════════
//  EMAIL SERVICE (Nodemailer + Google SMTP)
//  (Must be registered BEFORE generic /api/:table catch-all)
// ═══════════════════════════════════════════════════════════

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Builds responsive, ITPSS-branded HTML email for password reset
 */
function buildPasswordResetEmailHtml(resetLink, recipientEmail) {
    const safeLink = escapeHtml(encodeURI(resetLink));
    const safeEmail = escapeHtml(recipientEmail || 'your user account');
    return `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Reset Password - ITPSS Inventory</title>
</head>
<body style="margin:0; padding:24px 12px; background-color:#f1f5f9; font-family:'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; -webkit-font-smoothing:antialiased;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px; margin:0 auto; background:#ffffff; border-radius:12px; overflow:hidden; border:1px solid #e2e8f0; box-shadow:0 4px 14px rgba(0,0,0,0.06);">
        <tr>
            <td style="background:#14162e; padding:28px 24px; text-align:center;">
                <h1 style="color:#ffffff; margin:0; font-size:1.35rem; font-weight:700; letter-spacing:-0.02em;">ITPSS InventoryFlow</h1>
            </td>
        </tr>
        <tr>
            <td style="padding:32px 28px; color:#1e293b; font-size:0.95rem; line-height:1.6;">
                <h2 style="color:#0f172a; font-size:1.25rem; font-weight:700; margin-top:0; margin-bottom:12px;">Reset Your Password</h2>
                <p style="margin:0 0 16px;">Hello,</p>
                <p style="margin:0 0 20px; color:#475569;">We received a request to reset the password for your account (<strong>${safeEmail}</strong>).</p>
                <p style="margin:0 0 24px; color:#475569;">Click the button below to set a new password. For security, this link is valid for a limited time.</p>
                <div style="text-align:center; margin:28px 0;">
                    <a href="${safeLink}" target="_blank" style="display:inline-block; background:#2563eb; color:#ffffff !important; padding:12px 32px; text-decoration:none; border-radius:8px; font-weight:600; font-size:0.95rem; box-shadow:0 2px 6px rgba(37,99,235,0.35);">Reset My Password</a>
                </div>
                <p style="font-size:0.82rem; color:#64748b; margin:26px 0 8px;">If the button above does not work, copy and paste this link into your browser:</p>
                <div style="word-break:break-all; font-size:0.78rem; color:#334155; background:#f8fafc; padding:10px 12px; border-radius:6px; border:1px solid #cbd5e1; font-family:monospace;">${safeLink}</div>
                <p style="margin:24px 0 0; font-size:0.82rem; color:#94a3b8;">If you did not request a password reset, you can safely ignore this email. Your account remains secure.</p>
            </td>
        </tr>
        <tr>
            <td style="background:#f8fafc; padding:16px 24px; text-align:center; border-top:1px solid #e2e8f0; font-size:0.75rem; color:#64748b;">
                &copy; 2026 ITPSS. All rights reserved. &bull; Inventory Management System
            </td>
        </tr>
    </table>
</body>
</html>`;
}

/**
 * Calls Supabase Auth Admin REST API (requires SUPABASE_SERVICE_ROLE_KEY)
 */
function supabaseAuthAdmin(method, authPath, bodyObj) {
    return new Promise((resolve, reject) => {
        const url = new URL(`${SUPABASE_URL}${authPath}`);
        const bodyStr = bodyObj ? JSON.stringify(bodyObj) : null;
        const headers = {
            'apikey': SUPABASE_SERVICE_ROLE_KEY,
            'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            'Content-Type': 'application/json'
        };
        if (bodyStr) headers['Content-Length'] = Buffer.byteLength(bodyStr);

        const req = https.request({
            hostname: url.hostname,
            path: url.pathname + url.search,
            method: method.toUpperCase(),
            headers
        }, res => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, body: JSON.parse(data || '{}') });
                } catch {
                    resolve({ status: res.statusCode, body: { raw: data } });
                }
            });
        });

        req.on('error', reject);
        if (bodyStr) req.write(bodyStr);
        req.end();
    });
}

async function findLegacyRowServer(identifier) {
    const clean = String(identifier || '').trim();
    if (!clean) return null;
    const isEmail = clean.includes('@');
    const field = isEmail ? 'email' : 'username';
    let res = await supabaseServiceRest('GET', 'inventory management', `${field}=ilike.${encodeURIComponent(clean)}&limit=1`);
    if (res.status >= 400) {
        throw new Error(res.body?.message || 'Legacy account lookup failed.');
    }
    let rows = Array.isArray(res.body) ? res.body : [];
    if (rows.length === 0 && !isEmail) {
        res = await supabaseServiceRest('GET', 'inventory management', `email=ilike.${encodeURIComponent(clean)}&limit=1`);
        if (res.status < 400 && Array.isArray(res.body)) rows = res.body;
    }
    return rows.length > 0 ? rows[0] : null;
}

function getSafeResetRedirectUrl(requestedRedirect, hostHeader) {
    const cleanHost = String(hostHeader || '').split(':')[0].trim();
    const candidateOrigin = cleanHost ? `https://${cleanHost}` : 'https://172.16.9.102';
    const fallbackOrigin = ALLOWED_ORIGINS.has(candidateOrigin) ? candidateOrigin : 'https://172.16.9.102';
    const fallback = `${fallbackOrigin}/reset-password.html`;
    if (!requestedRedirect) return fallback;
    try {
        const parsed = new URL(requestedRedirect);
        const httpsOrigin = `https://${parsed.hostname}`;
        if ((ALLOWED_ORIGINS.has(parsed.origin) || ALLOWED_ORIGINS.has(httpsOrigin)) && parsed.pathname === '/reset-password.html') {
            return `${ALLOWED_ORIGINS.has(httpsOrigin) ? httpsOrigin : parsed.origin}/reset-password.html`;
        }
    } catch (e) { }
    return fallback;
}

async function generateSupabaseRecoveryLink(email, redirectTo, username) {
    const reqBody = {
        type: 'recovery',
        email,
        redirect_to: redirectTo
    };

    let res = await supabaseAuthAdmin('POST', '/auth/v1/admin/generate_link', reqBody);

    // If not in auth.users, ONLY seed from verified legacy table records (never auto-create unknown emails)
    const errText = JSON.stringify(res.body || '').toLowerCase();
    if (res.status === 404 || (res.status >= 400 && errText.includes('not found'))) {
        const legacyRow = await findLegacyRowServer(email).catch(() => null);
        if (!legacyRow) {
            return null;
        }
        await supabaseAuthAdmin('POST', '/auth/v1/admin/users', {
            email,
            password: 'TempPassword_' + Math.random().toString(36).slice(2, 12),
            email_confirm: true,
            user_metadata: (username || legacyRow.username) ? { username: username || legacyRow.username } : undefined
        });
        res = await supabaseAuthAdmin('POST', '/auth/v1/admin/generate_link', reqBody);
    }

    if (res.status >= 400) {
        const msg = res.body?.msg || res.body?.message || res.body?.error_description || res.body?.error || `Supabase admin error (${res.status})`;
        throw new Error(msg);
    }

    let actionLink = res.body?.action_link || res.body?.properties?.action_link;
    if (!actionLink) {
        throw new Error('Supabase did not return a recovery action_link.');
    }

    // Ensure redirect_to points to network IP and not localhost
    try {
        const parsedUrl = new URL(actionLink);
        parsedUrl.searchParams.set('redirect_to', redirectTo);
        actionLink = parsedUrl.toString();
    } catch (e) { }

    return actionLink;
}

const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    keyGenerator: perAccountIpKey,
    validate: false,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please wait 15 minutes before trying again.' }
});

function supabaseAuthPasswordSignIn(email, password) {
    return new Promise((resolve, reject) => {
        const url = new URL(`${SUPABASE_URL}/auth/v1/token?grant_type=password`);
        const bodyStr = JSON.stringify({ email, password });
        const req = https.request({
            hostname: url.hostname,
            path: url.pathname + url.search,
            method: 'POST',
            headers: {
                'apikey': SUPABASE_KEY,
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(bodyStr)
            }
        }, res => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, body: JSON.parse(data || '{}') });
                } catch {
                    resolve({ status: res.statusCode, body: {} });
                }
            });
        });
        req.on('error', reject);
        req.write(bodyStr);
        req.end();
    });
}

function verifyLegacyPassword(stored, candidate) {
    if (!stored || stored === '[SUPABASE_AUTH]' || !candidate) return false;
    const storedStr = String(stored);
    const candidateStr = String(candidate);
    if (storedStr.startsWith('scrypt:')) {
        const parts = storedStr.split(':');
        if (parts.length !== 3) return false;
        const salt = parts[1];
        const expectedHex = parts[2];
        const derived = crypto.scryptSync(candidateStr, salt, 64).toString('hex');
        const a = Buffer.from(derived, 'hex');
        const b = Buffer.from(expectedHex, 'hex');
        return a.length === b.length && crypto.timingSafeEqual(a, b);
    }
    const a = Buffer.from(storedStr, 'utf8');
    const b = Buffer.from(candidateStr, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ── POST /api/auth/login — unified server-side login (prevents username enumeration)
app.post('/api/auth/login', authRateLimiter, async (req, res) => {
    const identifier = String(req.body?.identifier || '').trim();
    const password = String(req.body?.password || '');
    if (!identifier || !password) {
        return res.status(400).json({ error: 'Username/email and password are required.' });
    }

    try {
        let email = identifier.includes('@') ? identifier.toLowerCase() : '';
        let legacyRow = null;

        if (!email) {
            legacyRow = await findLegacyRowServer(identifier).catch(() => null);
            email = String(legacyRow?.email || '').trim().toLowerCase();
        }

        // 1) Try Supabase Auth password sign-in
        if (email) {
            const authRes = await supabaseAuthPasswordSignIn(email, password);
            if (authRes.status === 200 && authRes.body?.access_token && authRes.body?.user) {
                const authUser = authRes.body.user;
                return res.json({
                    ok: true,
                    session: {
                        access_token: authRes.body.access_token,
                        refresh_token: authRes.body.refresh_token
                    },
                    user: {
                        id: authUser.id,
                        username: authUser.user_metadata?.username || legacyRow?.username || '',
                        email: authUser.email || email,
                        display_name: authUser.user_metadata?.display_name || ''
                    }
                });
            }
        }

        // 2) Fallback: check legacy table server-side and auto-migrate if valid
        if (!legacyRow) {
            legacyRow = await findLegacyRowServer(identifier).catch(() => null);
        }
        if (!legacyRow || !verifyLegacyPassword(legacyRow.password, password)) {
            return res.status(401).json({ error: 'Invalid credentials.' });
        }

        const cleanEmail = String(legacyRow.email || '').trim().toLowerCase();
        if (cleanEmail && cleanEmail.includes('@') && SUPABASE_SERVICE_ROLE_KEY) {
            const createRes = await supabaseAuthAdmin('POST', '/auth/v1/admin/users', {
                email: cleanEmail,
                password,
                email_confirm: true,
                user_metadata: { username: legacyRow.username || '' }
            });
            if (createRes.status < 400 || /already registered|already been registered/i.test(JSON.stringify(createRes.body || ''))) {
                if (legacyRow.user_id) {
                    await supabaseServiceRest('PATCH', 'inventory management', `user_id=eq.${encodeURIComponent(legacyRow.user_id)}`, {
                        password: '[SUPABASE_AUTH]'
                    }).catch(() => { });
                }
                const migratedRes = await supabaseAuthPasswordSignIn(cleanEmail, password);
                if (migratedRes.status === 200 && migratedRes.body?.access_token && migratedRes.body?.user) {
                    const authUser = migratedRes.body.user;
                    return res.json({
                        ok: true,
                        session: {
                            access_token: migratedRes.body.access_token,
                            refresh_token: migratedRes.body.refresh_token
                        },
                        user: {
                            id: authUser.id,
                            username: authUser.user_metadata?.username || legacyRow.username || '',
                            email: authUser.email || cleanEmail,
                            display_name: authUser.user_metadata?.display_name || ''
                        }
                    });
                }
            }
        }

        return res.json({
            ok: true,
            session: null,
            user: {
                id: legacyRow.user_id || legacyRow.id || 'legacy',
                username: legacyRow.username || '',
                email: cleanEmail || ''
            }
        });
    } catch (err) {
        res.status(500).json({ error: 'Authentication failed.' });
    }
});

// ── POST /api/auth/register-profile — saves username/email mapping without storing plaintext password
app.post('/api/auth/register-profile', authRateLimiter, async (req, res) => {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!username || !email || !email.includes('@')) {
        return res.status(400).json({ error: 'Valid username and email are required.' });
    }
    try {
        const existing = await findLegacyRowServer(email);
        if (existing) {
            return res.json({ success: true, existed: true });
        }
        const insertRes = await supabaseServiceRest('POST', 'inventory management', '', {
            username,
            email,
            password: '[SUPABASE_AUTH]'
        });
        if (insertRes.status >= 400) {
            return res.status(insertRes.status).json({ error: 'Could not save username mapping.' });
        }
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ── POST /api/auth/legacy-login — verifies legacy credentials server-side & auto-migrates
app.post('/api/auth/legacy-login', authRateLimiter, async (req, res) => {
    const identifier = String(req.body?.identifier || '').trim();
    const password = String(req.body?.password || '');
    if (!identifier || !password) {
        return res.status(400).json({ error: 'Username/email and password are required.' });
    }
    try {
        const row = await findLegacyRowServer(identifier);
        if (!row || !row.password || row.password === '[SUPABASE_AUTH]' || row.password !== password) {
            return res.status(401).json({ error: 'Invalid username/email or password.' });
        }

        const cleanEmail = String(row.email || '').trim().toLowerCase();
        let migratedToAuth = false;

        if (cleanEmail && cleanEmail.includes('@') && SUPABASE_SERVICE_ROLE_KEY) {
            const createRes = await supabaseAuthAdmin('POST', '/auth/v1/admin/users', {
                email: cleanEmail,
                password,
                email_confirm: true,
                user_metadata: { username: row.username || '' }
            });
            if (createRes.status < 400 || /already registered|already been registered/i.test(JSON.stringify(createRes.body || ''))) {
                migratedToAuth = true;
                // Scrub plaintext password now that account is confirmed in Supabase Auth
                if (row.user_id) {
                    await supabaseServiceRest('PATCH', 'inventory management', `user_id=eq.${encodeURIComponent(row.user_id)}`, {
                        password: '[SUPABASE_AUTH]'
                    }).catch(() => { });
                }
            }
        }

        res.json({
            ok: true,
            migratedEmail: migratedToAuth ? cleanEmail : '',
            user: {
                id: row.user_id || row.id || 'legacy',
                username: row.username || '',
                email: cleanEmail || ''
            }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ── POST /api/send-reset-email  — send password reset email via Google
app.post('/api/send-reset-email', emailRateLimiter, async (req, res) => {
    const { to, identifier, redirectTo, username } = req.body;
    const rawInput = String(identifier || to || '').trim();

    if (!rawInput) {
        return res.status(400).json({ error: 'Please enter your registered email or username.' });
    }

    try {
        if (!SUPABASE_SERVICE_ROLE_KEY) {
            return res.status(500).json({
                error: 'SUPABASE_SERVICE_ROLE_KEY is missing in .env.local.',
                details: 'Add SUPABASE_SERVICE_ROLE_KEY from Supabase Dashboard → Project Settings → API, then restart the server.'
            });
        }

        let recipient = rawInput.toLowerCase();
        let resolvedUsername = username || '';
        if (!recipient.includes('@')) {
            const legacyRow = await findLegacyRowServer(rawInput).catch(() => null);
            recipient = String(legacyRow?.email || '').trim().toLowerCase();
            if (!resolvedUsername && legacyRow?.username) resolvedUsername = legacyRow.username;
        }

        // Return neutral success if identifier has no valid email or does not exist
        if (!recipient || !recipient.includes('@')) {
            return res.json({ success: true, message: 'If that account exists, a password reset link has been sent.' });
        }

        const targetRedirect = getSafeResetRedirectUrl(redirectTo, req.headers.host);
        const linkToUse = await generateSupabaseRecoveryLink(recipient, targetRedirect, resolvedUsername);

        // Return neutral success if email does not match any existing user
        if (!linkToUse) {
            return res.json({ success: true, message: 'If that account exists, a password reset link has been sent.' });
        }

        const subject = 'Reset your password — ITPSS Inventory';
        const html = buildPasswordResetEmailHtml(linkToUse, recipient);
        const text = `Reset your password for ITPSS InventoryFlow: ${linkToUse}`;

        const result = await sendEmail(recipient, subject, html, text);
        console.log(`[Email Sent] Reset link to: ${recipient} via ${result.method} (ID: ${result.messageId})`);
        res.json({ success: true, message: 'If that account exists, a password reset link has been sent.', messageId: result.messageId, method: result.method });
    } catch (err) {
        console.error('Email send error:', err.message);
        res.status(500).json({ error: 'Failed to send email.', details: err.message });
    }
});

// ── POST /api/test-email  — verify email setup (authenticated only)
app.post('/api/test-email', emailRateLimiter, requireAuth, async (req, res) => {
    const { to } = req.body;
    const recipient = (to || GMAIL_USER || '').trim();
    if (!recipient || !recipient.includes('@')) {
        return res.status(400).json({ error: 'Please provide an email: { "to": "user@gmail.com" }' });
    }

    try {
        const result = await sendEmail(
            recipient,
            'ITPSS Inventory — Email Connection Test',
            `<div style="font-family:sans-serif;padding:24px;background:#f8fafc;border-radius:8px;">
                <h2 style="color:#1e293b;margin-top:0;">ITPSS InventoryFlow Email Test</h2>
                <p style="color:#16a34a;font-weight:600;font-size:1.05rem;">✓ Email is working successfully!</p>
                <p style="color:#64748b;font-size:0.85rem;">Method: <strong>${USE_OAUTH ? 'Gmail REST API (OAuth2)' : 'Gmail SMTP'}</strong></p>
                <p style="color:#64748b;font-size:0.85rem;">Sent at: ${new Date().toLocaleString()}</p>
            </div>`,
            'ITPSS Email Test — Email is working.'
        );
        res.json({ success: true, message: `Test email sent to ${recipient}`, method: result.method, messageId: result.messageId });
    } catch (err) {
        console.error('Test email failed:', err.message);
        res.status(500).json({ error: 'Email test failed', details: err.message });
    }
});

// ── GET /api/:table  — select rows ──────────────────────────
const ALLOWED_PUBLIC_TABLES = new Set([
    'products',
    'product_stock',
    'stock_in',
    'stock_out',
    'adjustments',
    'audit_trail'
]);

function validateTableAccess(req, res, next) {
    const table = req.params.table.toLowerCase();

    // Explicitly deny sensitive tables
    if (table.includes('user') || table.includes('inventory management') || table.includes('auth')) {
        return res.status(403).json({ error: 'Access denied: Table is restricted.' });
    }

    if (!ALLOWED_PUBLIC_TABLES.has(table)) {
        return res.status(404).json({ error: `Table '${table}' is not recognized or permitted.` });
    }

    // audit_trail is append-only for edits; DELETE is restricted to admin / rosinah.razak@gmail.com in app.delete
    if (table === 'audit_trail' && (req.method === 'PATCH' || req.method === 'PUT')) {
        return res.status(403).json({ error: 'audit_trail is append-only: UPDATE is not permitted.' });
    }
    next();
}

/**
 * Validates Supabase JWT from Authorization header
 */
async function requireAuth(req, res, next) {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Unauthorized: Missing or invalid authorization token.' });
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
        return res.status(401).json({ error: 'Unauthorized: Bearer token is empty.' });
    }

    try {
        // Validate token against Supabase Auth user endpoint
        const userRes = await new Promise((resolve, reject) => {
            const url = new URL(`${SUPABASE_URL}/auth/v1/user`);
            const reqUser = https.request({
                hostname: url.hostname,
                path: url.pathname,
                method: 'GET',
                headers: {
                    'apikey': SUPABASE_KEY,
                    'Authorization': `Bearer ${token}`
                }
            }, resUser => {
                let data = '';
                resUser.on('data', chunk => { data += chunk; });
                resUser.on('end', () => {
                    try {
                        resolve({ status: resUser.statusCode, body: JSON.parse(data || '{}') });
                    } catch {
                        resolve({ status: resUser.statusCode, body: {} });
                    }
                });
            });
            reqUser.on('error', reject);
            reqUser.end();
        });

        if (userRes.status !== 200 || !userRes.body?.id) {
            return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token.' });
        }

        req.user = userRes.body;
        next();
    } catch (e) {
        return res.status(401).json({ error: 'Authentication verification failed.', details: e.message });
    }
}

const ALLOWED_DATA_URL_MIMES = new Set([
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/gif',
    'application/pdf'
]);
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB max per attachment

function validateDataUrlString(str) {
    if (typeof str !== 'string') return null;
    const trimmed = str.trim();
    if (!trimmed.toLowerCase().startsWith('data:')) return null;

    const match = trimmed.match(/^data:([^;,]+)(?:;[^,]*)?,(.*)$/is);
    if (!match) return 'Malformed attachment data URL.';

    const mime = match[1].toLowerCase().trim();
    if (!ALLOWED_DATA_URL_MIMES.has(mime)) {
        return `Unsupported or unsafe attachment MIME type '${mime}'. Allowed: PNG, JPEG, WEBP, GIF, PDF.`;
    }

    const payload = match[2] || '';
    const approxBytes = Math.ceil((payload.length * 3) / 4);
    if (approxBytes > MAX_ATTACHMENT_BYTES) {
        return `Attachment exceeds maximum allowed size of ${Math.round(MAX_ATTACHMENT_BYTES / (1024 * 1024))} MB.`;
    }
    return null;
}

function inspectAttachmentValue(val) {
    if (!val) return null;
    if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try {
                return inspectAttachmentValue(JSON.parse(trimmed));
            } catch {
                return validateDataUrlString(trimmed);
            }
        }
        return validateDataUrlString(trimmed);
    }
    if (Array.isArray(val)) {
        for (const item of val) {
            const err = inspectAttachmentValue(item);
            if (err) return err;
        }
        return null;
    }
    if (typeof val === 'object') {
        return inspectAttachmentValue(val.data) || inspectAttachmentValue(val.url);
    }
    return null;
}

function validateAttachmentsPayload(req, res, next) {
    const body = req.body;
    if (!body || typeof body !== 'object') return next();

    const rows = Array.isArray(body) ? body : [body];
    for (const row of rows) {
        if (!row || typeof row !== 'object') continue;
        for (const key of ['attachment_id', 'attachment_url', 'attachments']) {
            if (row[key] !== undefined && row[key] !== null) {
                const err = inspectAttachmentValue(row[key]);
                if (err) {
                    return res.status(400).json({ error: err });
                }
            }
        }
    }
    next();
}

const TABLE_ALLOWED_FIELDS = {
    products: new Set(['product_id', 'item_name', 'category', 'serial_number', 'client_tag_number', 'warranty_description', 'project', 'date_received', 'issued_do', 'status', 'remarks', 'created_by_user_id', 'attachments']),
    product_stock: new Set(['id', 'stock_id', 'product_name', 'category', 'qty_in', 'qty_out', 'status', 'attachment_id', 'attachment_url', 'product_id', 'cost', 'followup_date', 'followup_notes']),
    stock_in: new Set(['id', 'stock_id', 'product_name', 'category', 'qty_in', 'qty_out', 'balance', 'cost', 'status', 'attachment_id', 'attachment_url', 'product_id', 'followup_date', 'followup_notes']),
    stock_out: new Set(['id', 'stock_id', 'product_name', 'category', 'qty_out', 'balance', 'status', 'attachment_id', 'attachment_url', 'product_id', 'followup_date', 'followup_notes']),
    adjustments: new Set(['id', 'stock_id', 'product_name', 'category', 'old_qty', 'new_qty', 'reason', 'attachment_id', 'attachment_url', 'product_id', 'followup_date', 'followup_notes']),
    audit_trail: new Set(['id', 'action_type', 'module', 'user_name', 'item_id', 'item_name', 'details'])
};
const NON_NEGATIVE_NUMERIC_FIELDS = new Set(['qty_in', 'qty_out', 'new_qty', 'old_qty', 'balance', 'cost']);

function validateTablePayload(req, res, next) {
    const table = req.params.table.toLowerCase();
    const allowedFields = TABLE_ALLOWED_FIELDS[table];
    if (!allowedFields) return next();

    const body = req.body;
    if (!body || typeof body !== 'object') {
        return res.status(400).json({ error: 'Invalid JSON payload.' });
    }

    const rows = Array.isArray(body) ? body : [body];
    for (const row of rows) {
        if (!row || typeof row !== 'object' || Array.isArray(row)) {
            return res.status(400).json({ error: 'Each row payload must be a JSON object.' });
        }
        for (const [key, value] of Object.entries(row)) {
            if (!allowedFields.has(key)) {
                return res.status(400).json({ error: `Field '${key}' is not permitted for table '${table}'.` });
            }
            if (NON_NEGATIVE_NUMERIC_FIELDS.has(key) && value !== null && value !== undefined && value !== '') {
                const num = Number(value);
                if (!Number.isFinite(num) || num < 0) {
                    return res.status(400).json({ error: `Field '${key}' must be a non-negative number.` });
                }
            }
        }
    }
    next();
}

app.get('/api/:table', validateTableAccess, async (req, res) => {
    const { table } = req.params;
    const query = new URLSearchParams(req.query).toString();
    try {
        const result = await supabaseProxy('GET', table, query, null, req.headers.authorization);
        if (result.status === 204) return res.status(204).end();
        res.status(result.status).json(result.body);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/:table', validateTableAccess, requireAuth, validateTablePayload, validateAttachmentsPayload, async (req, res) => {
    const { table } = req.params;
    try {
        const result = await supabaseProxy('POST', table, '', req.body, req.headers.authorization);
        if (result.status === 204) return res.status(204).end();
        res.status(result.status).json(result.body);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.patch('/api/:table', validateTableAccess, requireAuth, validateTablePayload, validateAttachmentsPayload, async (req, res) => {
    const { table } = req.params;
    const query = new URLSearchParams(req.query).toString();
    try {
        const result = await supabaseProxy('PATCH', table, query, req.body, req.headers.authorization);
        if (result.status === 204) return res.status(204).end();
        res.status(result.status).json(result.body);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

const AUDIT_CLEAR_ALLOWED_EMAILS = new Set(['rosinah.razak@gmail.com']);

function canClearAuditLog(user) {
    if (!user) return false;
    const email = String(user.email || '').trim().toLowerCase();
    const username = String(user.user_metadata?.username || '').trim().toLowerCase();
    const role = String(user.app_metadata?.role || user.user_metadata?.role || '').trim().toLowerCase();
    return AUDIT_CLEAR_ALLOWED_EMAILS.has(email) || username === 'admin' || role === 'admin';
}

app.delete('/api/:table', validateTableAccess, requireAuth, async (req, res) => {
    const { table } = req.params;
    const query = new URLSearchParams(req.query).toString();
    try {
        if (table.toLowerCase() === 'audit_trail') {
            if (!canClearAuditLog(req.user)) {
                return res.status(403).json({ error: 'Only admin or rosinah.razak@gmail.com can clear the audit log.' });
            }
            const result = SUPABASE_SERVICE_ROLE_KEY
                ? await supabaseServiceRest('DELETE', 'audit_trail', query)
                : await supabaseProxy('DELETE', table, query, null, req.headers.authorization);
            if (result.status === 204) return res.status(204).end();
            return res.status(result.status).json(result.body);
        }
        const result = await supabaseProxy('DELETE', table, query, null, req.headers.authorization);
        if (result.status === 204) return res.status(204).end();
        res.status(result.status).json(result.body);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});




// ── Health check ─────────────────────────────────────────────
app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        server: 'InventoryFlow Node.js',
        ip: '172.16.9.102',
        time: new Date().toISOString(),
        supabase: SUPABASE_URL
    });
});

// ── SPA fallback: serve index.html for all other routes ─────
app.get('*', (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// ── Start Server (Behind Nginx Reverse Proxy on 127.0.0.1:3000) ─────────────
app.set('trust proxy', 1);
const PROXY_PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const UPSTREAM_PORT = PROXY_PORT === 80 ? 3000 : PROXY_PORT;

const server = app.listen(UPSTREAM_PORT, '127.0.0.1', () => {
    console.log('\n============================================');
    console.log('  InventoryFlow Node Upstream — RUNNING');
    console.log('============================================');
    console.log(`  Upstream:    http://127.0.0.1:${UPSTREAM_PORT}`);
    console.log('  Proxy:       Nginx (ports 80 -> 443 HTTPS)');
    console.log('============================================\n');
});

server.on('error', err => {
    if (err.code === 'EADDRINUSE') {
        console.error(`\n❌  Port ${UPSTREAM_PORT} is already in use!`);
        console.error('   Try stopping any other service using port ' + UPSTREAM_PORT);
    } else if (err.code === 'EACCES') {
        console.error(`\n❌  Permission denied on port ${UPSTREAM_PORT}.`);
    } else {
        console.error('Server error:', err);
    }
    process.exit(1);
});
