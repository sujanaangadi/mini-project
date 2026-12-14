
# t12_mini_project

# GateTrack – MySQL + Express

## Run locally
1. Install Node.js 18+ and MySQL 8+ (WampServer's MySQL service can be used).
2. Copy `.env.example` to `.env`, set MySQL credentials and a long random `JWT_SECRET`.
3. From this folder run `npm install`, then `npm run db:init`, then `npm start`.
4. Open http://localhost:3000/portal.html
5. Create staff accounts from this folder, e.g. `node server/create-user.js guide "Guide Name" guide@example.com "StrongPass123!"`, likewise reviewer and coordinator.

## Shared access
The Express server and MySQL database must run on a central always-on server for multiple laptops to share records. For LAN testing, users open `http://SERVER-IP:3000/portal.html`; allow Node through Windows Firewall on a private network. For internet use, deploy with HTTPS, persistent private file storage, backups and a managed database. Users do not install WampServer.

## Document permissions
Student: own team. Guide: teams assigned to that guide. Reviewer: only teams in `reviewer_assignments`. Coordinator: all teams. Coordinator assigns reviewers from the dashboard. File download checks permissions on the server for every request; hiding links is not security.

## Storage and concurrency
Files are stored under `server/uploads` on the server; MySQL stores metadata. Back up both. The submission endpoint uses a MySQL transaction for metadata and a per-team row lock. Filesystem and SQL transactions are not one atomic transaction; failed DB inserts trigger cleanup of uploaded files. Configure persistent storage in deployment. Load-test before claiming support for 100 concurrent users.

## Important
This is a starter integration. The original HTML/CSS files are preserved. Use `portal.html` for the MySQL portal; original role-specific pages remain the prior local prototype. The starter requires further institutional security review, audit logging, malware scanning, secure deployment, and full UI workflow testing before production.
