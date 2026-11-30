const express = require('express');
const router = express.Router();

const pool = require('../db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { auth } = require('../middleware/auth');

// Check JWT configuration
function createToken(user) {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET is missing in .env file');
    }

    return jwt.sign(
        { id: user.id },
        process.env.JWT_SECRET,
        { expiresIn: '12h' }
    );
}

// ==========================================
// 1. GET ACTIVE GUIDES
// Public endpoint for student registration
// URL: /api/auth/guides
// ==========================================

router.get('/guides', async (req, res) => {
    try {
        const [guides] = await pool.execute(
            `SELECT id, name, email
             FROM users
             WHERE role = 'guide'
             AND is_active = 1
             ORDER BY name`
        );

        res.json(guides);

    } catch (error) {
        console.error('Guide loading error:', error);

        res.status(500).json({
            message: 'Unable to load guides'
        });
    }
});


// ==========================================
// Helpers for registration
// ==========================================

// An error caused by wrong input (shown to the student as it is)
class InputError extends Error {}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_TEAM_SIZE = 5; // team leader + 4 other members

function sendRegistrationError(res, error, label) {
    console.error(label, error);

    if (error instanceof InputError) {
        return res.status(400).json({ message: error.message });
    }

    if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
            message: 'This email is already registered. Please log in.'
        });
    }

    return res.status(500).json({
        message: 'Something went wrong on the server. Please try again.'
    });
}

// ==========================================
// 2. TEAM LEADER REGISTRATION
// The leader creates the team and lists the other members
// (name + college email). Every member then creates their
// own account using the "Join your team" page.
// URL: /api/auth/register
// ==========================================

router.post('/register', async (req, res) => {

    const {
        name,
        email,
        password,
        teamName,
        projectTitle,
        division,
        teamNumber,
        guideId,
        mobile,
        members
    } = req.body || {};

    if (
        !name || !email || !password || !teamName ||
        !projectTitle || !division || !teamNumber || !guideId
    ) {
        return res.status(400).json({
            message: 'Please complete all registration fields'
        });
    }

    if (typeof password !== 'string' || password.length < 8) {
        return res.status(400).json({
            message: 'Password must contain at least 8 characters'
        });
    }

    const cleanName = String(name).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanTeamName = String(teamName).trim();
    const cleanProjectTitle = String(projectTitle).trim();
    const cleanDivision = String(division).trim();
    const cleanTeamNumber = String(teamNumber).trim();
    const selectedGuideId = Number(guideId);
    const cleanMobile = String(mobile || '').trim().slice(0, 20) || null;

    if (
        !cleanName || !EMAIL_PATTERN.test(cleanEmail) ||
        !cleanTeamName || !cleanProjectTitle ||
        !cleanDivision || !cleanTeamNumber ||
        !Number.isInteger(selectedGuideId) || selectedGuideId <= 0
    ) {
        return res.status(400).json({
            message: 'Please enter valid registration details'
        });
    }

    // ---- Check the other team members ----
    const extraMembers = [];

    for (const member of (Array.isArray(members) ? members : [])) {
        const memberName = String((member && member.name) || '').trim().slice(0, 120);
        const memberEmail = String((member && member.email) || '').trim().toLowerCase().slice(0, 190);

        if (!memberName && !memberEmail) continue; // empty row

        if (!memberName || !EMAIL_PATTERN.test(memberEmail)) {
            return res.status(400).json({
                message: 'Each team member needs a name and a valid college email'
            });
        }

        extraMembers.push({ name: memberName, email: memberEmail });
    }

    if (extraMembers.length > MAX_TEAM_SIZE - 1) {
        return res.status(400).json({
            message: `A team can have at most ${MAX_TEAM_SIZE} members including you`
        });
    }

    const memberEmails = extraMembers.map(member => member.email);

    if (
        new Set(memberEmails).size !== memberEmails.length ||
        memberEmails.includes(cleanEmail)
    ) {
        return res.status(400).json({
            message: 'Each team member must have a different email address'
        });
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [guides] = await connection.execute(
            `SELECT id FROM users
             WHERE id = ? AND role = 'guide' AND is_active = 1`,
            [selectedGuideId]
        );

        if (!guides.length) {
            throw new InputError('Selected guide is unavailable');
        }

        // ---- Prevent duplicate teams ----
        const [sameTeam] = await connection.execute(
            `SELECT id FROM teams
             WHERE (team_number = ? AND division = ?)
                OR LOWER(TRIM(project_title)) = LOWER(?)
             LIMIT 1`,
            [cleanTeamNumber, cleanDivision, cleanProjectTitle]
        );

        if (sameTeam.length) {
            throw new InputError(
                'A team with this team number (in this department) or project title ' +
                'already exists. If you belong to that team, use "Join your team" instead.'
            );
        }

        // ---- The leader must not already be listed in another team ----
        const [leaderListed] = await connection.execute(
            'SELECT id FROM team_members WHERE member_email = ? LIMIT 1',
            [cleanEmail]
        );

        if (leaderListed.length) {
            throw new InputError(
                'Your email was already added to a team by your team leader. ' +
                'Please use "Join your team" instead.'
            );
        }

        // ---- Create the leader's account ----
        const passwordHash = await bcrypt.hash(password, 12);

        const [userResult] = await connection.execute(
            `INSERT INTO users (name, email, password_hash, role, mobile)
             VALUES (?, ?, ?, 'student', ?)`,
            [cleanName, cleanEmail, passwordHash, cleanMobile]
        );

        const studentId = userResult.insertId;

        // ---- Create the team ----
        const [teamResult] = await connection.execute(
            `INSERT INTO teams
             (team_name, project_title, division, team_number, guide_id, created_by)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [cleanTeamName, cleanProjectTitle, cleanDivision,
             cleanTeamNumber, selectedGuideId, studentId]
        );

        const teamId = teamResult.insertId;

        await connection.execute(
            `INSERT INTO team_members (team_id, user_id, member_name, member_email)
             VALUES (?, ?, ?, ?)`,
            [teamId, studentId, cleanName, cleanEmail]
        );

        // ---- Add the other members ----
        for (const member of extraMembers) {

            // Already listed in some team?
            const [listed] = await connection.execute(
                'SELECT id FROM team_members WHERE member_email = ? LIMIT 1',
                [member.email]
            );

            if (listed.length) {
                throw new InputError(`${member.email} is already part of a team`);
            }

            // Already has an account? Then link it straight away.
            const [accounts] = await connection.execute(
                'SELECT id, role FROM users WHERE email = ?',
                [member.email]
            );

            let memberUserId = null;

            if (accounts.length) {
                if (accounts[0].role !== 'student') {
                    throw new InputError(`${member.email} cannot be added to a team`);
                }

                const [inTeam] = await connection.execute(
                    'SELECT id FROM team_members WHERE user_id = ? LIMIT 1',
                    [accounts[0].id]
                );

                if (inTeam.length) {
                    throw new InputError(`${member.email} is already part of a team`);
                }

                memberUserId = accounts[0].id;
            }

            await connection.execute(
                `INSERT INTO team_members (team_id, user_id, member_name, member_email)
                 VALUES (?, ?, ?, ?)`,
                [teamId, memberUserId, member.name, member.email]
            );
        }

        await connection.commit();

        const user = { id: studentId, name: cleanName, email: cleanEmail, role: 'student' };

        return res.status(201).json({
            message: 'Team created successfully',
            token: createToken(user),
            user
        });

    } catch (error) {
        await connection.rollback();
        return sendRegistrationError(res, error, 'Registration error:');

    } finally {
        connection.release();
    }
});


// ==========================================
// 2b. TEAM MEMBER JOINS THE TEAM
// The member's email must already be added by the team leader,
// and the team number and project title must match that team.
// URL: /api/auth/join-team
// ==========================================

router.post('/join-team', async (req, res) => {

    const { name, email, password, mobile, teamNumber, projectTitle } = req.body || {};

    if (!name || !email || !password || !teamNumber || !projectTitle) {
        return res.status(400).json({ message: 'Please complete all fields' });
    }

    if (typeof password !== 'string' || password.length < 8) {
        return res.status(400).json({
            message: 'Password must contain at least 8 characters'
        });
    }

    const cleanName = String(name).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanTeamNumber = String(teamNumber).trim();
    const cleanProjectTitle = String(projectTitle).trim();
    const cleanMobile = String(mobile || '').trim().slice(0, 20) || null;

    if (!cleanName || !EMAIL_PATTERN.test(cleanEmail) || !cleanTeamNumber || !cleanProjectTitle) {
        return res.status(400).json({ message: 'Please enter valid details' });
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // The leader must have added this email to a team with the same
        // team number and project title.
        const [invites] = await connection.execute(
            `SELECT m.id AS member_row
             FROM team_members m
             JOIN teams t ON t.id = m.team_id
             WHERE m.member_email = ?
               AND m.user_id IS NULL
               AND t.team_number = ?
               AND LOWER(TRIM(t.project_title)) = LOWER(?)
             LIMIT 1
             FOR UPDATE`,
            [cleanEmail, cleanTeamNumber, cleanProjectTitle]
        );

        if (!invites.length) {
            throw new InputError(
                'No matching team found. Check that your team leader added this email, ' +
                'and that the team number and project title are exactly the same.'
            );
        }

        const [existing] = await connection.execute(
            'SELECT id FROM users WHERE email = ?',
            [cleanEmail]
        );

        if (existing.length) {
            throw new InputError('This email already has an account. Please log in.');
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const [userResult] = await connection.execute(
            `INSERT INTO users (name, email, password_hash, role, mobile)
             VALUES (?, ?, ?, 'student', ?)`,
            [cleanName, cleanEmail, passwordHash, cleanMobile]
        );

        await connection.execute(
            'UPDATE team_members SET user_id = ?, member_name = ? WHERE id = ?',
            [userResult.insertId, cleanName, invites[0].member_row]
        );

        await connection.commit();

        const user = { id: userResult.insertId, name: cleanName, email: cleanEmail, role: 'student' };

        return res.status(201).json({
            message: 'You have joined your team',
            token: createToken(user),
            user
        });

    } catch (error) {
        await connection.rollback();
        return sendRegistrationError(res, error, 'Join team error:');

    } finally {
        connection.release();
    }
});


// ==========================================
// 3. USER LOGIN
// URL: /api/auth/login
// ==========================================

router.post('/login', async (req, res) => {

    try {
        const { email, password, role } = req.body || {};

        if (!email || !password || !role) {
            return res.status(400).json({
                message: 'Email, password and role are required'
            });
        }

        const allowedRoles = [
            'student',
            'guide',
            'reviewer',
            'coordinator',
            'registrar'
        ];

        if (!allowedRoles.includes(role)) {
            return res.status(400).json({
                message: 'Invalid user role'
            });
        }

        const cleanEmail = String(email).trim().toLowerCase();

        const [users] = await pool.execute(
            `SELECT id, name, email, password_hash, role, is_active
             FROM users
             WHERE email = ?
             LIMIT 1`,
            [cleanEmail]
        );

        if (!users.length) {
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        const user = users[0];

        if (!user.is_active || user.role !== role) {
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                message: 'Invalid email or password'
            });
        }

        const safeUser = {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role
        };

        const token = createToken(safeUser);

        return res.json({
            message: 'Login successful',
            token,
            user: safeUser
        });

    } catch (error) {
        console.error('Login error:', error);

        return res.status(500).json({
            message: 'Login failed. Please try again.'
        });
    }
});


// ==========================================
// 4. GET CURRENT LOGGED-IN USER
// URL: /api/auth/me
// ==========================================

router.get('/me', auth, (req, res) => {
    res.json({
        user: req.user
    });
});


// Export router
module.exports = router;