const createAuthController = require('../controllers/auth.controller');

module.exports = ({
    User,
    authLimiter,
    hasher,
    dbConnectedRef,
    normalizeEmail,
    isValidObjectId,
    logLoginAttempt,
    googleClient,
    GOOGLE_CLIENT_ID,
    createAccessToken,
    sanitizeUser,
    authenticateJWT,
    getLastGoogleLogin,
    setLastGoogleLogin
}) => {
    const router = require("express").Router();
    const controller = createAuthController({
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
    });

    router.post('/register', authLimiter, controller.register);
    router.post('/login', authLimiter, controller.login);
    router.post('/login-google', controller.loginGoogle);
    router.get('/me', authenticateJWT, controller.getMe);

    return router;
};
