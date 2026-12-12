// =====================================================
// GateTrack - Web server
// Start with: npm start
// =====================================================

require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();

// Required for Render / reverse proxy environments
app.set('trust proxy', 1);

const projectFolder = path.join(__dirname, '..');

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json());

// Limit login attempts (protects against password guessing)
app.use(
    '/api/auth/login',
    rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 50,
        message: {
            message: 'Too many login attempts. Please try again later.'
        }
    })
);

// ---------- API ----------
app.use('/api/auth', require('./routes/auth'));
app.use('/api', require('./routes/api'));

// ---------- Website files ----------
app.use('/css', express.static(path.join(projectFolder, 'css')));
app.use('/js', express.static(path.join(projectFolder, 'js')));

app.use((req, res, next) => {
    if (req.method !== 'GET') return next();

    const isPage = /^\/[A-Za-z0-9_-]+\.html$/.test(req.path);

    if (req.path === '/') {
        return res.sendFile(path.join(projectFolder, 'index.html'));
    }

    if (isPage) {
        return res.sendFile(
            path.join(projectFolder, req.path),
            (error) => {
                if (error) next();
            }
        );
    }

    next();
});

app.use((req, res) => {
    res.status(404).send('Page not found');
});

const port = process.env.PORT || 3000;

app.listen(port, () => {
    console.log(`GateTrack running at http://localhost:${port}`);
});