// =====================================================
// GateTrack - Main API (all routes need login)
// =====================================================
const express = require('express');
const router = express.Router();

const pool = require('../db');
const { auth, allow } = require('../middleware/auth');

const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// ---------- File upload settings ----------
const uploadDir = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_FILES = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.zip'];

// Maximum size (MB) per file type. Change here or in .env
const MAX_PPT_MB = +(process.env.MAX_PPT_MB || 20);
const MAX_DOC_MB = +(process.env.MAX_DOC_MB || 10);
const MAX_EXTRA_MB = +(process.env.MAX_EXTRA_MB || 25);

function limitMB(fileName) {
    const ext = path.extname(fileName).toLowerCase();
    if (ext === '.ppt' || ext === '.pptx') return MAX_PPT_MB;
    if (ext === '.pdf' || ext === '.doc' || ext === '.docx') return MAX_DOC_MB;
    return MAX_EXTRA_MB;
}

const upload = multer({
    storage: multer.diskStorage({
        destination: uploadDir,
        filename: (req, file, cb) =>
            cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase())
    }),
    limits: {
        fileSize: Math.max(MAX_PPT_MB, MAX_DOC_MB, MAX_EXTRA_MB) * 1024 * 1024,
        files: 10
    },
    fileFilter: (req, file, cb) => {
        const extension = path.extname(file.originalname).toLowerCase();

        if (ALLOWED_FILES.includes(extension)) {
            cb(null, true);
        } else {
            cb(new Error('Only PDF, DOC, DOCX, PPT, PPTX and ZIP files are allowed'));
        }
    }
});

// Every route below needs a logged-in user
router.use(auth);

// The gate list lives in server/gates.json (edit it, then restart the server)
function loadGates() {
    return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'gates.json'), 'utf8'));
}

const gateIds = () => loadGates().map(gate => gate.id);

router.get('/gates', (req, res) => {
    try {
        res.json(loadGates());
    } catch (error) {
        res.status(500).json({ message: 'server/gates.json is not valid JSON' });
    }
});

const STATUS_LABEL = {
    pending: 'Pending',
    approved: 'Approved',
    correction: 'Correction required'
};

// =====================================================
// DASHBOARD  (GET /api/dashboard)
// Returns the teams and submissions that the logged-in
// user is allowed to see. Students also get their own
// team, guide, members and gate progress.
// =====================================================
router.get('/dashboard', async (req, res) => {
    try {
        const user = req.user;

        const teamSelect =
            `SELECT t.*, g.name AS guide_name, g.email AS guide_email
             FROM teams t
             LEFT JOIN users g ON g.id = t.guide_id`;

        let teams;

        if (user.role === 'student') {
            [teams] = await pool.execute(
                `${teamSelect}
                 JOIN team_members m ON m.team_id = t.id
                 WHERE m.user_id = ?`,
                [user.id]
            );
        } else if (user.role === 'guide') {
            [teams] = await pool.execute(
                `${teamSelect} WHERE t.guide_id = ? ORDER BY t.id`,
                [user.id]
            );
        } else if (user.role === 'reviewer') {
            [teams] = await pool.execute(
                `${teamSelect}
                 JOIN reviewer_assignments a ON a.team_id = t.id
                 WHERE a.reviewer_id = ? AND a.is_active = 1
                 ORDER BY t.id`,
                [user.id]
            );
        } else {
            // coordinator and registrar see everything
            [teams] = await pool.execute(`${teamSelect} ORDER BY t.id`);
        }

        // ---------- Submissions of those teams ----------
        let submissions = [];
        const teamIds = teams.map(team => team.id);

        if (teamIds.length) {
            const marks = teamIds.map(() => '?').join(',');

            [submissions] = await pool.execute(
                `SELECT s.*,
                        t.team_name, t.team_number, t.project_title,
                        s.status AS guide_status,
                        rv.decision AS review_status,
                        rv.observation AS reviewer_comment,
                        rv.score AS review_score,
                        rv.created_at AS reviewed_at,
                        rv.score_details,
                        ru.name AS reviewer_name,
                        CASE WHEN rv.id IS NULL THEN 'pending' ELSE 'completed' END
                            AS reviewer_status
                 FROM submissions s
                 JOIN teams t ON t.id = s.team_id
                 LEFT JOIN reviews rv ON rv.id = (
                     SELECT MAX(r2.id) FROM reviews r2 WHERE r2.submission_id = s.id
                 )
                 LEFT JOIN users ru ON ru.id = rv.reviewer_id
                 WHERE s.team_id IN (${marks})
                 ORDER BY s.submitted_at DESC, s.id DESC`,
                teamIds
            );

            // Attach files with a single query
            if (submissions.length) {
                const subIds = submissions.map(item => item.id);
                const subMarks = subIds.map(() => '?').join(',');

                const [files] = await pool.execute(
                    `SELECT id, submission_id, original_name, size_bytes
                     FROM submission_files
                     WHERE submission_id IN (${subMarks})`,
                    subIds
                );

                submissions.forEach(item => {
                    item.files = files.filter(file => file.submission_id === item.id);
                });
            }
        }

        const response = { teams, submissions };

        // ---------- Extra information for students ----------
        if (user.role === 'student') {
            const [[student]] = await pool.execute(
                'SELECT id, name, email, mobile FROM users WHERE id = ?',
                [user.id]
            );

            const team = teams[0] || null;

            response.student = student;
            response.team = team;
            response.guide = team
                ? { name: team.guide_name, email: team.guide_email }
                : null;

            response.members = [];
            response.reviewers = [];
            if (team) {
                const [reviewers] = await pool.execute(
                    `SELECT u.name, u.email
                     FROM reviewer_assignments a
                     JOIN users u ON u.id = a.reviewer_id
                     WHERE a.team_id = ? AND a.is_active = 1`,
                    [team.id]
                );
                response.reviewers = reviewers;

                const [members] = await pool.execute(
                    `SELECT member_name AS name, member_email AS email,
                            (user_id IS NOT NULL) AS joined
                     FROM team_members
                     WHERE team_id = ?
                     ORDER BY id`,
                    [team.id]
                );
                response.members = members;
            }

            // Latest status of every gate (G0 - G5)
            response.gates = {};
            gateIds().forEach(gate => {
                const latest = submissions
                    .filter(item => item.gate === gate)
                    .sort((a, b) => b.version - a.version)[0];

                if (latest) {
                    let label;
                    let state;

                    if (latest.status === 'pending') {
                        label = 'Waiting for guide review';
                        state = 'pending';
                    } else if (latest.status === 'correction') {
                        label = 'Correction required by guide. Please resubmit';
                        state = 'correction';
                    } else if (latest.review_status === 'approved') {
                        label = 'Approved by guide and reviewer';
                        state = 'approved';
                    } else if (latest.review_status === 'correction') {
                        label = 'Reviewer asks for improvement';
                        state = 'correction';
                    } else {
                        label = 'Approved by guide. Waiting for reviewer';
                        state = 'pending';
                    }

                    response.gates[gate] = {
                        status: label,
                        state: state,
                        version: latest.version,
                        submission_id: latest.id,
                        files: latest.files || []
                    };
                }
            });
        }

        res.json(response);

    } catch (error) {
        console.error('Dashboard error:', error);
        res.status(500).json({ message: 'Dashboard failed' });
    }
});

// =====================================================
// REVIEWERS LIST  (coordinator only)
// =====================================================
router.get('/reviewers', allow('coordinator'), async (req, res) => {
    try {
        const [reviewers] = await pool.execute(
            `SELECT id, name, email
             FROM users
             WHERE role = 'reviewer' AND is_active = 1
             ORDER BY name`
        );

        res.json(reviewers);

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Unable to load reviewers' });
    }
});

// =====================================================
// ASSIGN REVIEWER TO A TEAM  (coordinator only)
// Send either { reviewerId, submissionId } or { reviewerId, teamId }
// =====================================================
router.post('/reviewer-assignments', allow('coordinator'), async (req, res) => {
    try {
        const { reviewerId, submissionId } = req.body || {};
        let teamId = req.body && req.body.teamId;

        // Find the team from the submission number when given
        if (!teamId && submissionId) {
            const [rows] = await pool.execute(
                'SELECT team_id FROM submissions WHERE id = ?',
                [submissionId]
            );

            if (!rows.length) {
                return res.status(400).json({ message: 'Submission ID not found' });
            }

            teamId = rows[0].team_id;
        }

        const [reviewers] = await pool.execute(
            "SELECT id FROM users WHERE id = ? AND role = 'reviewer' AND is_active = 1",
            [reviewerId]
        );

        const [teamRows] = await pool.execute(
            'SELECT id FROM teams WHERE id = ?',
            [teamId]
        );

        if (!reviewers.length || !teamRows.length) {
            return res.status(400).json({ message: 'Select a valid reviewer and submission' });
        }

        await pool.execute(
            `INSERT INTO reviewer_assignments (reviewer_id, team_id, assigned_by)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE
                is_active = TRUE,
                assigned_by = VALUES(assigned_by),
                assigned_at = CURRENT_TIMESTAMP`,
            [reviewerId, teamId, req.user.id]
        );

        res.status(201).json({ message: 'Reviewer assigned to team' });

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Assignment failed' });
    }
});

// =====================================================
// STUDENT SUBMITS DOCUMENTS  (POST /api/submissions)
// Form fields: gate, description, documents (file)
// =====================================================
router.post(
    '/submissions',
    allow('student'),
    (req, res, next) => upload.array('documents', 10)(req, res, error =>
        error ? res.status(400).json({ message: error.message }) : next()
    ),
    async (req, res) => {
        const files = req.files || [];
        const gate = (req.body && req.body.gate) || '';
        const description = String((req.body && req.body.description) || '').trim() || null;

        const removeUploadedFiles = () =>
            files.forEach(file => fs.unlink(file.path, () => {}));

        if (!gateIds().includes(gate) || !files.length) {
            removeUploadedFiles();
            return res.status(400).json({ message: 'Choose a gate and at least one file' });
        }

        const tooBig = files.find(f => f.size > limitMB(f.originalname) * 1024 * 1024);

        if (tooBig) {
            removeUploadedFiles();
            return res.status(400).json({
                message: `${tooBig.originalname} is larger than ${limitMB(tooBig.originalname)} MB`
            });
        }

        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [teamRows] = await connection.execute(
                `SELECT t.id
                 FROM teams t
                 JOIN team_members m ON m.team_id = t.id
                 WHERE m.user_id = ?
                 LIMIT 1 FOR UPDATE`,
                [req.user.id]
            );

            if (!teamRows.length) {
                throw new Error('No team found for your account');
            }

            const teamId = teamRows[0].id;

            const [last] = await connection.execute(
                `SELECT id, status, version
                 FROM submissions
                 WHERE team_id = ? AND gate = ?
                 ORDER BY version DESC
                 LIMIT 1 FOR UPDATE`,
                [teamId, gate]
            );

            let submissionId;

            if (last.length && last[0].status === 'approved') {
                throw new Error('Your guide has approved this gate, so no more files can be submitted.');
            }

            if (last.length && last[0].status === 'pending') {
                // Before approval: add files to the current submission
                submissionId = last[0].id;

                const [[count]] = await connection.execute(
                    'SELECT COUNT(*) AS n FROM submission_files WHERE submission_id = ?',
                    [submissionId]
                );

                if (count.n + files.length > 10) {
                    throw new Error('A submission can have at most 10 files. Delete a file first.');
                }
            } else {
                // First submission, or resubmission after a correction
                const [created] = await connection.execute(
                    `INSERT INTO submissions
                     (team_id, gate, version, status, submitted_by, description)
                     VALUES (?, ?, ?, 'pending', ?, ?)`,
                    [teamId, gate, last.length ? last[0].version + 1 : 1, req.user.id, description]
                );
                submissionId = created.insertId;
            }

            for (const file of files) {
                await connection.execute(
                    `INSERT INTO submission_files
                     (submission_id, original_name, stored_name, mime_type, size_bytes)
                     VALUES (?, ?, ?, ?, ?)`,
                    [submissionId, file.originalname, file.filename, file.mimetype, file.size]
                );
            }

            await connection.commit();

            res.status(201).json({
                message: 'Documents uploaded',
                submissionId: submissionId
            });

        } catch (error) {
            await connection.rollback();
            removeUploadedFiles();
            res.status(400).json({ message: error.message });

        } finally {
            connection.release();
        }
    }
);

// =====================================================
// DOWNLOAD A SUBMITTED FILE  (only authorised users)
// =====================================================
router.get('/submissions/:sid/files/:fid', async (req, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT f.*, sub.team_id, t.guide_id
             FROM submission_files f
             JOIN submissions sub ON sub.id = f.submission_id
             JOIN teams t ON t.id = sub.team_id
             WHERE sub.id = ? AND f.id = ?`,
            [req.params.sid, req.params.fid]
        );

        if (!rows.length) return res.sendStatus(404);

        const file = rows[0];
        const user = req.user;
        let allowed = false;

        if (user.role === 'coordinator' || user.role === 'registrar') {
            allowed = true;

        } else if (user.role === 'student') {
            const [member] = await pool.execute(
                'SELECT id FROM team_members WHERE team_id = ? AND user_id = ?',
                [file.team_id, user.id]
            );
            allowed = member.length > 0;

        } else if (user.role === 'guide') {
            allowed = Number(file.guide_id) === Number(user.id);

        } else if (user.role === 'reviewer') {
            const [assignment] = await pool.execute(
                `SELECT id FROM reviewer_assignments
                 WHERE reviewer_id = ? AND team_id = ? AND is_active = 1`,
                [user.id, file.team_id]
            );
            allowed = assignment.length > 0;
        }

        if (!allowed) {
            return res.status(403).json({ message: 'You are not assigned to this team' });
        }

        const filePath = path.join(uploadDir, file.stored_name);

        if (!fs.existsSync(filePath)) return res.sendStatus(404);

        res.download(filePath, file.original_name);

    } catch (error) {
        console.error(error);
        res.sendStatus(500);
    }
});

// =====================================================
// STUDENT DELETES A FILE (only before the guide approves)
// =====================================================
router.delete('/submissions/:sid/files/:fid', allow('student'), async (req, res) => {
    try {
        const [rows] = await pool.execute(
            `SELECT f.id, f.stored_name, sub.status, sub.team_id, sub.gate, sub.version
             FROM submission_files f
             JOIN submissions sub ON sub.id = f.submission_id
             JOIN team_members m ON m.team_id = sub.team_id AND m.user_id = ?
             WHERE sub.id = ? AND f.id = ?`,
            [req.user.id, req.params.sid, req.params.fid]
        );

        if (!rows.length) return res.status(404).json({ message: 'File not found' });

        const file = rows[0];

        const [[latest]] = await pool.execute(
            'SELECT MAX(version) AS v FROM submissions WHERE team_id = ? AND gate = ?',
            [file.team_id, file.gate]
        );

        if (file.status === 'approved' || latest.v !== file.version) {
            return res.status(403).json({
                message: 'Files cannot be deleted after your guide has approved this gate'
            });
        }

        await pool.execute('DELETE FROM submission_files WHERE id = ?', [file.id]);
        fs.unlink(path.join(uploadDir, file.stored_name), () => {});

        res.json({ message: 'File deleted' });

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Could not delete the file' });
    }
});

// =====================================================
// GUIDE DECISION  (POST /api/submissions/:id/decision)
// Accepts { decision, comments } or { status, comment }
// =====================================================
router.post('/submissions/:id/decision', allow('guide'), async (req, res) => {
    try {
        const body = req.body || {};
        const status = body.status || body.decision;
        const comment = String(body.comment || body.comments || '').trim();

        if (!['approved', 'correction'].includes(status)) {
            return res.status(400).json({ message: 'Decision must be approved or correction' });
        }

        if (status === 'correction' && !comment) {
            return res.status(400).json({ message: 'Please enter correction instructions' });
        }

        if (status === 'approved') {
            const [[count]] = await pool.execute(
                'SELECT COUNT(*) AS n FROM submission_files WHERE submission_id = ?',
                [req.params.id]
            );

            if (!count.n) {
                return res.status(400).json({ message: 'This submission has no documents to approve' });
            }
        }

        const [result] = await pool.execute(
            `UPDATE submissions sub
             JOIN teams t ON t.id = sub.team_id
             SET sub.status = ?, sub.guide_comment = ?, sub.decided_at = NOW()
             WHERE sub.id = ? AND t.guide_id = ? AND sub.status = 'pending'`,
            [status, comment || null, req.params.id, req.user.id]
        );

        if (!result.affectedRows) {
            return res.status(400).json({
                message: 'Submission not found, not assigned to you, or already decided'
            });
        }

        res.json({ message: 'Decision saved', updated: result.affectedRows });

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Decision could not be saved' });
    }
});

// =====================================================
// REVIEWER EVALUATION  (POST /api/reviews)
// Body: { submissionId, technicalScore, innovationScore,
//         presentationScore, documentationScore,
//         teamworkScore, feedback, decision }
// =====================================================
router.post('/reviews', allow('reviewer'), async (req, res) => {
    try {
        const body = req.body || {};

        const scoreFields = [
            'technicalScore',
            'innovationScore',
            'presentationScore',
            'documentationScore',
            'teamworkScore'
        ];

        const scores = {};
        let total = 0;

        for (const field of scoreFields) {
            const value = Number(body[field]);

            if (!Number.isInteger(value) || value < 0 || value > 20) {
                return res.status(400).json({
                    message: 'Each score must be a whole number between 0 and 20'
                });
            }

            scores[field] = value;
            total += value;
        }

        const feedback = String(body.feedback || '').trim();
        const decision = body.decision;

        if (!feedback || !['approved', 'correction'].includes(decision)) {
            return res.status(400).json({
                message: 'Please enter feedback and select a decision'
            });
        }

        const [subs] = await pool.execute(
            'SELECT id, team_id, gate, status FROM submissions WHERE id = ?',
            [body.submissionId]
        );

        if (!subs.length) {
            return res.status(400).json({ message: 'Submission not found' });
        }

        const sub = subs[0];

        const [assignment] = await pool.execute(
            `SELECT id FROM reviewer_assignments
             WHERE reviewer_id = ? AND team_id = ? AND is_active = 1`,
            [req.user.id, sub.team_id]
        );

        if (!assignment.length) {
            return res.status(403).json({ message: 'This team is not assigned to you' });
        }

        if (sub.status !== 'approved') {
            return res.status(400).json({
                message: 'The guide must approve this submission before evaluation'
            });
        }

        const [already] = await pool.execute(
            'SELECT id FROM reviews WHERE submission_id = ? AND reviewer_id = ?',
            [sub.id, req.user.id]
        );

        if (already.length) {
            return res.status(409).json({ message: 'You have already evaluated this submission' });
        }

        await pool.execute(
            `INSERT INTO reviews
             (team_id, gate, reviewer_id, score, observation,
              submission_id, decision, score_details)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                sub.team_id,
                sub.gate,
                req.user.id,
                total,
                feedback,
                sub.id,
                decision,
                JSON.stringify(scores)
            ]
        );

        res.status(201).json({ message: 'Review saved', totalScore: total });

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Evaluation could not be saved' });
    }
});

module.exports = router;