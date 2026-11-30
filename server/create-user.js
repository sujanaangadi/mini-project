require('dotenv').config();

const pool = require('./db');
const bcrypt = require('bcryptjs');

async function createUser() {
    const [, , role, name, email, password] = process.argv;

    // Validate input
    const allowedRoles = ['guide', 'reviewer', 'coordinator', 'registrar'];

    if (
        !allowedRoles.includes(role) ||
        !name ||
        !email ||
        !password
    ) {
        console.log(
            'Usage: node server/create-user.js <role> "Name" email password'
        );
        process.exitCode = 1;
        return;
    }

    try {
        // Check whether email already exists
        const [existingUsers] = await pool.execute(
            'SELECT id FROM users WHERE email = ?',
            [email.toLowerCase()]
        );

        if (existingUsers.length > 0) {
            console.log('Error: This email is already registered.');
            process.exitCode = 1;
            return;
        }

        // Hash password securely
        const passwordHash = await bcrypt.hash(password, 12);

        // Create account
        await pool.execute(
            `INSERT INTO users
            (name, email, password_hash, role, is_active)
            VALUES (?, ?, ?, ?, 1)`,
            [
                name.trim(),
                email.trim().toLowerCase(),
                passwordHash,
                role
            ]
        );

        console.log(`${role} account created successfully!`);
        console.log(`Name: ${name}`);
        console.log(`Email: ${email.toLowerCase()}`);

    } catch (error) {
        console.error('Account creation failed:', error.message);
        process.exitCode = 1;

    } finally {
        await pool.end();
    }
}

createUser();