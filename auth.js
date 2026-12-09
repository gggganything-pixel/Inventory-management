const SUPABASE_URL = "https://iamxgzkxtmcfmnfgozox.supabase.co";
const SUPABASE_KEY = "sb_publishable_h5tljDDYTqftX9aQX9opjQ_cVkNlTiX";
const TABLE = "inventory management";
const authClient = window.supabase
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { storage: window.sessionStorage }
    })
    : null;
window.authClient = authClient;

function saveCurrentUser(user) {
    const payload = JSON.stringify(user);
    sessionStorage.setItem('currentUser', payload);
    localStorage.removeItem('currentUser');
    sessionStorage.removeItem('rememberMePref');
}

function getStoredUser() {
    try {
        const stored = sessionStorage.getItem('currentUser') || localStorage.getItem('currentUser');
        return stored ? JSON.parse(stored) : null;
    } catch (error) {
        console.error('Could not read the stored user profile:', error);
        return null;
    }
}

async function findLegacyAccount(identifier) {
    try {
        const res = await fetch('/api/auth/resolve-identifier', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier })
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) return { data: null, error: { message: json.error || 'Could not look up account.' } };
        return { data: json.data || null, error: null };
    } catch (err) {
        return { data: null, error: err };
    }
}

function showProfileMessage(message, isError = true) {
    const errorEl = document.getElementById('profile-error');
    const successEl = document.getElementById('profile-success');
    const visible = Boolean(message);
    if (errorEl) {
        errorEl.textContent = isError ? message : '';
        errorEl.style.display = visible && isError ? 'block' : 'none';
    }
    if (successEl) {
        successEl.textContent = isError ? '' : message;
        successEl.style.display = visible && !isError ? 'block' : 'none';
    }
}

/* ── REST API Helpers ───────────────────────── */

let _redirectingToLogin = false;

function handleUnauthorizedSession(status, errorBody) {
    const isAuthErr = status === 401 || errorBody?.code === '42501';
    if (!isAuthErr || _redirectingToLogin) return false;

    const path = (window.location.pathname || '').toLowerCase();
    if (path.endsWith('/login.html') || path.endsWith('/register.html') || path.endsWith('/reset-password.html')) {
        return false;
    }

    _redirectingToLogin = true;
    try {
        localStorage.removeItem('currentUser');
        sessionStorage.removeItem('currentUser');
    } catch (e) { }
    try {
        window.authClient?.auth.signOut().catch(() => { });
    } catch (e) { }
    window.location.replace('login.html');
    return true;
}

/**
 * Helper to obtain the active user's Bearer token for authenticating API and DB requests
 */
async function getAuthBearerToken() {
    try {
        if (window.authClient) {
            const { data } = await window.authClient.auth.getSession();
            if (data?.session?.access_token) {
                return data.session.access_token;
            }
        }
    } catch (e) { }
    return null;
}

/**
 * SELECT a single row via the local /api/:table proxy.
 * @param {string} table - Table name
 * @param {Object} filters - Key-value filter pairs (PostgREST operators as values)
 */
async function sbSelect(table, filters) {
    try {
        const token = await getAuthBearerToken();
        const params = new URLSearchParams(filters);
        const url = `/api/${encodeURIComponent(table)}?${params}&limit=1`;
        const headers = { 'Accept': 'application/json' };
        if (token) headers['Authorization'] = 'Bearer ' + token;
        const res = await fetch(url, { headers });
        const json = await res.json();
        if (!res.ok) {
            handleUnauthorizedSession(res.status, json);
            return { data: null, error: json };
        }
        return { data: Array.isArray(json) && json.length > 0 ? json[0] : null, error: null };
    } catch (err) {
        return { data: null, error: err };
    }
}

/**
 * INSERT a row via the local /api/:table proxy.
 * @param {string} table - Table name
 * @param {Object} row - Row data to insert
 */
async function sbInsert(table, row) {
    try {
        const token = await getAuthBearerToken();
        const url = `/api/${encodeURIComponent(table)}`;
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = 'Bearer ' + token;
        const res = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(row)
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
            handleUnauthorizedSession(res.status, json);
            return { data: null, error: json };
        }
        return { data: Array.isArray(json) ? json[0] : json, error: null };
    } catch (err) {
        return { data: null, error: err };
    }
}

/**
 * SELECT all rows via the local /api/:table proxy with optional filters.
 * @param {string} table - Table name
 * @param {Object} filters - Key-value filter pairs (PostgREST operators as values)
 */
async function sbSelectAll(table, filters = {}) {
    try {
        const token = await getAuthBearerToken();
        const params = new URLSearchParams(filters);
        const url = `/api/${encodeURIComponent(table)}?${params}&order=created_at.desc`;
        const headers = { 'Accept': 'application/json' };
        if (token) headers['Authorization'] = 'Bearer ' + token;
        const res = await fetch(url, { headers });
        const json = await res.json();
        if (!res.ok) {
            handleUnauthorizedSession(res.status, json);
            return { data: null, error: json };
        }
        return { data: json, error: null };
    } catch (err) {
        return { data: null, error: err };
    }
}

/**
 * UPDATE rows via the local /api/:table proxy matching a filter.
 * @param {string} table - Table name
 * @param {Object} filters - PostgREST filter params
 * @param {Object} updates - Fields to update
 */
async function sbUpdate(table, filters, updates) {
    try {
        const token = await getAuthBearerToken();
        const params = new URLSearchParams(filters);
        const url = `/api/${encodeURIComponent(table)}?${params}`;
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = 'Bearer ' + token;
        const res = await fetch(url, {
            method: 'PATCH',
            headers,
            body: JSON.stringify(updates)
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
            handleUnauthorizedSession(res.status, json);
            return { error: json || { message: `Update failed (HTTP ${res.status})` } };
        }
        if (Array.isArray(json) && json.length === 0) {
            return { error: { message: 'No matching row found to update — nothing was saved.', code: 'NO_MATCH' } };
        }
        return { error: null, data: json };
    } catch (err) {
        return { error: err };
    }
}

/**
 * DELETE rows via the local /api/:table proxy matching a filter.
 * @param {string} table - Table name
 * @param {Object} filters - PostgREST filter params
 */
async function sbDelete(table, filters) {
    try {
        const token = await getAuthBearerToken();
        const params = new URLSearchParams(filters);
        const url = `/api/${encodeURIComponent(table)}?${params}`;
        const headers = {};
        if (token) headers['Authorization'] = 'Bearer ' + token;
        const res = await fetch(url, {
            method: 'DELETE',
            headers
        });
        if (!res.ok) {
            const json = await res.json().catch(() => ({}));
            handleUnauthorizedSession(res.status, json);
            return { error: json };
        }
        return { error: null };
    } catch (err) {
        return { error: err };
    }
}

async function sbUpsertByStockId(table, row) {
    if (!table || !row || !row.stock_id) {
        return { error: { message: 'Missing table or stock_id for insert/upsert.' } };
    }

    const stockId = String(row.stock_id).trim();
    if (!stockId) {
        return { error: { message: 'stock_id cannot be empty.' } };
    }

    const { data: existingRows, error: lookupErr } = await sbSelectAll(table, { 'stock_id': `eq.${stockId}` });
    if (lookupErr) {
        return { error: lookupErr };
    }

    if (existingRows && existingRows.length > 0) {
        const existing = existingRows[0];
        const { error: updateErr, data: updated } = await sbUpdate(table, { 'id': `eq.${existing.id}` }, row);
        if (updateErr) {
            return { error: updateErr };
        }
        return { data: updated || existing, error: null };
    }

    return await sbInsert(table, row);
}
window.sbSelect = sbSelect;
window.sbInsert = sbInsert;
window.sbSelectAll = sbSelectAll;
window.sbUpdate = sbUpdate;
window.sbDelete = sbDelete;
window.sbUpsertByStockId = sbUpsertByStockId;
window.SUPABASE_URL = SUPABASE_URL;
window.SUPABASE_KEY = SUPABASE_KEY;

/* ── UI Helpers ─────────────────────────────── */

function showError(el, msg) {
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
}

function hideError(el) {
    if (!el) return;
    el.style.display = 'none';
    el.textContent = '';
}

function setButtonState(btn, loading, defaultText, loadingText = 'Please wait…') {
    if (!btn) return;
    btn.disabled = loading;
    btn.textContent = loading ? loadingText : defaultText;
}

/* ── DOMContentLoaded ───────────────────────── */

document.addEventListener('DOMContentLoaded', async () => {

    /* ── LOGIN ── */
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const userInput = document.getElementById('loginIdentifier').value.trim().toLowerCase();
            const password = document.getElementById('password').value;
            const errorMsg = document.getElementById('errorMsg');
            const loginBtn = document.getElementById('loginBtn');

            hideError(errorMsg);

            if (!userInput) {
                showError(errorMsg, 'Please enter your username or email.');
                return;
            }

            if (!password) {
                showError(errorMsg, 'Please enter your password.');
                return;
            }

            setButtonState(loginBtn, true, 'Login', 'Signing in…');

            const safetyTimer = setTimeout(() => {
                setButtonState(loginBtn, false, 'Login');
                showError(errorMsg, 'Request timed out. Check your internet connection.');
            }, 12000);

            try {
                const loginRes = await fetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ identifier: userInput, password })
                });
                clearTimeout(safetyTimer);

                const loginJson = await loginRes.json().catch(() => ({}));
                if (!loginRes.ok || !loginJson.ok) {
                    setButtonState(loginBtn, false, 'Login');
                    showError(errorMsg, loginJson.error || 'Invalid credentials.');
                    return;
                }

                saveCurrentUser(loginJson.user);

                if (loginJson.session?.access_token && loginJson.session?.refresh_token && authClient) {
                    await authClient.auth.setSession({
                        access_token: loginJson.session.access_token,
                        refresh_token: loginJson.session.refresh_token
                    }).catch(() => { });
                }

                navigateToPage('dashboard');
            } catch (err) {
                clearTimeout(safetyTimer);
                setButtonState(loginBtn, false, 'Login');
                showError(errorMsg, 'Connection failed: ' + err.message);
            }
        });
    }

    /* ── REGISTER ── */
    const signupForm = document.getElementById('signupForm');
    if (signupForm) {
        signupForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const username = document.getElementById('username')?.value.trim() || '';
            const email = document.getElementById('email')?.value.trim().toLowerCase() || '';
            const passwordEl = document.getElementById('reg-password') || document.getElementById('password');
            const password = passwordEl ? passwordEl.value : '';
            const confirmPassword = document.getElementById('confirmPassword')?.value || password;
            const errorMsg = document.getElementById('regErrorMsg') || document.getElementById('errorMsg');
            const successMsg = document.getElementById('successMsg');
            const signupBtn = document.getElementById('signupBtn');

            hideError(errorMsg);
            if (successMsg) successMsg.style.display = 'none';

            // Client-side validation
            if (!username) {
                showError(errorMsg, 'Please enter a username.');
                return;
            }

            if (!email) {
                showError(errorMsg, 'A valid email address is required for secure account sign-in.');
                return;
            }

            if (password.length < 8) {
                showError(errorMsg, 'Password must be at least 8 characters.');
                return;
            }

            if (password !== confirmPassword) {
                showError(errorMsg, 'Passwords do not match.');
                return;
            }

            setButtonState(signupBtn, true, 'Sign up', 'Creating account…');

            try {
                if (!authClient) throw new Error('Supabase Auth could not be initialized. Reload the page and try again.');
                const { data, error } = await authClient.auth.signUp({
                    email,
                    password,
                    options: {
                        data: { username },
                        emailRedirectTo: `${window.location.origin}/index.html`
                    }
                });

                if (error) {
                    setButtonState(signupBtn, false, 'Sign up');
                    showError(errorMsg, error.message);
                    return;
                }

                // Save username-to-email mapping via server without storing plaintext password
                await fetch('/api/auth/register-profile', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: username.toLowerCase(),
                        email: email.toLowerCase()
                    })
                }).catch(() => { });
                // --------------------------------------

                if (data.session) {
                    signupBtn.textContent = '✓ Account Created';
                    if (successMsg) {
                        successMsg.textContent = 'Account created! Redirecting to sign in…';
                        successMsg.style.display = 'block';
                    }
                    setTimeout(() => {
                        navigateToPage('login');
                    }, 1800);
                } else {
                    signupBtn.textContent = '✓ Verification Sent';
                    setButtonState(signupBtn, false, 'Sign up');
                    if (successMsg) {
                        successMsg.innerHTML = 'Account created! <strong>Please check your email to confirm your account</strong> before signing in.<br><br><a href="login.html" style="color:#2563eb;text-decoration:underline;font-weight:600;">Go to Login</a>';
                        successMsg.style.display = 'block';
                    }
                }

            } catch (err) {
                setButtonState(signupBtn, false, 'Sign up');
                showError(errorMsg, 'Connection failed: ' + err.message);
            }
        });
    }

    /* ── RESET PASSWORD ── */
    const resetForm = document.getElementById('resetPasswordForm');
    if (resetForm) {
        const identifierInput = document.getElementById('resetIdentifier');
        const verifyBtn = document.getElementById('verifyAccountBtn');
        const step1Section = document.getElementById('resetStep1');
        const step2Section = document.getElementById('resetStep2');
        const newPasswordInput = document.getElementById('newPassword');
        const confirmPasswordInput = document.getElementById('confirmPassword');
        const resetSubmitBtn = document.getElementById('resetSubmitBtn');
        const errorMsg = document.getElementById('resetErrorMsg') || document.getElementById('errorMsg');
        const successMsg = document.getElementById('resetSuccessMsg') || document.getElementById('successMsg');
        const verifiedText = document.getElementById('verifiedUserText');
        const changeAccountBtn = document.getElementById('changeAccountBtn');

        const showPasswordStep = () => {
            if (step1Section) step1Section.style.display = 'none';
            if (step2Section) step2Section.style.display = 'block';
            if (verifiedText) verifiedText.textContent = 'Verified recovery link';
            if (newPasswordInput) newPasswordInput.focus();
        };

        // Only show Step 2 if the page was opened with an actual recovery token (from email)
        const hash = window.location.hash || '';
        const search = window.location.search || '';
        const isRecoveryUrl = hash.includes('type=recovery') ||
            hash.includes('access_token=') ||
            search.includes('type=recovery') ||
            search.includes('token=');

        let isRecoveryActive = isRecoveryUrl;

        authClient?.auth.onAuthStateChange((event, session) => {
            if (event === 'PASSWORD_RECOVERY') {
                isRecoveryActive = true;
                showPasswordStep();
            }
        });

        if (isRecoveryUrl) {
            const recoverySession = await authClient?.auth.getSession();
            if (recoverySession?.data?.session) {
                showPasswordStep();
            }
        }

        const sendResetEmail = async () => {
            const input = identifierInput ? identifierInput.value.trim() : '';
            hideError(errorMsg);
            if (successMsg) successMsg.style.display = 'none';

            if (!input) {
                showError(errorMsg, 'Please enter your registered email or username.');
                return;
            }

            if (!authClient) {
                showError(errorMsg, 'Supabase Auth could not be initialized. Reload the page and try again.');
                return;
            }

            setButtonState(verifyBtn, true, 'Send Reset Link', 'Sending…');
            try {
                const res = await fetch('/api/send-reset-email', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        identifier: input,
                        redirectTo: `${window.location.origin}/reset-password.html`
                    })
                });
                const payload = await res.json().catch(() => ({}));
                if (!res.ok) {
                    throw new Error(payload.details || payload.error || 'Could not send the password reset email.');
                }

                if (successMsg) {
                    successMsg.textContent = payload.message || 'If that account exists, a password reset link has been sent.';
                    successMsg.style.display = 'block';
                }
            } catch (err) {
                showError(errorMsg, err.message || 'Could not send the password reset email.');
            } finally {
                setButtonState(verifyBtn, false, 'Send Reset Link');
            }
        };

        if (verifyBtn) {
            verifyBtn.addEventListener('click', (e) => {
                e.preventDefault();
                sendResetEmail();
            });
        }

        if (identifierInput) {
            identifierInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    sendResetEmail();
                }
            });
        }

        if (changeAccountBtn) {
            changeAccountBtn.addEventListener('click', async (e) => {
                e.preventDefault();
                await authClient?.auth.signOut();
                if (step2Section) step2Section.style.display = 'none';
                if (step1Section) step1Section.style.display = 'block';
                if (newPasswordInput) newPasswordInput.value = '';
                if (confirmPasswordInput) confirmPasswordInput.value = '';
                hideError(errorMsg);
                if (identifierInput) {
                    identifierInput.focus();
                    identifierInput.select();
                }
            });
        }

        resetForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideError(errorMsg);
            if (successMsg) successMsg.style.display = 'none';

            const { data: { session }, error: sessionError } = await authClient.auth.getSession();
            if (sessionError || !session) {
                showError(errorMsg, 'Open the password reset link from your email before submitting a new password.');
                return;
            }

            const newPass = newPasswordInput ? newPasswordInput.value : '';
            const confirmPass = confirmPasswordInput ? confirmPasswordInput.value : '';

            if (!newPass || newPass.length < 8) {
                showError(errorMsg, 'Password must be at least 8 characters.');
                return;
            }

            if (newPass !== confirmPass) {
                showError(errorMsg, 'Passwords do not match.');
                return;
            }

            setButtonState(resetSubmitBtn, true, 'Update Password', 'Updating password…');

            try {
                const { error: updateError } = await authClient.auth.updateUser({ password: newPass });
                if (updateError) throw updateError;

                if (resetSubmitBtn) resetSubmitBtn.textContent = '✓ Password Updated';
                if (successMsg) {
                    successMsg.textContent = 'Password reset successfully. Redirecting to login…';
                    successMsg.style.display = 'block';
                }

                setTimeout(() => {
                    localStorage.removeItem('currentUser');
                    sessionStorage.removeItem('currentUser');
                    authClient.auth.signOut();
                    window.location.href = `${window.location.origin}/login.html`;
                }, 1600);

            } catch (err) {
                setButtonState(resetSubmitBtn, false, 'Update Password');
                showError(errorMsg, err.message || 'Could not update the password.');
            }
        });
    }
});

function toggleProfileMenu(event) {
    event?.stopPropagation();
    document.getElementById('profile-menu')?.classList.toggle('hidden');
}
window.toggleProfileMenu = toggleProfileMenu;

async function openProfileModal(passwordOnly = false) {
    const menu = document.getElementById('profile-menu');
    menu?.classList.add('hidden');
    if (typeof window.navigateToPage === 'function') window.navigateToPage('profile');
    if (passwordOnly) {
        document.getElementById('profile-new-password')?.focus();
    } else {
        document.getElementById('profile-display-name')?.focus();
    }
}
window.openProfileModal = openProfileModal;

function openProfileEditor() {
    const displayName = document.getElementById('profile-display-name');
    displayName?.focus();
    displayName?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
window.openProfileEditor = openProfileEditor;

async function saveProfile() {
    if (!authClient) {
        showProfileMessage('Supabase Auth is unavailable. Reload the page and try again.');
        return;
    }

    const { data: { session }, error: sessionError } = await authClient.auth.getSession();
    if (sessionError || !session) {
        showProfileMessage(sessionError?.message || 'Sign in with a migrated account to edit your profile.');
        return;
    }
    const { data: { user }, error: userError } = await authClient.auth.getUser();
    if (userError || !user) {
        showProfileMessage(userError?.message || 'Could not load your authenticated profile.');
        return;
    }

    const displayName = document.getElementById('profile-display-name').value.trim();
    if (!displayName) {
        showProfileMessage('Enter a display name.');
        return;
    }

    const avatarFile = document.getElementById('profile-picture').files[0];
    let avatarUrl = user.user_metadata?.avatar_url || '';

    if (avatarFile) {
        if (!avatarFile.type.startsWith('image/')) {
            showProfileMessage('Choose an image file for your profile picture.');
            return;
        }
        if (avatarFile.size > 2 * 1024 * 1024) {
            showProfileMessage('Profile pictures must be 2 MB or smaller.');
            return;
        }

        const extension = avatarFile.name.split('.').pop().replace(/[^a-z0-9]/gi, '') || 'img';
        const uploadId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const path = `${user.id}/${uploadId}.${extension}`;
        const { error: uploadError } = await authClient.storage
            .from('avatars')
            .upload(path, avatarFile, { contentType: avatarFile.type });
        if (uploadError) {
            showProfileMessage(uploadError.message);
            return;
        }
        avatarUrl = authClient.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    }

    const newEmail = document.getElementById('profile-email').value.trim().toLowerCase();
    const attributes = {
        data: {
            ...user.user_metadata,
            display_name: displayName,
            avatar_url: avatarUrl
        }
    };
    if (newEmail && newEmail !== user.email) attributes.email = newEmail;

    const { data, error } = await authClient.auth.updateUser(attributes);
    if (error) {
        showProfileMessage(error.message);
        return;
    }

    const updatedUser = data.user || user;
    const stored = getStoredUser() || {};
    saveCurrentUser({
        ...stored,
        id: updatedUser.id,
        email: updatedUser.email || stored.email || '',
        display_name: updatedUser.user_metadata?.display_name || '',
        avatar_url: updatedUser.user_metadata?.avatar_url || ''
    });
    await loadProfile();
    showProfileMessage(
        newEmail && newEmail !== user.email
            ? 'Profile updated. Check your new email address to confirm the email change.'
            : 'Profile updated.',
        false
    );
}
window.saveProfile = saveProfile;

async function updateProfilePassword() {
    const message = document.getElementById('profile-password-message');
    const setMessage = (text, isError = true) => {
        if (!message) return;
        message.textContent = text;
        message.classList.toggle('profile-message--error', isError);
        message.classList.toggle('profile-message--success', !isError);
        message.style.display = text ? 'block' : 'none';
    };

    if (!authClient) {
        setMessage('Supabase Auth is unavailable. Reload the page and try again.');
        return;
    }

    const { data: { session }, error: sessionError } = await authClient.auth.getSession();
    if (sessionError || !session) {
        setMessage(sessionError?.message || 'Sign in with a migrated account to update your password.');
        return;
    }

    const currentPassword = document.getElementById('profile-current-password')?.value || '';
    const password = document.getElementById('profile-new-password').value;
    const confirmation = document.getElementById('profile-confirm-password').value;

    if (!currentPassword) {
        setMessage('Please enter your current password.');
        return;
    }
    if (password.length < 8 || password !== confirmation) {
        setMessage('Enter matching passwords with at least 8 characters.');
        return;
    }

    const userEmail = session.user?.email;
    if (!userEmail) {
        setMessage('Unable to verify your current account email.');
        return;
    }

    const { error: verifyError } = await authClient.auth.signInWithPassword({
        email: userEmail,
        password: currentPassword
    });
    if (verifyError) {
        setMessage('Current password is incorrect.');
        return;
    }

    const { error } = await authClient.auth.updateUser({ password });
    if (error) {
        setMessage(error.message);
        return;
    }

    if (document.getElementById('profile-current-password')) {
        document.getElementById('profile-current-password').value = '';
    }
    document.getElementById('profile-new-password').value = '';
    document.getElementById('profile-confirm-password').value = '';
    setMessage('Password updated.', false);
}
window.updateProfilePassword = updateProfilePassword;

function toggleProfilePassword(inputId, button) {
    const input = document.getElementById(inputId);
    if (!input || !button) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-label', `${show ? 'Hide' : 'Show'} ${inputId === 'profile-new-password' ? 'new' : 'confirmed'} password`);
    button.innerHTML = `<i class="ph ${show ? 'ph-eye-slash' : 'ph-eye'}"></i>`;
}
window.toggleProfilePassword = toggleProfilePassword;

async function loadProfile() {
    const nameElement = document.getElementById('profile-name');
    const avatar = document.getElementById('profile-avatar');
    if (!document.getElementById('sidebar-profile-name')) return;

    let user = null;
    if (authClient) {
        const { data: sessionData, error: sessionError } = await authClient.auth.getSession();
        if (sessionError || !sessionData?.session) {
            if (document.getElementById('page-dashboard')) {
                handleUnauthorizedSession(401, null);
                return;
            }
        } else {
            const { data, error } = await authClient.auth.getUser();
            if (error) console.error('Could not load authenticated profile:', error);
            user = data?.user || null;
        }
    }
    const stored = getStoredUser();
    const displayName = user?.user_metadata?.display_name ||
        user?.user_metadata?.username ||
        stored?.display_name ||
        stored?.username ||
        user?.email ||
        stored?.email ||
        'Profile';
    const avatarUrl = user?.user_metadata?.avatar_url || stored?.avatar_url;
    const email = user?.email || stored?.email || '';
    const role = user?.user_metadata?.role || stored?.role || stored?.user_role || 'TEAM MEMBER';
    const initials = displayName.trim().charAt(0).toUpperCase() || '?';

    if (nameElement) nameElement.textContent = displayName;
    const sidebarName = document.getElementById('sidebar-profile-name');
    const sidebarInitials = document.getElementById('sidebar-profile-initials');
    const sidebarPhoto = document.getElementById('sidebar-profile-photo');
    const pageName = document.getElementById('profile-page-name');
    const pageEmail = document.getElementById('profile-page-email');
    const pageInitials = document.getElementById('profile-page-initials');
    const pageAvatar = document.getElementById('profile-page-avatar');
    const emailInput = document.getElementById('profile-email');
    const nameInput = document.getElementById('profile-display-name');
    const roleBadge = document.getElementById('profile-role-badge');
    const roleInput = document.getElementById('profile-role');

    if (sidebarName) sidebarName.textContent = displayName;
    if (sidebarInitials) sidebarInitials.textContent = initials;
    if (pageName) pageName.textContent = displayName;
    if (pageEmail) pageEmail.textContent = email;
    if (pageInitials) pageInitials.textContent = initials;
    if (emailInput) emailInput.value = email;
    if (nameInput) nameInput.value = displayName === 'Profile' ? '' : displayName;
    if (roleBadge) roleBadge.textContent = String(role).replace(/[_-]/g, ' ').toUpperCase();
    if (roleInput) roleInput.value = String(role).replace(/[_-]/g, ' ').toUpperCase();

    if (avatarUrl) {
        if (avatar) {
            avatar.src = avatarUrl;
            avatar.hidden = false;
        }
        if (sidebarPhoto) {
            sidebarPhoto.src = avatarUrl;
            sidebarPhoto.hidden = false;
        }
        if (pageAvatar) {
            pageAvatar.src = avatarUrl;
            pageAvatar.hidden = false;
        }
    } else {
        if (avatar) {
            avatar.removeAttribute('src');
            avatar.hidden = true;
        }
        if (sidebarPhoto) {
            sidebarPhoto.removeAttribute('src');
            sidebarPhoto.hidden = true;
        }
        if (pageAvatar) {
            pageAvatar.removeAttribute('src');
            pageAvatar.hidden = true;
        }
    }
}
window.loadProfile = loadProfile;

document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('sidebar-profile-name')) loadProfile();
    document.addEventListener('click', event => {
        const control = document.querySelector('.profile-control');
        if (control && !control.contains(event.target)) {
            document.getElementById('profile-menu')?.classList.add('hidden');
        }
    });
});

/**
 * Thin navigation shim — delegates to dashboard.js's full navigateToPage which
 * handles chart inits and data loading. Falls back to a basic SPA switch if
 * dashboard.js hasn't loaded yet (e.g. standalone login.html / register.html).
 */
function _fallbackNavigate(pageName) {
    const targetPage = document.getElementById('page-' + pageName);
    if (targetPage) {
        document.querySelectorAll('.nav-item[data-page]').forEach(n => n.classList.remove('active'));
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        const targetNav = document.querySelector(`.nav-item[data-page="${pageName}"]`);
        if (targetNav) targetNav.classList.add('active');
        targetPage.classList.add('active');
    } else {
        // Standalone page redirects
        const redirects = { dashboard: 'index.html', login: 'login.html', register: 'register.html', resetPassword: 'reset-password.html' };
        if (redirects[pageName]) window.location.href = redirects[pageName];
    }
}

// If dashboard.js's full navigateToPage isn't registered yet, install the fallback.
// dashboard.js sets window.navigateToPage itself; this only runs if it's absent.
if (typeof window.navigateToPage !== 'function') {
    window.navigateToPage = _fallbackNavigate;
}

// After DOMContentLoaded, always prefer the full version from dashboard.js.
document.addEventListener('DOMContentLoaded', () => {
    // Re-wire to dashboard.js's version if it has been registered
    if (typeof window._dashboardNavigate === 'function') {
        window.navigateToPage = window._dashboardNavigate;
    }
});

function navigateToPage(pageName) {
    // Always call through window.navigateToPage so the full version from
    // dashboard.js is used when available.
    if (window.navigateToPage && window.navigateToPage !== navigateToPage) {
        return window.navigateToPage(pageName);
    }
    _fallbackNavigate(pageName);
}