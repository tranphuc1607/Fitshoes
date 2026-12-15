module.exports = ({
    User,
    hasher,
    dbConnectedRef,
    normalizeEmail,
    isValidObjectId,
    logLoginAttempt,
    googleClient,
    GOOGLE_CLIENT_ID,
    createAccessToken,
    sanitizeUser,
    getLastGoogleLogin,
    setLastGoogleLogin
}) => ({
    register: async (req, res) => {
        try {
            if (!dbConnectedRef()) return res.status(503).json({ success: false, message: 'Database unavailable' });
            const { name, email, password, phone, gender, address } = req.body || {};
            if (!name || !email || !password) {
                return res.status(400).json({ success: false, message: 'Thiếu thông tin' });
            }

            const lowerEmail = normalizeEmail(email);
            const existingEmail = await User.findOne({ email: lowerEmail });
            if (existingEmail) {
                return res.status(409).json({ success: false, message: 'Email đã tồn tại' });
            }

            const passwordHash = await hasher.hashPassword(password);
            const user = new User({
                name: String(name).trim(),
                email: lowerEmail,
                passwordHash,
                phone: String(phone || '').trim(),
                gender: String(gender || '').trim(),
                address: String(address || '').trim()
            });

            await user.save();

            const token = createAccessToken(user);
            return res.status(201).json({ success: true, message: 'Đăng ký thành công', token, user: sanitizeUser(user) });

        } catch (err) {
            console.error(err);
            return res.status(500).json({ success: false, message: 'Lỗi server' });
        }
    },

    login: async (req, res) => {
        try {
            if (!dbConnectedRef()) return res.status(503).json({ success: false, message: 'Database unavailable' });
            const { email, password } = req.body || {};
            const normalizedEmail = normalizeEmail(email);
            if (!normalizedEmail || !password) {
                return res.status(400).json({ success: false, message: 'Thiếu thông tin' });
            }

            const user = await User.findOne({ email: normalizedEmail });
            if (!user) {
                logLoginAttempt(normalizedEmail, false, req.ip, 'password');
                return res.status(401).json({ success: false, message: 'Email hoặc mật khẩu không đúng' });
            }

            const ok = await hasher.verifyPassword(password, user.passwordHash);
            if (!ok) {
                logLoginAttempt(normalizedEmail, false, req.ip, 'password');
                return res.status(401).json({ success: false, message: 'Email hoặc mật khẩu không đúng' });
            }

            logLoginAttempt(normalizedEmail, true, req.ip, 'password');

            const token = createAccessToken(user);
            return res.json({ success: true, token, user: sanitizeUser(user) });

        } catch (err) {
            console.error(err);
            return res.status(500).json({ success: false, message: 'Lỗi server' });
        }
    },

    loginGoogle: async (req, res) => {
        try {
            const { credential } = req.body || {};
            if (!credential) {
                console.warn('[Google Login] Request body missing credential');
                return res.status(400).json({ success: false, message: 'Missing credential' });
            }

            if (!googleClient) {
                console.error('[Google Login] googleClient not initialized! CHECK GOOGLE_CLIENT_ID in .env');
                return res.status(503).json({ success: false, message: 'Đăng nhập Google chưa được cấu hình trên máy chủ' });
            }

            let payload;
            try {
                console.log(`[Google Login] Verifying token for audience: ${GOOGLE_CLIENT_ID || 'MISSING'}`);
                const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
                payload = ticket.getPayload();
                console.log(`[Google Login] Token verified successfully for ${payload.email}`);
            } catch (e) {
                console.error('[Google Login] Token verification failed:', e.message);
                if (e.message?.includes('deleted_client')) {
                    console.error('[CRITICAL] The OAuth client ID used by the server is DELETED or INVALID.');
                }
                logLoginAttempt('unknown', false, req.ip, 'google');
                return res.status(401).json({ success: false, message: 'Invalid Google credential', details: e.message });
            }

            const email = normalizeEmail(payload.email);
            const name = payload.name || payload.email || 'Google User';

            if (!email) {
                console.warn('[Google Login] Payload missing email');
                return res.status(400).json({ success: false, message: 'Google token missing email' });
            }

            if (!dbConnectedRef()) return res.status(503).json({ success: false, message: 'Database unavailable' });
            let user;
            try {
                user = await User.findOne({ email });
                if (!user) {
                    console.log(`[Google Login] Creating new user for ${email}`);
                    const randomPassword = Math.random().toString(36).slice(2);
                    const passwordHash = await hasher.hashPassword(randomPassword);
                    user = new User({ name: String(name).trim(), email, passwordHash });
                    await user.save();
                }
            } catch (dbErr) {
                console.error('[Google Login] Database operation failed:', dbErr.message);
                throw dbErr;
            }

            setLastGoogleLogin({ email: user.email, name: user.name, userId: String(user._id), at: new Date().toISOString() });
            console.log(' Google login success:', getLastGoogleLogin().email);
            logLoginAttempt(user.email, true, req.ip, 'google');

            const token = createAccessToken(user);

            return res.json({
                success: true,
                token,
                user: sanitizeUser(user)
            });
        } catch (err) {
            console.error('[Google Login Error] Fatal Exception:', err.message);
            return res.status(500).json({ success: false, message: 'Lỗi server', details: err.message });
        }
    },

    getMe: async (req, res) => {
        try {
            if (!dbConnectedRef()) return res.status(503).json({ success: false, message: 'Database unavailable' });
            if (!isValidObjectId(req.user.id)) {
                return res.status(400).json({ success: false, message: 'User ID invalid' });
            }

            const user = await User.findById(req.user.id);
            if (!user) return res.status(404).json({ success: false, message: 'User not found' });

            return res.json({ success: true, user: sanitizeUser(user) });
        } catch (err) {
            console.error('Error in /api/me', err);
            return res.status(500).json({ success: false, message: 'Lỗi server' });
        }
    }
});
