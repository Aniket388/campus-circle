# Campus Circle — NIET Anonymous Student Community

> **Tagline:** One campus. Many perspectives. One circle.  
> **Target Campus:** Noida Institute of Engineering and Technology (NIET)  
> **Authorized Domain:** `@niet.co.in`

---

## 1. Overview

**Campus Circle** is an anonymous, college-verified online community exclusively for verified NIET students. It protects students' personal identities from other students while maintaining clear community guidelines, consent-based messaging, reporting, and accountable moderation.

### Central Principles:
1. **Public Campus Discussion:** Feed with posts, comments, threaded replies, interactive polls, and voting.
2. **Student-Created Groups (Circles):** Open, Request-to-Join, and Invite-Only access modes with strict Row Level Security.
3. **Consent-Based Direct Messaging:** Messages can only be exchanged after the recipient explicitly accepts a chat request.
4. **Strict Identity Isolation:** College emails and real identities are never visible to other students. Gender disclosure is visible exclusively on the detailed profile view and never beside usernames in feeds or message headers.

---

## 2. Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS, Lucide Icons, Plus Jakarta Sans & Inter typography.
- **Backend & Database:** 
  - Embedded relational engine (`node:sqlite` via Node 22 `DatabaseSync` in development).
  - Production Supabase PostgreSQL schema with migrations & Row Level Security in `supabase/migrations/`.
  - Express full-stack API server with Vite integration.
- **Testing:** Native `node:test` test runner with assertion suite in `test/logic.test.ts`.

---

## 3. Quick Start & Local Commands

```bash
# Install dependencies
npm install

# Run unit tests (logic & security rules)
npm test

# Run type checker
npm run lint

# Start full-stack development server (Port 3000)
npm run dev

# Build for production
npm run build
npm start
```

---

## 4. Multi-User Verification & Persona Switcher

To allow testing of multi-student consent, join requests, and moderation workflows without requiring multiple physical mailboxes, the app includes pre-seeded authentic NIET student accounts:
- **`Orbit-482`**: B.Tech CSE 3rd Year (`student.orbit@niet.co.in`)
- **`Nova-294`**: B.Tech ECE 2nd Year (`student.nova@niet.co.in`)
- **`Pixel-731`**: B.Tech IT 4th Year (`student.pixel@niet.co.in`)
- **`Zenith-915`**: Campus Safety Moderator (`moderator.zenith@niet.co.in`)

Switch personas instantly using the user switcher in the top navigation bar to test request acceptance and moderator actions end-to-end.

---

## 5. Security & Privacy Architecture

- **Domain Enforcement:** Server-side validation strictly enforces `@niet.co.in`. Spoofed or sub-domain lookalikes are rejected.
- **Row Level Security:** Private circle posts and direct messages cannot be retrieved via direct API requests by unauthorized accounts.
- **Zero Public Email Exposure:** Emails are queried solely for authentication and account ownership.
- **Moderation Audit History:** All moderator removals, warnings, and suspensions are logged with reasons in `audit_logs`.
