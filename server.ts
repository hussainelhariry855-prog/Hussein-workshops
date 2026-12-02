import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import 'dotenv/config';
import {
  db,
  hashPassword,
  initDatabase,
  MATERIALS_DIR,
  SUBMISSIONS_DIR,
  UPLOAD_DIR,
  verifyPassword,
} from './server/db.ts';
import {
  attachOptionalUser,
  AuthedRequest,
  isSafeHttpUrl,
  loadUserById,
  requireAuth,
  requireRole,
  signAuthToken,
  UserRole,
} from './server/auth.ts';
import {
  generateAdminCurriculumRecommendations,
  generateStudentRecommendations,
} from './server/gemini.ts';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '2mb' }));

// Confined upload storage with strict extension allowlist
const ALLOWED_EXTS = new Set([
  '.pdf',
  '.zip',
  '.md',
  '.txt',
  '.pptx',
  '.docx',
  '.csv',
  '.png',
  '.jpg',
  '.jpeg',
]);

function makeMulterStorage(destDir: string) {
  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, destDir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      cb(null, safeName);
    },
  });
}

function fileFilter(_req: express.Request, file: Express.Multer.File, cb: multer.FileFilterCallback) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTS.has(ext)) {
    cb(new Error('Unsupported file extension. Allowed: PDF, ZIP, MD, TXT, PPTX, DOCX, CSV, PNG, JPG.'));
    return;
  }
  cb(null, true);
}

const uploadMaterial = multer({
  storage: makeMulterStorage(MATERIALS_DIR),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter,
});

const uploadSubmission = multer({
  storage: makeMulterStorage(SUBMISSIONS_DIR),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter,
});

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function sendSafeFile(res: express.Response, relativePath: string, downloadName: string): void {
  const resolved = path.resolve(UPLOAD_DIR, relativePath);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.download(resolved, path.basename(downloadName));
}

function createNotification(
  userId: string,
  title: string,
  titleAr: string,
  message: string,
  messageAr: string,
  kind = 'info'
): void {
  db.prepare(
    `INSERT INTO notifications (id, user_id, title, title_ar, message, message_ar, kind, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    `notif-${crypto.randomUUID()}`,
    userId,
    title,
    titleAr,
    message,
    messageAr,
    kind,
    new Date().toISOString()
  );
}

// ---------------- AUTH ROUTES ----------------

app.post('/api/auth/register', (req, res) => {
  const { name, name_ar, email, password, role, university, college, major, career_goal, interests } =
    req.body || {};

  if (!name || !email || !password) {
    res.status(400).json({ error: 'Name, email, and password are required.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  const cleanEmail = String(email).trim().toLowerCase();
  const safeRole: UserRole = role === 'organizer' ? 'organizer' : 'student';

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = `usr-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const interestsArr = Array.isArray(interests) ? interests.map(String) : [];

  db.prepare(
    `INSERT INTO users (id, name, name_ar, email, password_hash, role, university, college, major, career_goal, interests_json, avatar_url, passport_public, bio, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 1, '', ?)`
  ).run(
    userId,
    String(name).trim(),
    String(name_ar || name).trim(),
    cleanEmail,
    hashPassword(password),
    safeRole,
    String(university || 'Cairo University').trim(),
    String(college || 'Faculty of Engineering').trim(),
    String(major || 'Computer Engineering').trim(),
    String(career_goal || '').trim(),
    JSON.stringify(interestsArr),
    now
  );

  createNotification(
    userId,
    'Welcome to Workshop Hub',
    'مرحباً بك في مركز الورش الجامعية',
    'Complete your career goal and register for your first hands-on workshop to start building your Skill Passport.',
    'حدد هدفك المهني وسجل في أول ورشة عملية لبناء جواز مهاراتك الموثق.',
    'info'
  );

  const user = loadUserById(userId);
  const token = signAuthToken(userId, safeRole);
  res.status(201).json({ token, user });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const cleanEmail = String(email).trim().toLowerCase();
  const row = db
    .prepare('SELECT id, role, password_hash FROM users WHERE email = ?')
    .get(cleanEmail) as { id: string; role: UserRole; password_hash: string } | undefined;

  if (!row || !verifyPassword(String(password), row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const user = loadUserById(row.id);
  const token = signAuthToken(row.id, row.role);
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const { career_goal, interests, bio, passport_public, university, college, major } = req.body || {};

  const updatedInterests = Array.isArray(interests)
    ? JSON.stringify(interests.map(String))
    : JSON.stringify(user.interests);

  db.prepare(
    `UPDATE users SET
      career_goal = ?,
      interests_json = ?,
      bio = ?,
      passport_public = ?,
      university = ?,
      college = ?,
      major = ?
     WHERE id = ?`
  ).run(
    career_goal !== undefined ? String(career_goal).trim() : user.career_goal,
    updatedInterests,
    bio !== undefined ? String(bio).trim() : user.bio,
    passport_public !== undefined ? (passport_public ? 1 : 0) : user.passport_public ? 1 : 0,
    university !== undefined ? String(university).trim() : user.university,
    college !== undefined ? String(college).trim() : user.college,
    major !== undefined ? String(major).trim() : user.major,
    user.id
  );

  res.json({ user: loadUserById(user.id) });
});

// ---------------- WORKSHOPS ROUTES ----------------

app.get('/api/workshops', attachOptionalUser, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT w.*, u.name as organizer_name
       FROM workshops w
       JOIN users u ON u.id = w.organizer_id
       ORDER BY w.date_iso ASC, w.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const workshops = rows.map((w) => {
    const id = String(w.id);
    const regCounts = db
      .prepare(
        `SELECT
          SUM(CASE WHEN status = 'registered' THEN 1 ELSE 0 END) as registered_count,
          SUM(CASE WHEN status = 'waitlisted' THEN 1 ELSE 0 END) as waitlisted_count,
          SUM(CASE WHEN attended = 1 THEN 1 ELSE 0 END) as attended_count
         FROM registrations WHERE workshop_id = ?`
      )
      .get(id) as { registered_count: number | null; waitlisted_count: number | null; attended_count: number | null };

    const ratingRow = db
      .prepare('SELECT AVG(rating) as avg_rating, COUNT(*) as review_count FROM reviews WHERE workshop_id = ?')
      .get(id) as { avg_rating: number | null; review_count: number };

    const materials = db
      .prepare('SELECT id, title, file_name, file_size, mime_type, created_at FROM materials WHERE workshop_id = ? ORDER BY created_at DESC')
      .all(id);

    const reviews = db
      .prepare(
        `SELECT r.id, r.rating, r.comment, r.created_at, u.name as student_name, u.college as student_college
         FROM reviews r JOIN users u ON u.id = r.student_id
         WHERE r.workshop_id = ? ORDER BY r.created_at DESC`
      )
      .all(id);

    let myRegistration = null;
    let mySubmission = null;
    let myCertificate = null;
    let myReview = null;

    if (req.user) {
      myRegistration =
        db
          .prepare('SELECT id, status, attended, attended_at, qr_token FROM registrations WHERE workshop_id = ? AND student_id = ?')
          .get(id, req.user.id) || null;
      const subRow = db
        .prepare('SELECT * FROM submissions WHERE workshop_id = ? AND student_id = ? ORDER BY created_at DESC LIMIT 1')
        .get(id, req.user.id) as Record<string, unknown> | undefined;
      if (subRow) {
        mySubmission = {
          ...subRow,
          verified_skills: parseJsonArray(String(subRow.verified_skills_json || '[]')),
        };
      }
      const certRow = db
        .prepare('SELECT * FROM certificates WHERE workshop_id = ? AND student_id = ?')
        .get(id, req.user.id) as Record<string, unknown> | undefined;
      if (certRow) {
        myCertificate = {
          ...certRow,
          verified_skills: parseJsonArray(String(certRow.verified_skills_json || '[]')),
        };
      }
      myReview =
        db
          .prepare('SELECT id, rating, comment FROM reviews WHERE workshop_id = ? AND student_id = ?')
          .get(id, req.user.id) || null;
    }

    const canSeeSecret =
      req.user && (req.user.role === 'admin' || req.user.id === String(w.organizer_id));

    return {
      id,
      title: w.title,
      title_ar: w.title_ar,
      description: w.description,
      description_ar: w.description_ar,
      category: w.category,
      level: w.level,
      college: w.college,
      university: w.university,
      instructor_name: w.instructor_name,
      instructor_title: w.instructor_title,
      organizer_id: w.organizer_id,
      organizer_name: w.organizer_name,
      date_iso: w.date_iso,
      time_range: w.time_range,
      location: w.location,
      capacity: Number(w.capacity),
      requirements: w.requirements,
      skills: parseJsonArray(String(w.skills_json || '[]')),
      practical_task_brief: w.practical_task_brief,
      image_url: w.image_url,
      status: w.status,
      qr_secret: canSeeSecret ? w.qr_secret : undefined,
      registered_count: Number(regCounts.registered_count || 0),
      waitlisted_count: Number(regCounts.waitlisted_count || 0),
      attended_count: Number(regCounts.attended_count || 0),
      avg_rating: ratingRow.avg_rating ? Number(ratingRow.avg_rating.toFixed(1)) : null,
      review_count: ratingRow.review_count,
      materials,
      reviews,
      my_registration: myRegistration,
      my_submission: mySubmission,
      my_certificate: myCertificate,
      my_review: myReview,
    };
  });

  res.json({ workshops });
});

app.post('/api/workshops', requireAuth, requireRole('organizer', 'admin'), (req: AuthedRequest, res) => {
  const user = req.user!;
  const {
    title,
    title_ar,
    description,
    description_ar,
    category,
    level,
    college,
    university,
    instructor_name,
    instructor_title,
    date_iso,
    time_range,
    location,
    capacity,
    requirements,
    skills,
    practical_task_brief,
  } = req.body || {};

  if (!title || !description || !category || !date_iso || !location) {
    res.status(400).json({ error: 'Title, description, category, date, and location are required.' });
    return;
  }

  const capNum = Math.max(5, Math.min(500, Number(capacity) || 30));
  const id = `ws-${crypto.randomBytes(4).toString('hex')}`;
  const qrSecret = `WH-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();
  const skillsList = Array.isArray(skills)
    ? skills.map(String).filter(Boolean)
    : String(skills || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  db.prepare(
    `INSERT INTO workshops (id, title, title_ar, description, description_ar, category, level, college, university, instructor_name, instructor_title, organizer_id, date_iso, time_range, location, capacity, requirements, skills_json, practical_task_brief, image_url, qr_secret, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 'published', ?)`
  ).run(
    id,
    String(title).trim(),
    String(title_ar || title).trim(),
    String(description).trim(),
    String(description_ar || description).trim(),
    String(category).trim(),
    ['Beginner', 'Intermediate', 'Advanced'].includes(String(level)) ? String(level) : 'Intermediate',
    String(college || user.college).trim(),
    String(university || user.university).trim(),
    String(instructor_name || user.name).trim(),
    String(instructor_title || 'Workshop Lead').trim(),
    user.id,
    String(date_iso).trim(),
    String(time_range || '10:00 – 14:00').trim(),
    String(location).trim(),
    capNum,
    String(requirements || '').trim(),
    JSON.stringify(skillsList),
    String(practical_task_brief || 'Complete the hands-on workshop deliverable and upload your repository or report.').trim(),
    qrSecret,
    now
  );

  res.status(201).json({ id, qr_secret: qrSecret });
});

app.patch('/api/workshops/:id', requireAuth, requireRole('organizer', 'admin'), (req: AuthedRequest, res) => {
  const existing = db.prepare('SELECT * FROM workshops WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Workshop not found.' });
    return;
  }
  if (req.user!.role !== 'admin' && String(existing.organizer_id) !== req.user!.id) {
    res.status(403).json({ error: 'Only the workshop organizer or an admin can edit this workshop.' });
    return;
  }

  const body = req.body || {};
  const skillsList = Array.isArray(body.skills)
    ? JSON.stringify(body.skills.map(String))
    : String(existing.skills_json);

  db.prepare(
    `UPDATE workshops SET
      title = ?, title_ar = ?, description = ?, description_ar = ?,
      category = ?, level = ?, college = ?, university = ?,
      date_iso = ?, time_range = ?, location = ?, capacity = ?,
      requirements = ?, skills_json = ?, practical_task_brief = ?, status = ?
     WHERE id = ?`
  ).run(
    body.title !== undefined ? String(body.title).trim() : existing.title,
    body.title_ar !== undefined ? String(body.title_ar).trim() : existing.title_ar,
    body.description !== undefined ? String(body.description).trim() : existing.description,
    body.description_ar !== undefined ? String(body.description_ar).trim() : existing.description_ar,
    body.category !== undefined ? String(body.category).trim() : existing.category,
    body.level !== undefined ? String(body.level) : existing.level,
    body.college !== undefined ? String(body.college).trim() : existing.college,
    body.university !== undefined ? String(body.university).trim() : existing.university,
    body.date_iso !== undefined ? String(body.date_iso).trim() : existing.date_iso,
    body.time_range !== undefined ? String(body.time_range).trim() : existing.time_range,
    body.location !== undefined ? String(body.location).trim() : existing.location,
    body.capacity !== undefined ? Math.max(5, Number(body.capacity) || 30) : existing.capacity,
    body.requirements !== undefined ? String(body.requirements).trim() : existing.requirements,
    skillsList,
    body.practical_task_brief !== undefined
      ? String(body.practical_task_brief).trim()
      : existing.practical_task_brief,
    body.status !== undefined ? String(body.status) : existing.status,
    req.params.id
  );

  res.json({ ok: true });
});

app.delete('/api/workshops/:id', requireAuth, requireRole('organizer', 'admin'), (req: AuthedRequest, res) => {
  const existing = db.prepare('SELECT organizer_id FROM workshops WHERE id = ?').get(req.params.id) as
    | { organizer_id: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Workshop not found.' });
    return;
  }
  if (req.user!.role !== 'admin' && existing.organizer_id !== req.user!.id) {
    res.status(403).json({ error: 'Permission denied.' });
    return;
  }
  db.prepare('DELETE FROM workshops WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.get('/api/workshops/:id/qr', requireAuth, requireRole('organizer', 'admin'), async (req: AuthedRequest, res) => {
  const ws = db.prepare('SELECT id, title, organizer_id, qr_secret FROM workshops WHERE id = ?').get(req.params.id) as
    | { id: string; title: string; organizer_id: string; qr_secret: string }
    | undefined;
  if (!ws) {
    res.status(404).json({ error: 'Workshop not found.' });
    return;
  }
  if (req.user!.role !== 'admin' && ws.organizer_id !== req.user!.id) {
    res.status(403).json({ error: 'Permission denied.' });
    return;
  }
  const payload = `WORKSHOP_HUB_ATTEND:${ws.id}:${ws.qr_secret}`;
  const qrDataUrl = await QRCode.toDataURL(payload, { width: 320, margin: 2 });
  res.json({ payload, qr_secret: ws.qr_secret, qrDataUrl });
});

app.get('/api/workshops/:id/roster', requireAuth, requireRole('organizer', 'admin'), (req: AuthedRequest, res) => {
  const ws = db.prepare('SELECT id, organizer_id FROM workshops WHERE id = ?').get(req.params.id) as
    | { id: string; organizer_id: string }
    | undefined;
  if (!ws) {
    res.status(404).json({ error: 'Workshop not found.' });
    return;
  }
  if (req.user!.role !== 'admin' && ws.organizer_id !== req.user!.id) {
    res.status(403).json({ error: 'Permission denied.' });
    return;
  }

  const registrations = db
    .prepare(
      `SELECT r.*, u.name as student_name, u.name_ar as student_name_ar, u.email as student_email, u.college, u.major, u.university
       FROM registrations r
       JOIN users u ON u.id = r.student_id
       WHERE r.workshop_id = ?
       ORDER BY r.status ASC, r.created_at ASC`
    )
    .all(ws.id);

  const submissions = db
    .prepare(
      `SELECT s.*, u.name as student_name, u.name_ar as student_name_ar, u.college, u.major
       FROM submissions s
       JOIN users u ON u.id = s.student_id
       WHERE s.workshop_id = ?
       ORDER BY s.created_at DESC`
    )
    .all(ws.id) as Array<Record<string, unknown>>;

  const certificates = db
    .prepare(
      `SELECT c.*, u.name as student_name
       FROM certificates c JOIN users u ON u.id = c.student_id
       WHERE c.workshop_id = ?`
    )
    .all(ws.id) as Array<Record<string, unknown>>;

  res.json({
    registrations,
    submissions: submissions.map((s) => ({
      ...s,
      verified_skills: parseJsonArray(String(s.verified_skills_json || '[]')),
    })),
    certificates: certificates.map((c) => ({
      ...c,
      verified_skills: parseJsonArray(String(c.verified_skills_json || '[]')),
    })),
  });
});

// ---------------- REGISTRATIONS & QR ATTENDANCE ----------------

app.post('/api/workshops/:id/register', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const ws = db.prepare('SELECT id, title, title_ar, capacity FROM workshops WHERE id = ?').get(req.params.id) as
    | { id: string; title: string; title_ar: string; capacity: number }
    | undefined;
  if (!ws) {
    res.status(404).json({ error: 'Workshop not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, status FROM registrations WHERE workshop_id = ? AND student_id = ?')
    .get(ws.id, user.id) as { id: string; status: string } | undefined;

  if (existing && existing.status !== 'cancelled') {
    res.status(409).json({ error: 'Already registered or waitlisted for this workshop.' });
    return;
  }

  const activeCountRow = db
    .prepare("SELECT COUNT(*) as cnt FROM registrations WHERE workshop_id = ? AND status = 'registered'")
    .get(ws.id) as { cnt: number };

  const newStatus = activeCountRow.cnt < ws.capacity ? 'registered' : 'waitlisted';
  const now = new Date().toISOString();
  const qrToken = `QR-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

  if (existing) {
    db.prepare(
      'UPDATE registrations SET status = ?, attended = 0, attended_at = NULL, qr_token = ?, created_at = ? WHERE id = ?'
    ).run(newStatus, qrToken, now, existing.id);
  } else {
    db.prepare(
      `INSERT INTO registrations (id, workshop_id, student_id, status, attended, attended_at, qr_token, created_at)
       VALUES (?, ?, ?, ?, 0, NULL, ?, ?)`
    ).run(`reg-${crypto.randomUUID()}`, ws.id, user.id, newStatus, qrToken, now);
  }

  createNotification(
    user.id,
    newStatus === 'registered' ? `Confirmed: ${ws.title}` : `Waitlisted: ${ws.title}`,
    newStatus === 'registered' ? `تم تأكيد التسجيل: ${ws.title_ar}` : `قائمة الانتظار: ${ws.title_ar}`,
    newStatus === 'registered'
      ? 'Your seat is reserved. Scan the session QR code when you arrive.'
      : 'Workshop is currently at capacity. You have been placed on the waitlist.',
    newStatus === 'registered'
      ? 'تم حجز مقعدك بنجاح. امسح رمز QR عند الحضور لتأكيد مشاركتك.'
      : 'الورشة مكتملة حالياً وتمت إضافتك إلى قائمة الانتظار.',
    newStatus === 'registered' ? 'success' : 'reminder'
  );

  res.status(201).json({ status: newStatus });
});

app.post('/api/workshops/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const ws = db.prepare('SELECT id, title, title_ar FROM workshops WHERE id = ?').get(req.params.id) as
    | { id: string; title: string; title_ar: string }
    | undefined;
  if (!ws) {
    res.status(404).json({ error: 'Workshop not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, status FROM registrations WHERE workshop_id = ? AND student_id = ?')
    .get(ws.id, user.id) as { id: string; status: string } | undefined;

  if (!existing || existing.status === 'cancelled') {
    res.status(404).json({ error: 'No active registration found.' });
    return;
  }

  const wasRegistered = existing.status === 'registered';
  db.prepare("UPDATE registrations SET status = 'cancelled' WHERE id = ?").run(existing.id);

  // Promote first waitlisted student if a seat opened up
  if (wasRegistered) {
    const nextWaitlisted = db
      .prepare(
        "SELECT id, student_id FROM registrations WHERE workshop_id = ? AND status = 'waitlisted' ORDER BY created_at ASC LIMIT 1"
      )
      .get(ws.id) as { id: string; student_id: string } | undefined;
    if (nextWaitlisted) {
      db.prepare("UPDATE registrations SET status = 'registered' WHERE id = ?").run(nextWaitlisted.id);
      createNotification(
        nextWaitlisted.student_id,
        `Seat Available: ${ws.title}`,
        `تمت ترقيتك من قائمة الانتظار: ${ws.title_ar}`,
        'A seat opened up and you have been automatically promoted from the waitlist to Registered.',
        'توفر مقعد شاغر وتم تأكيد تسجيلك تلقائياً بدلاً من قائمة الانتظار.',
        'success'
      );
    }
  }

  res.json({ ok: true });
});

app.post('/api/registrations/verify-qr', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const { payload } = req.body || {};
  if (!payload || typeof payload !== 'string') {
    res.status(400).json({ error: 'QR payload is required.' });
    return;
  }

  const trimmed = payload.trim();
  let workshopId = '';
  let secret = '';

  if (trimmed.startsWith('WORKSHOP_HUB_ATTEND:')) {
    const parts = trimmed.split(':');
    workshopId = parts[1] || '';
    secret = parts[2] || '';
  } else {
    // Also support direct qr_secret code entry
    const bySecret = db.prepare('SELECT id, qr_secret FROM workshops WHERE qr_secret = ?').get(trimmed) as
      | { id: string; qr_secret: string }
      | undefined;
    if (bySecret) {
      workshopId = bySecret.id;
      secret = bySecret.qr_secret;
    }
  }

  if (!workshopId || !secret) {
    res.status(400).json({ error: 'Unrecognized Workshop Hub attendance QR code.' });
    return;
  }

  const ws = db
    .prepare('SELECT id, title, title_ar, qr_secret FROM workshops WHERE id = ?')
    .get(workshopId) as { id: string; title: string; title_ar: string; qr_secret: string } | undefined;

  if (!ws || ws.qr_secret !== secret) {
    res.status(400).json({ error: 'Invalid or expired attendance QR code.' });
    return;
  }

  const reg = db
    .prepare('SELECT id, status, attended FROM registrations WHERE workshop_id = ? AND student_id = ?')
    .get(ws.id, user.id) as { id: string; status: string; attended: number } | undefined;

  if (!reg || reg.status !== 'registered') {
    res.status(403).json({ error: 'You must have a confirmed registration for this workshop to check in.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE registrations SET attended = 1, attended_at = ? WHERE id = ?').run(now, reg.id);

  createNotification(
    user.id,
    `Attendance Confirmed: ${ws.title}`,
    `تم تسجيل حضورك: ${ws.title_ar}`,
    'Your attendance is verified. Remember to submit the practical workshop deliverable so your skills can be evaluated.',
    'تم تسجيل حضورك بنجاح. تذكر تسليم المشروع العملي لتقييم وتوثيق مهاراتك.',
    'success'
  );

  res.json({ ok: true, workshop_id: ws.id, workshop_title: ws.title, attended_at: now });
});

app.post(
  '/api/organizer/registrations/:id/attendance',
  requireAuth,
  requireRole('organizer', 'admin'),
  (req: AuthedRequest, res) => {
    const reg = db
      .prepare(
        `SELECT r.*, w.organizer_id, w.title, w.title_ar
         FROM registrations r JOIN workshops w ON w.id = r.workshop_id
         WHERE r.id = ?`
      )
      .get(req.params.id) as
      | { id: string; student_id: string; organizer_id: string; title: string; title_ar: string }
      | undefined;

    if (!reg) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }
    if (req.user!.role !== 'admin' && reg.organizer_id !== req.user!.id) {
      res.status(403).json({ error: 'Permission denied.' });
      return;
    }

    const { attended, status } = req.body || {};
    if (attended !== undefined) {
      db.prepare('UPDATE registrations SET attended = ?, attended_at = ? WHERE id = ?').run(
        attended ? 1 : 0,
        attended ? new Date().toISOString() : null,
        reg.id
      );
    }
    if (status && ['registered', 'waitlisted', 'cancelled'].includes(String(status))) {
      db.prepare('UPDATE registrations SET status = ? WHERE id = ?').run(String(status), reg.id);
      if (status === 'registered') {
        createNotification(
          reg.student_id,
          `Seat Confirmed: ${reg.title}`,
          `تم تأكيد مقعدك: ${reg.title_ar}`,
          'The workshop organizer confirmed your seat from the waitlist.',
          'قام منظم الورشة بتأكيد مقعدك من قائمة الانتظار.',
          'success'
        );
      }
    }
    res.json({ ok: true });
  }
);

// ---------------- MATERIALS UPLOAD & DOWNLOAD ----------------

app.post(
  '/api/workshops/:id/materials',
  requireAuth,
  requireRole('organizer', 'admin'),
  uploadMaterial.single('file'),
  (req: AuthedRequest, res) => {
    const ws = db.prepare('SELECT id, organizer_id FROM workshops WHERE id = ?').get(req.params.id) as
      | { id: string; organizer_id: string }
      | undefined;
    if (!ws) {
      res.status(404).json({ error: 'Workshop not found.' });
      return;
    }
    if (req.user!.role !== 'admin' && ws.organizer_id !== req.user!.id) {
      res.status(403).json({ error: 'Permission denied.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'A valid file is required.' });
      return;
    }
    const title = String(req.body?.title || req.file.originalname).trim();
    const matId = `mat-${crypto.randomUUID()}`;
    const relPath = `materials/${req.file.filename}`;

    db.prepare(
      `INSERT INTO materials (id, workshop_id, title, file_name, file_path, file_size, mime_type, uploaded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      matId,
      ws.id,
      title,
      req.file.originalname,
      relPath,
      req.file.size,
      req.file.mimetype,
      req.user!.id,
      new Date().toISOString()
    );

    res.status(201).json({ id: matId, title, file_name: req.file.originalname });
  }
);

app.get('/api/materials/:id/download', (req, res) => {
  const mat = db.prepare('SELECT file_name, file_path FROM materials WHERE id = ?').get(req.params.id) as
    | { file_name: string; file_path: string }
    | undefined;
  if (!mat) {
    res.status(404).json({ error: 'Material not found.' });
    return;
  }
  sendSafeFile(res, mat.file_path, mat.file_name);
});

// ---------------- PRACTICAL SUBMISSIONS, EVALUATION & CERTIFICATES ----------------

app.post(
  '/api/workshops/:id/submissions',
  requireAuth,
  uploadSubmission.single('attachment'),
  (req: AuthedRequest, res) => {
    const user = req.user!;
    const ws = db.prepare('SELECT id, title, organizer_id FROM workshops WHERE id = ?').get(req.params.id) as
      | { id: string; title: string; organizer_id: string }
      | undefined;
    if (!ws) {
      res.status(404).json({ error: 'Workshop not found.' });
      return;
    }

    const reg = db
      .prepare('SELECT id, attended FROM registrations WHERE workshop_id = ? AND student_id = ?')
      .get(ws.id, user.id) as { id: string; attended: number } | undefined;
    if (!reg || !reg.attended) {
      res.status(403).json({ error: 'Confirm attendance via QR before submitting your practical project.' });
      return;
    }

    const { title, summary, repo_or_demo_url } = req.body || {};
    if (!title || !summary) {
      res.status(400).json({ error: 'Project title and technical summary are required.' });
      return;
    }
    if (repo_or_demo_url && !isSafeHttpUrl(String(repo_or_demo_url))) {
      res.status(400).json({ error: 'Repository or demo URL must start with http:// or https://.' });
      return;
    }

    const subId = `sub-${crypto.randomUUID()}`;
    const relPath = req.file ? `submissions/${req.file.filename}` : '';
    const attachName = req.file ? req.file.originalname : '';

    db.prepare(
      `INSERT INTO submissions (id, workshop_id, student_id, title, summary, repo_or_demo_url, attachment_name, attachment_path, status, score, evaluator_feedback, verified_skills_json, evaluated_by, evaluated_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'submitted', NULL, '', '[]', NULL, NULL, ?)`
    ).run(
      subId,
      ws.id,
      user.id,
      String(title).trim(),
      String(summary).trim(),
      String(repo_or_demo_url || '').trim(),
      attachName,
      relPath,
      new Date().toISOString()
    );

    createNotification(
      ws.organizer_id,
      `New Practical Submission: ${ws.title}`,
      `تسليم مشروع عملي جديد: ${ws.title}`,
      `${user.name} submitted "${String(title).trim()}" for skill verification.`,
      `قام ${user.name_ar} بتسليم مشروع "${String(title).trim()}" للتقييم وتوثيق المهارات.`,
      'action'
    );

    res.status(201).json({ id: subId });
  }
);

app.get('/api/submissions/:id/attachment', requireAuth, (req: AuthedRequest, res) => {
  const sub = db
    .prepare(
      `SELECT s.student_id, s.attachment_name, s.attachment_path, w.organizer_id
       FROM submissions s JOIN workshops w ON w.id = s.workshop_id
       WHERE s.id = ?`
    )
    .get(req.params.id) as
    | { student_id: string; attachment_name: string; attachment_path: string; organizer_id: string }
    | undefined;
  if (!sub || !sub.attachment_path) {
    res.status(404).json({ error: 'Attachment not found.' });
    return;
  }
  if (
    req.user!.role !== 'admin' &&
    req.user!.id !== sub.student_id &&
    req.user!.id !== sub.organizer_id
  ) {
    res.status(403).json({ error: 'Permission denied.' });
    return;
  }
  sendSafeFile(res, sub.attachment_path, sub.attachment_name || 'project-artifact');
});

app.post(
  '/api/submissions/:id/evaluate',
  requireAuth,
  requireRole('organizer', 'admin'),
  (req: AuthedRequest, res) => {
    const sub = db
      .prepare(
        `SELECT s.*, w.organizer_id, w.title, w.title_ar
         FROM submissions s JOIN workshops w ON w.id = s.workshop_id
         WHERE s.id = ?`
      )
      .get(req.params.id) as
      | {
          id: string;
          workshop_id: string;
          student_id: string;
          organizer_id: string;
          title: string;
          title_ar: string;
        }
      | undefined;

    if (!sub) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    if (req.user!.role !== 'admin' && sub.organizer_id !== req.user!.id) {
      res.status(403).json({ error: 'Permission denied.' });
      return;
    }

    const { status, score, evaluator_feedback, verified_skills } = req.body || {};
    if (!['verified', 'revision_requested'].includes(String(status))) {
      res.status(400).json({ error: 'Status must be verified or revision_requested.' });
      return;
    }
    const cleanScore = Math.max(0, Math.min(100, Number(score) || 0));
    const skillsArr = Array.isArray(verified_skills) ? verified_skills.map(String).filter(Boolean) : [];
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE submissions SET
        status = ?, score = ?, evaluator_feedback = ?, verified_skills_json = ?, evaluated_by = ?, evaluated_at = ?
       WHERE id = ?`
    ).run(
      String(status),
      cleanScore,
      String(evaluator_feedback || '').trim(),
      JSON.stringify(status === 'verified' ? skillsArr : []),
      req.user!.id,
      now,
      sub.id
    );

    createNotification(
      sub.student_id,
      status === 'verified' ? `Skills Verified: ${sub.title}` : `Revision Requested: ${sub.title}`,
      status === 'verified' ? `تم توثيق مهاراتك: ${sub.title_ar}` : `مطلوب تعديل المشروع: ${sub.title_ar}`,
      status === 'verified'
        ? `Scored ${cleanScore}/100. Verified skills added to your Skill Passport: ${skillsArr.join(', ')}.`
        : `Organizer requested revisions (${cleanScore}/100): ${String(evaluator_feedback || '')}`,
      status === 'verified'
        ? `الدرجة ${cleanScore}/100. تم توثيق المهارات في جواز مهاراتك: ${skillsArr.join('، ')}.`
        : `طلب المنظم تعديلات على المشروع (${cleanScore}/100).`,
      status === 'verified' ? 'success' : 'action'
    );

    res.json({ ok: true });
  }
);

app.post(
  '/api/workshops/:id/certificates',
  requireAuth,
  requireRole('organizer', 'admin'),
  (req: AuthedRequest, res) => {
    const { student_id } = req.body || {};
    const ws = db
      .prepare('SELECT id, title, title_ar, organizer_id FROM workshops WHERE id = ?')
      .get(req.params.id) as { id: string; title: string; title_ar: string; organizer_id: string } | undefined;
    if (!ws) {
      res.status(404).json({ error: 'Workshop not found.' });
      return;
    }
    if (req.user!.role !== 'admin' && ws.organizer_id !== req.user!.id) {
      res.status(403).json({ error: 'Permission denied.' });
      return;
    }

    const verifiedSub = db
      .prepare(
        "SELECT verified_skills_json FROM submissions WHERE workshop_id = ? AND student_id = ? AND status = 'verified' ORDER BY evaluated_at DESC LIMIT 1"
      )
      .get(ws.id, String(student_id)) as { verified_skills_json: string } | undefined;

    if (!verifiedSub) {
      res.status(400).json({
        error: 'Certificates require a verified practical project evaluation—attendance alone is not sufficient.',
      });
      return;
    }

    const existing = db
      .prepare('SELECT id, certificate_code FROM certificates WHERE workshop_id = ? AND student_id = ?')
      .get(ws.id, String(student_id)) as { id: string; certificate_code: string } | undefined;

    if (existing) {
      res.json(existing);
      return;
    }

    const code = `WH-EG-2026-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const certId = `cert-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO certificates (id, certificate_code, workshop_id, student_id, issued_by, verified_skills_json, issued_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(certId, code, ws.id, String(student_id), req.user!.id, verifiedSub.verified_skills_json, now);

    createNotification(
      String(student_id),
      `Certificate Issued: ${ws.title}`,
      `صدرت شهادتك الموثقة: ${ws.title_ar}`,
      `Official verified certificate ${code} is now available in your Skill Passport.`,
      `أصبحت شهادتك الموثقة برمز ${code} متاحة الآن في جواز المهارات.`,
      'success'
    );

    res.status(201).json({ id: certId, certificate_code: code });
  }
);

// ---------------- REVIEWS ----------------

app.post('/api/workshops/:id/reviews', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const { rating, comment } = req.body || {};
  const ratingNum = Number(rating);
  if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5 || !comment) {
    res.status(400).json({ error: 'Rating (1-5) and feedback comment are required.' });
    return;
  }

  const reg = db
    .prepare('SELECT attended FROM registrations WHERE workshop_id = ? AND student_id = ?')
    .get(req.params.id, user.id) as { attended: number } | undefined;
  if (!reg || !reg.attended) {
    res.status(403).json({ error: 'Only attendees who checked in can rate this workshop.' });
    return;
  }

  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT id FROM reviews WHERE workshop_id = ? AND student_id = ?')
    .get(req.params.id, user.id) as { id: string } | undefined;

  if (existing) {
    db.prepare('UPDATE reviews SET rating = ?, comment = ?, created_at = ? WHERE id = ?').run(
      ratingNum,
      String(comment).trim(),
      now,
      existing.id
    );
  } else {
    db.prepare(
      'INSERT INTO reviews (id, workshop_id, student_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(`rev-${crypto.randomUUID()}`, req.params.id, user.id, ratingNum, String(comment).trim(), now);
  }

  res.status(201).json({ ok: true });
});

// ---------------- SKILL PASSPORT & PORTFOLIO ----------------

function buildStudentPassport(studentId: string) {
  const student = loadUserById(studentId);
  if (!student) return null;

  const verifiedSubs = db
    .prepare(
      `SELECT s.*, w.title as workshop_title, w.title_ar as workshop_title_ar, w.category, w.date_iso
       FROM submissions s
       JOIN workshops w ON w.id = s.workshop_id
       WHERE s.student_id = ? AND s.status = 'verified'
       ORDER BY s.evaluated_at DESC`
    )
    .all(studentId) as Array<Record<string, unknown>>;

  const skillMap = new Map<string, { skill: string; count: number; maxScore: number; totalScore: number }>();
  for (const sub of verifiedSubs) {
    const score = Number(sub.score || 80);
    const skills = parseJsonArray(String(sub.verified_skills_json || '[]'));
    for (const sk of skills) {
      const prev = skillMap.get(sk);
      if (prev) {
        prev.count += 1;
        prev.totalScore += score;
        prev.maxScore = Math.max(prev.maxScore, score);
      } else {
        skillMap.set(sk, { skill: sk, count: 1, maxScore: score, totalScore: score });
      }
    }
  }

  const verifiedSkills = Array.from(skillMap.values()).map((entry) => {
    const avg = Math.round(entry.totalScore / entry.count);
    const level = avg >= 90 && entry.count >= 1 ? 'Proficient' : avg >= 80 ? 'Applied' : 'Foundational';
    const progress = Math.min(100, Math.round(avg * 0.85 + entry.count * 10));
    return {
      skill: entry.skill,
      level,
      score: avg,
      progress,
      evidenceCount: entry.count,
    };
  });

  const certificates = db
    .prepare(
      `SELECT c.*, w.title as workshop_title, w.title_ar as workshop_title_ar, w.college, w.university, u.name as issuer_name
       FROM certificates c
       JOIN workshops w ON w.id = c.workshop_id
       JOIN users u ON u.id = c.issued_by
       WHERE c.student_id = ?
       ORDER BY c.issued_at DESC`
    )
    .all(studentId) as Array<Record<string, unknown>>;

  const attendedCount = (
    db
      .prepare('SELECT COUNT(*) as cnt FROM registrations WHERE student_id = ? AND attended = 1')
      .get(studentId) as { cnt: number }
  ).cnt;

  return {
    student,
    attendedCount,
    verifiedSkills,
    projects: verifiedSubs.map((s) => ({
      id: s.id,
      workshop_id: s.workshop_id,
      workshop_title: s.workshop_title,
      workshop_title_ar: s.workshop_title_ar,
      category: s.category,
      title: s.title,
      summary: s.summary,
      repo_or_demo_url: s.repo_or_demo_url,
      score: s.score,
      evaluator_feedback: s.evaluator_feedback,
      verified_skills: parseJsonArray(String(s.verified_skills_json || '[]')),
      evaluated_at: s.evaluated_at,
    })),
    certificates: certificates.map((c) => ({
      id: c.id,
      certificate_code: c.certificate_code,
      workshop_title: c.workshop_title,
      workshop_title_ar: c.workshop_title_ar,
      college: c.college,
      university: c.university,
      issuer_name: c.issuer_name,
      verified_skills: parseJsonArray(String(c.verified_skills_json || '[]')),
      issued_at: c.issued_at,
    })),
  };
}

app.get('/api/passport/:studentId', attachOptionalUser, async (req: AuthedRequest, res) => {
  const passport = buildStudentPassport(req.params.studentId);
  if (!passport) {
    res.status(404).json({ error: 'Student passport not found.' });
    return;
  }

  const isOwner = req.user?.id === passport.student.id;
  const isStaff = req.user?.role === 'admin' || req.user?.role === 'organizer';
  if (!passport.student.passport_public && !isOwner && !isStaff) {
    res.status(403).json({ error: 'This student has set their Skill Passport to private.' });
    return;
  }

  const certsWithQr = await Promise.all(
    passport.certificates.map(async (c) => ({
      ...c,
      qrDataUrl: await QRCode.toDataURL(`WORKSHOP_HUB_CERT:${c.certificate_code}`, { width: 160, margin: 1 }),
    }))
  );

  res.json({ ...passport, certificates: certsWithQr });
});

// ---------------- NOTIFICATIONS ----------------

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const items = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(req.user!.id);
  res.json({ notifications: items });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
    req.params.id,
    req.user!.id
  );
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

// ---------------- AI RECOMMENDATION ENGINE ----------------

app.post('/api/ai/recommendations', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const language = req.body?.language === 'ar' ? 'ar' : 'en';

  const passport = buildStudentPassport(user.id);
  const workshops = db
    .prepare("SELECT id, title, category, level, college, skills_json, date_iso FROM workshops WHERE status = 'published'")
    .all() as Array<Record<string, unknown>>;
  const opportunities = db
    .prepare("SELECT id, company_name, type, title, required_skills_json FROM industry_opportunities WHERE status = 'open'")
    .all() as Array<Record<string, unknown>>;

  const completedRows = db
    .prepare("SELECT workshop_id FROM submissions WHERE student_id = ? AND status = 'verified'")
    .all(user.id) as Array<{ workshop_id: string }>;

  try {
    const result = await generateStudentRecommendations({
      language,
      student: {
        name: user.name,
        university: user.university,
        college: user.college,
        major: user.major,
        careerGoal: user.career_goal || `${user.major} Specialist`,
        interests: user.interests,
        verifiedSkills: (passport?.verifiedSkills || []).map((s) => ({
          skill: s.skill,
          level: s.level,
          score: s.score,
        })),
        completedWorkshopIds: completedRows.map((r) => r.workshop_id),
      },
      workshops: workshops.map((w) => ({
        id: String(w.id),
        title: String(w.title),
        category: String(w.category),
        level: String(w.level),
        college: String(w.college),
        skills: parseJsonArray(String(w.skills_json)),
        date_iso: String(w.date_iso),
      })),
      opportunities: opportunities.map((o) => ({
        id: String(o.id),
        company_name: String(o.company_name),
        type: String(o.type),
        title: String(o.title),
        required_skills: parseJsonArray(String(o.required_skills_json)),
      })),
    });

    res.json({ recommendations: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI recommendations.';
    res.status(502).json({ error: message });
  }
});

// ---------------- ADMIN ANALYTICS & GOVERNANCE ----------------

function computeAdminAnalytics() {
  const totalStudents = (
    db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'student'").get() as { cnt: number }
  ).cnt;
  const totalUsers = (db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number }).cnt;
  const totalWorkshops = (db.prepare('SELECT COUNT(*) as cnt FROM workshops').get() as { cnt: number }).cnt;
  const totalCerts = (db.prepare('SELECT COUNT(*) as cnt FROM certificates').get() as { cnt: number }).cnt;

  const regStats = db
    .prepare(
      `SELECT
        COUNT(*) as total_regs,
        SUM(CASE WHEN status = 'registered' THEN 1 ELSE 0 END) as confirmed_regs,
        SUM(CASE WHEN attended = 1 THEN 1 ELSE 0 END) as attended_regs
       FROM registrations WHERE status != 'cancelled'`
    )
    .get() as { total_regs: number; confirmed_regs: number | null; attended_regs: number | null };

  const subStats = db
    .prepare(
      `SELECT
        COUNT(*) as total_subs,
        SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) as verified_subs,
        AVG(CASE WHEN score IS NOT NULL THEN score ELSE NULL END) as avg_score
       FROM submissions`
    )
    .get() as { total_subs: number; verified_subs: number | null; avg_score: number | null };

  const ratingStats = db
    .prepare('SELECT AVG(rating) as avg_rating, COUNT(*) as total_reviews FROM reviews')
    .get() as { avg_rating: number | null; total_reviews: number };

  const categoryRows = db
    .prepare(
      `SELECT w.category, COUNT(DISTINCT w.id) as workshop_count, COUNT(r.id) as enrollment_count
       FROM workshops w
       LEFT JOIN registrations r ON r.workshop_id = w.id AND r.status != 'cancelled'
       GROUP BY w.category
       ORDER BY enrollment_count DESC`
    )
    .all() as Array<{ category: string; workshop_count: number; enrollment_count: number }>;

  // Popular verified skills
  const verifiedSubSkills = db
    .prepare("SELECT verified_skills_json FROM submissions WHERE status = 'verified'")
    .all() as Array<{ verified_skills_json: string }>;
  const skillFreq = new Map<string, number>();
  for (const row of verifiedSubSkills) {
    for (const sk of parseJsonArray(row.verified_skills_json)) {
      skillFreq.set(sk, (skillFreq.get(sk) || 0) + 1);
    }
  }
  const popularSkills = Array.from(skillFreq.entries())
    .map(([skill, count]) => ({ skill, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // Industry demanded skills
  const oppRows = db
    .prepare("SELECT required_skills_json FROM industry_opportunities WHERE status = 'open'")
    .all() as Array<{ required_skills_json: string }>;
  const industryDemandSet = new Set<string>();
  for (const o of oppRows) {
    for (const sk of parseJsonArray(o.required_skills_json)) {
      industryDemandSet.add(sk);
    }
  }
  const industryDemands = Array.from(industryDemandSet);

  // Missing skills across colleges
  const colleges = db
    .prepare("SELECT DISTINCT college FROM users WHERE role = 'student'")
    .all() as Array<{ college: string }>;

  const collegeSkillSummary = colleges.map(({ college }) => {
    const studentsInCollege = (
      db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'student' AND college = ?").get(college) as {
        cnt: number;
      }
    ).cnt;

    const collegeVerifiedRows = db
      .prepare(
        `SELECT s.verified_skills_json
         FROM submissions s
         JOIN users u ON u.id = s.student_id
         WHERE u.college = ? AND s.status = 'verified'`
      )
      .all(college) as Array<{ verified_skills_json: string }>;

    const verifiedSet = new Set<string>();
    for (const row of collegeVerifiedRows) {
      for (const sk of parseJsonArray(row.verified_skills_json)) verifiedSet.add(sk);
    }

    const missingHighDemandSkills = industryDemands.filter((sk) => !verifiedSet.has(sk));

    return {
      college,
      studentCount: studentsInCollege,
      verifiedSkills: Array.from(verifiedSet),
      missingHighDemandSkills,
    };
  });

  const confirmed = Number(regStats.confirmed_regs || 0);
  const attended = Number(regStats.attended_regs || 0);
  const attendanceRate = confirmed > 0 ? Math.round((attended / confirmed) * 100) : 0;
  const completionRate =
    attended > 0 ? Math.round((Number(subStats.verified_subs || 0) / attended) * 100) : 0;

  return {
    summary: {
      totalUsers,
      totalStudents,
      totalWorkshops,
      totalCertificates: totalCerts,
      attendanceRate,
      completionRate,
      avgEvaluationScore: subStats.avg_score ? Math.round(subStats.avg_score) : 0,
      avgRating: ratingStats.avg_rating ? Number(ratingStats.avg_rating.toFixed(1)) : 0,
      totalReviews: ratingStats.total_reviews,
    },
    categories: categoryRows,
    popularSkills,
    industryDemands,
    collegeSkillSummary,
  };
}

app.get('/api/admin/analytics', requireAuth, requireRole('admin'), (_req, res) => {
  const analytics = computeAdminAnalytics();
  const users = db
    .prepare(
      'SELECT id, name, name_ar, email, role, university, college, major, created_at FROM users ORDER BY created_at DESC'
    )
    .all();
  const recentFeedback = db
    .prepare(
      `SELECT r.id, r.rating, r.comment, r.created_at, w.title as workshop_title, u.name as student_name
       FROM reviews r
       JOIN workshops w ON w.id = r.workshop_id
       JOIN users u ON u.id = r.student_id
       ORDER BY r.created_at DESC LIMIT 8`
    )
    .all();

  res.json({ ...analytics, users, recentFeedback });
});

app.patch('/api/admin/users/:id/role', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
  const { role } = req.body || {};
  if (!['student', 'organizer', 'admin'].includes(String(role))) {
    res.status(400).json({ error: 'Invalid role.' });
    return;
  }
  if (req.params.id === req.user!.id) {
    res.status(400).json({ error: 'Cannot change your own active admin role.' });
    return;
  }
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(String(role), req.params.id);
  res.json({ ok: true });
});

app.post('/api/admin/ai-curriculum', requireAuth, requireRole('admin'), async (req, res) => {
  const language = req.body?.language === 'ar' ? 'ar' : 'en';
  const analytics = computeAdminAnalytics();
  const wsTitles = (db.prepare('SELECT title FROM workshops').all() as Array<{ title: string }>).map(
    (w) => w.title
  );

  try {
    const result = await generateAdminCurriculumRecommendations({
      language,
      collegeSkillSummary: analytics.collegeSkillSummary,
      industryDemands: analytics.industryDemands,
      existingWorkshopTitles: wsTitles,
    });
    res.json({ curriculum: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate curriculum forecast.';
    res.status(502).json({ error: message });
  }
});

// ---------------- INDUSTRY CONNECTION ----------------

app.get('/api/industry/opportunities', attachOptionalUser, (req: AuthedRequest, res) => {
  const rows = db
    .prepare("SELECT * FROM industry_opportunities ORDER BY status ASC, created_at DESC")
    .all() as Array<Record<string, unknown>>;

  let mySkills = new Set<string>();
  if (req.user) {
    const passport = buildStudentPassport(req.user.id);
    if (passport) {
      mySkills = new Set(passport.verifiedSkills.map((s) => s.skill.toLowerCase()));
    }
  }

  const opportunities = rows.map((o) => {
    const reqSkills = parseJsonArray(String(o.required_skills_json));
    const matchedCount = reqSkills.filter((sk) => mySkills.has(sk.toLowerCase())).length;
    const matchPercent = reqSkills.length > 0 ? Math.round((matchedCount / reqSkills.length) * 100) : 0;

    let myApplication = null;
    if (req.user) {
      myApplication =
        db
          .prepare('SELECT id, status, created_at FROM industry_applications WHERE opportunity_id = ? AND student_id = ?')
          .get(String(o.id), req.user.id) || null;
    }

    const applicantCount = (
      db
        .prepare('SELECT COUNT(*) as cnt FROM industry_applications WHERE opportunity_id = ?')
        .get(String(o.id)) as { cnt: number }
    ).cnt;

    return {
      id: o.id,
      company_name: o.company_name,
      type: o.type,
      title: o.title,
      title_ar: o.title_ar,
      description: o.description,
      required_skills: reqSkills,
      location: o.location,
      deadline_iso: o.deadline_iso,
      status: o.status,
      applicant_count: applicantCount,
      match_percent: req.user ? matchPercent : null,
      my_application: myApplication,
    };
  });

  res.json({ opportunities });
});

app.post('/api/industry/opportunities', requireAuth, (req: AuthedRequest, res) => {
  const { company_name, type, title, title_ar, description, required_skills, location, deadline_iso } =
    req.body || {};

  if (!company_name || !title || !description) {
    res.status(400).json({ error: 'Company name, title, and description are required.' });
    return;
  }
  const cleanType = ['internship', 'challenge', 'workshop_request'].includes(String(type))
    ? String(type)
    : 'challenge';

  const skillsList = Array.isArray(required_skills)
    ? required_skills.map(String).filter(Boolean)
    : String(required_skills || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  const id = `opp-${crypto.randomBytes(4).toString('hex')}`;
  db.prepare(
    `INSERT INTO industry_opportunities (id, company_name, type, title, title_ar, description, required_skills_json, location, deadline_iso, status, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`
  ).run(
    id,
    String(company_name).trim(),
    cleanType,
    String(title).trim(),
    String(title_ar || title).trim(),
    String(description).trim(),
    JSON.stringify(skillsList),
    String(location || 'Cairo / Hybrid').trim(),
    String(deadline_iso || '2027-02-28').trim(),
    req.user!.id,
    new Date().toISOString()
  );

  res.status(201).json({ id });
});

app.post('/api/industry/opportunities/:id/apply', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const opp = db
    .prepare('SELECT id, title, company_name FROM industry_opportunities WHERE id = ?')
    .get(req.params.id) as { id: string; title: string; company_name: string } | undefined;
  if (!opp) {
    res.status(404).json({ error: 'Opportunity not found.' });
    return;
  }
  const existing = db
    .prepare('SELECT id FROM industry_applications WHERE opportunity_id = ? AND student_id = ?')
    .get(opp.id, user.id);
  if (existing) {
    res.status(409).json({ error: 'You have already applied to this opportunity.' });
    return;
  }

  const note = String(req.body?.note || '').trim();
  db.prepare(
    `INSERT INTO industry_applications (id, opportunity_id, student_id, note, status, created_at)
     VALUES (?, ?, ?, ?, 'applied', ?)`
  ).run(`app-${crypto.randomUUID()}`, opp.id, user.id, note, new Date().toISOString());

  createNotification(
    user.id,
    `Application Sent: ${opp.company_name}`,
    `تم إرسال طلبك: ${opp.company_name}`,
    `Your Skill Passport has been shared with ${opp.company_name} for "${opp.title}".`,
    `تمت مشاركة جواز مهاراتك الموثق مع ${opp.company_name} للتقديم على "${opp.title}".`,
    'success'
  );

  res.status(201).json({ ok: true });
});

app.get('/api/industry/talent', (_req, res) => {
  const publicStudents = db
    .prepare("SELECT id FROM users WHERE role = 'student' AND passport_public = 1")
    .all() as Array<{ id: string }>;

  const talent = publicStudents
    .map(({ id }) => buildStudentPassport(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .map((p) => ({
      id: p.student.id,
      name: p.student.name,
      name_ar: p.student.name_ar,
      university: p.student.university,
      college: p.student.college,
      major: p.student.major,
      career_goal: p.student.career_goal,
      avatar_url: p.student.avatar_url,
      verifiedSkills: p.verifiedSkills,
      projectCount: p.projects.length,
      certificateCount: p.certificates.length,
    }));

  res.json({ talent });
});

// Error handler for multer & unexpected issues
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const msg = err instanceof Error ? err.message : 'Unexpected server error.';
  res.status(400).json({ error: msg });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Workshop Hub server listening on http://localhost:${PORT}`);
  });
}

startServer();
