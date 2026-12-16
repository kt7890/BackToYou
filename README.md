# BackToYou

Campus Lost & Found platform. Designed and built by **Kamlakar**.
Stack: Node.js, Express, MongoDB (Mongoose), EJS, Bootstrap 5, Chart.js.

## Run
1. `npm install`
2. Copy `.env.example` to `.env`, then set `MONGODB_URI` (local MongoDB or Atlas) and `SESSION_SECRET`
3. `npm run dev`, then open http://localhost:3000

Make an admin: register, then `npm run make-user -- you@college.edu admin`, then log in again. Roles: student, faculty, security, admin.

## What is built (Phases 1 to 6)
Landing page with live stats, registration and login (bcrypt, CSRF, rate limits, roles), lost and found reports with validated image uploads, browse with search and filters, weighted matching, claim verification workflow, in-app notifications, user dashboard, admin analytics and moderation, security custody desk, QR codes with a safe public page (`/r/:token`), duplicate-report hints, campus hotspot map, activity timeline, abuse reports, and automatic expiry review (`EXPIRY_DAYS`, default 90).

## Not built yet
Forgot password and email notifications, admin management of locations and categories, Cloudinary, seed data and automated tests (Phase 7).

(c) Kamlakar. All rights reserved.
