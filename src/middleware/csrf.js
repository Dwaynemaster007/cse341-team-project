import { randomBytes, timingSafeEqual } from 'node:crypto';

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

const csrfProtection = (req, res, next) => {
    // Generate a token for the current session if one does not exist.
    if (!req.session.csrfToken) {
        req.session.csrfToken = randomBytes(32).toString('hex');
    }

    // Make the token available to EJS templates.
    res.locals.csrfToken = req.session.csrfToken;

    // Safe requests do not need token validation.
    if (SAFE_METHODS.includes(req.method)) {
        return next();
    }

    // Accept the token from an API header or an HTML form field.
    const submittedToken = req.get('X-CSRF-Token') || req.body?._csrf;
    const sessionToken = req.session.csrfToken;

    if (
        typeof submittedToken !== 'string' ||
        submittedToken.length !== sessionToken.length
    ) {
        return rejectRequest(req, res);
    }

    const submittedBuffer = Buffer.from(submittedToken);
    const sessionBuffer = Buffer.from(sessionToken);

    if (!timingSafeEqual(submittedBuffer, sessionBuffer)) {
        return rejectRequest(req, res);
    }

    return next();
};

const rejectRequest = (req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(403).json({
            message: 'Invalid or missing CSRF token'
        });
    }

    return res.status(403).send('Invalid or missing CSRF token');
};

export default csrfProtection;