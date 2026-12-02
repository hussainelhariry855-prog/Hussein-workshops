import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
export const MATERIALS_DIR = path.resolve(UPLOAD_DIR, 'materials');
export const SUBMISSIONS_DIR = path.resolve(UPLOAD_DIR, 'submissions');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(MATERIALS_DIR, { recursive: true });
fs.mkdirSync(SUBMISSIONS_DIR, { recursive: true });

export const db = new Database(path.join(DATA_DIR, 'workshop_hub.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('student', 'organizer', 'admin')),
      university TEXT NOT NULL,
      college TEXT NOT NULL,
      major TEXT NOT NULL,
      career_goal TEXT DEFAULT '',
      interests_json TEXT DEFAULT '[]',
      avatar_url TEXT DEFAULT '',
      passport_public INTEGER NOT NULL DEFAULT 1,
      bio TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS workshops (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      description TEXT NOT NULL,
      description_ar TEXT NOT NULL,
      category TEXT NOT NULL,
      level TEXT NOT NULL CHECK(level IN ('Beginner', 'Intermediate', 'Advanced')),
      college TEXT NOT NULL,
      university TEXT NOT NULL,
      instructor_name TEXT NOT NULL,
      instructor_title TEXT NOT NULL,
      organizer_id TEXT NOT NULL REFERENCES users(id),
      date_iso TEXT NOT NULL,
      time_range TEXT NOT NULL,
      location TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      requirements TEXT DEFAULT '',
      skills_json TEXT NOT NULL DEFAULT '[]',
      practical_task_brief TEXT NOT NULL DEFAULT '',
      image_url TEXT DEFAULT '',
      qr_secret TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published', 'completed', 'draft')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS registrations (
      id TEXT PRIMARY KEY,
      workshop_id TEXT NOT NULL REFERENCES workshops(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('registered', 'waitlisted', 'cancelled')),
      attended INTEGER NOT NULL DEFAULT 0,
      attended_at TEXT,
      qr_token TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(workshop_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS materials (
      id TEXT PRIMARY KEY,
      workshop_id TEXT NOT NULL REFERENCES workshops(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      uploaded_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY,
      workshop_id TEXT NOT NULL REFERENCES workshops(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      repo_or_demo_url TEXT DEFAULT '',
      attachment_name TEXT DEFAULT '',
      attachment_path TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted', 'verified', 'revision_requested')),
      score INTEGER,
      evaluator_feedback TEXT DEFAULT '',
      verified_skills_json TEXT DEFAULT '[]',
      evaluated_by TEXT REFERENCES users(id),
      evaluated_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS certificates (
      id TEXT PRIMARY KEY,
      certificate_code TEXT UNIQUE NOT NULL,
      workshop_id TEXT NOT NULL REFERENCES workshops(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      issued_by TEXT NOT NULL REFERENCES users(id),
      verified_skills_json TEXT NOT NULL DEFAULT '[]',
      issued_at TEXT NOT NULL,
      UNIQUE(workshop_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      workshop_id TEXT NOT NULL REFERENCES workshops(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(workshop_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      message TEXT NOT NULL,
      message_ar TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS industry_opportunities (
      id TEXT PRIMARY KEY,
      company_name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('internship', 'challenge', 'workshop_request')),
      title TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      description TEXT NOT NULL,
      required_skills_json TEXT NOT NULL DEFAULT '[]',
      location TEXT NOT NULL,
      deadline_iso TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'closed')),
      created_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS industry_applications (
      id TEXT PRIMARY KEY,
      opportunity_id TEXT NOT NULL REFERENCES industry_opportunities(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      note TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'applied' CHECK(status IN ('applied', 'shortlisted', 'accepted')),
      created_at TEXT NOT NULL,
      UNIQUE(opportunity_id, student_id)
    );
  `);

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (countRow.cnt === 0) {
    seedInitialData();
  }
}

function seedInitialData(): void {
  const now = new Date().toISOString();
  const samplePass = process.env.DEMO_USER_PASSWORD || 'Workshop2026!';
  const passHash = hashPassword(samplePass);

  // Create real downloadable starter syllabus files
  const filesToSeed = [
    {
      rel: 'materials/edge-ai-lab-guide.md',
      content: `# Edge AI & TensorRT Lab Guide\n\n## Practical Task\nQuantize a MobileNetV3 model to INT8 and benchmark inference latency on Jetson Nano.\n\n## Evaluation Rubric\n- Latency under 18ms per frame\n- Top-1 accuracy drop under 1.5%\n- Clean reproducible repository\n`,
    },
    {
      rel: 'materials/stm32-rtos-workbook.md',
      content: `# STM32 FreeRTOS & CAN Bus Telemetry Workbook\n\n## Practical Task\nImplement two deterministic FreeRTOS tasks reading IMU telemetry over SPI and publishing CAN frames.\n`,
    },
    {
      rel: 'materials/kubernetes-cicd-checklist.md',
      content: `# Cloud Native Microservices & GitHub Actions Checklist\n\n## Practical Task\nContainerize a Node.js + PostgreSQL service with multi-stage Docker builds and automated health probes.\n`,
    },
  ];
  for (const f of filesToSeed) {
    const abs = path.join(UPLOAD_DIR, f.rel);
    if (!fs.existsSync(abs)) {
      fs.writeFileSync(abs, f.content, 'utf8');
    }
  }

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, name_ar, email, password_hash, role, university, college, major, career_goal, interests_json, avatar_url, passport_public, bio, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const users = [
    [
      'usr-student-1',
      'Salma Mansour',
      'سلمى منصور',
      'salma.mansour@cu.edu.eg',
      passHash,
      'student',
      'Cairo University',
      'Faculty of Engineering',
      'Computer Engineering',
      'Embedded AI & Edge Systems Engineer',
      JSON.stringify(['Edge AI', 'Embedded Systems', 'Cloud DevOps', 'Computer Vision']),
      '/src/assets/images/avatar_student_lead_1796241549873.jpg',
      1,
      'Senior Computer Engineering undergraduate building real-time computer vision and microcontroller telemetry systems.',
      now,
    ],
    [
      'usr-organizer-1',
      'Dr. Karim Haddad',
      'د. كريم حداد',
      'karim.haddad@cu.edu.eg',
      passHash,
      'organizer',
      'Cairo University',
      'Faculty of Engineering',
      'Systems & Embedded Computing',
      'Industry-Academic Curriculum Lead',
      JSON.stringify(['Embedded Systems', 'Edge AI', 'Robotics']),
      '',
      0,
      'Associate Professor & Innovation Lab Director supervising practical industry-backed technical workshops.',
      now,
    ],
    [
      'usr-admin-1',
      'Eng. Nadia El-Masry',
      'م. نادية المصري',
      'admin@workshophub.eg',
      passHash,
      'admin',
      'Egyptian Universities Network',
      'Digital Transformation Office',
      'Higher Education Analytics',
      'Egypt Vision 2030 Skills Alignment',
      JSON.stringify(['Analytics', 'Curriculum Design', 'Industry Partnerships']),
      '',
      0,
      'University Platform Administrator overseeing cross-college skill gap diagnostics and national campus expansion.',
      now,
    ],
    [
      'usr-student-2',
      'Omar Abdelrahman',
      'عمر عبد الرحمن',
      'omar.abdelrahman@asu.edu.eg',
      passHash,
      'student',
      'Ain Shams University',
      'Faculty of Computers & AI',
      'Artificial Intelligence',
      'Machine Learning Infrastructure Engineer',
      JSON.stringify(['Machine Learning', 'Kubernetes', 'MLOps', 'Python']),
      '',
      1,
      'AI undergraduate focused on scalable inference pipelines and distributed training.',
      now,
    ],
    [
      'usr-student-3',
      'Mariam El-Shenawy',
      'مريم الشناوي',
      'mariam.shenawy@nu.edu.eg',
      passHash,
      'student',
      'Nile University',
      'Faculty of Commerce & Business',
      'FinTech & Product Design',
      'FinTech Product Designer',
      JSON.stringify(['UX Research', 'Design Systems', 'FinTech', 'SQL']),
      '',
      1,
      'Bridging user research and payment product engineering for mobile banking workflows.',
      now,
    ],
    [
      'usr-student-4',
      'Youssef Gamal',
      'يوسف جمال',
      'youssef.gamal@alexu.edu.eg',
      passHash,
      'student',
      'Alexandria University',
      'Faculty of Engineering',
      'Electrical Power & Smart Grids',
      'Smart Grid Automation Engineer',
      JSON.stringify(['IoT', 'Smart Grids', 'Cybersecurity', 'Data Analytics']),
      '',
      1,
      'Exploring industrial IoT telemetry and substation cybersecurity.',
      now,
    ],
  ];

  const tx = db.transaction(() => {
    for (const u of users) insertUser.run(...u);

    const insertWorkshop = db.prepare(`
      INSERT INTO workshops (id, title, title_ar, description, description_ar, category, level, college, university, instructor_name, instructor_title, organizer_id, date_iso, time_range, location, capacity, requirements, skills_json, practical_task_brief, image_url, qr_secret, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const workshops = [
      [
        'ws-edge-ai',
        'Edge AI & Model Quantization Lab',
        'مختبر الذكاء الاصطناعي الطرفي وتكميم النماذج',
        'Hands-on deployment of computer vision models on resource-constrained edge boards using ONNX Runtime and INT8 quantization.',
        'تطبيق عملي لنشر نماذج الرؤية الحاسوبية على الأنظمة المدمجة محدودة الموارد باستخدام ONNX وتقنيات الضغط INT8.',
        'AI & Data Science',
        'Intermediate',
        'Faculty of Engineering',
        'Cairo University',
        'Dr. Karim Haddad',
        'Director of Embedded AI Lab',
        'usr-organizer-1',
        '2026-12-18',
        '10:00 – 15:00',
        'Cairo University · Innovation Hub Hall B',
        30,
        'Python proficiency and basic PyTorch familiarity',
        JSON.stringify(['Edge AI', 'Model Quantization', 'ONNX Runtime', 'Computer Vision']),
        'Quantize a pretrained image classifier to INT8, measure FPS and accuracy delta, and submit benchmark logs + repo.',
        '/src/assets/images/workshop_ai_systems_1796241550276.jpg',
        'WH-EDGE-2026-8841',
        'published',
        now,
      ],
      [
        'ws-stm32-iot',
        'Embedded RTOS & Automotive CAN Telemetry',
        'أنظمة التشغيل الفورية STM32 وبروتوكول CAN للسيارات',
        'Build deterministic FreeRTOS firmware for STM32 microcontrollers interfacing with industrial sensors and automotive CAN buses.',
        'تصميم برمجيات حتمية باستخدام FreeRTOS لمعالجات STM32 مع حساسات صناعية وشبكات CAN للسيارات.',
        'Embedded & IoT',
        'Intermediate',
        'Faculty of Engineering',
        'Cairo University',
        'Eng. Tarek Zaki',
        'Principal Embedded Architect, Valeo Partner',
        'usr-organizer-1',
        '2026-12-10',
        '09:30 – 14:30',
        'Cairo University · Robotics Lab 204',
        24,
        'C programming and digital logic basics',
        JSON.stringify(['STM32', 'FreeRTOS', 'CAN Bus', 'Embedded C']),
        'Submit firmware implementing dual-task sensor acquisition with watchdog recovery and oscilloscope timing capture.',
        '/src/assets/images/workshop_embedded_iot_1796241550395.jpg',
        'WH-STM32-2026-4419',
        'completed',
        now,
      ],
      [
        'ws-cloud-k8s',
        'Cloud-Native Microservices & CI/CD Pipelines',
        'الخدمات السحابية المصغرة ومسارات التكامل المستمر',
        'Containerize production services with Docker, orchestrate zero-downtime rollouts on Kubernetes, and automate security scanning.',
        'بناء حاويات Docker وإدارة الخدمات المصغرة على Kubernetes مع أتمتة اختبارات الأمان والنشر المستمر.',
        'Cloud & DevOps',
        'Intermediate',
        'Faculty of Computers & AI',
        'Ain Shams University',
        'Eng. Mostafa Nabil',
        'Staff Platform Engineer',
        'usr-organizer-1',
        '2026-12-22',
        '11:00 – 16:00',
        'Ain Shams · Digital Innovation Center',
        35,
        'Linux CLI and Git fundamentals',
        JSON.stringify(['Docker', 'Kubernetes', 'CI/CD', 'Cloud Architecture']),
        'Deliver a multi-stage Dockerfile, Kubernetes deployment manifest with liveness probes, and GitHub Actions workflow.',
        '/src/assets/images/workshop_cloud_devops_1796241549852.jpg',
        'WH-CLOUD-2026-9920',
        'published',
        now,
      ],
      [
        'ws-fintech-ux',
        'FinTech Product Systems & Accessible UX',
        'تصميم منتجات التكنولوجيا المالية وتجربة المستخدم الشاملة',
        'Design high-trust Arabic/English RTL mobile banking journeys backed by usability metrics and WCAG AA contrast validation.',
        'تصميم رحلات مستخدم عالية الموثوقية للتطبيقات المالية باللغتين العربية والإنجليزية وفق معايير إتاحة الوصول.',
        'Product & FinTech',
        'Beginner',
        'Faculty of Commerce & Business',
        'Nile University',
        'Laila El-Gohary',
        'Lead Product Designer',
        'usr-organizer-1',
        '2026-12-14',
        '13:00 – 17:00',
        'Nile University · Design Studio 3',
        25,
        'No prior coding required; bring laptop',
        JSON.stringify(['UX Research', 'Design Systems', 'RTL Interfaces', 'FinTech']),
        'Create an interactive bilingual checkout & transfer prototype with documented edge-case error states.',
        '/src/assets/images/workshop_fintech_ux_1796241550120.jpg',
        'WH-FINUX-2026-3105',
        'completed',
        now,
      ],
      [
        'ws-cyber-soc',
        'Application Security & Threat Modeling Clinic',
        'عيادة أمن التطبيقات ونمذجة التهديدات السيبرانية',
        'Audit Node.js and API services against OWASP Top 10 vectors, implement parameterized storage, and verify token boundaries.',
        'تدقيق خدمات الويب وواجهات البرمجة ضد ثغرات OWASP وتطبيق آليات الحماية والتحقق من الصلاحيات.',
        'Cybersecurity',
        'Advanced',
        'Faculty of Computers & AI',
        'Cairo University',
        'Dr. Karim Haddad',
        'Cybersecurity Curriculum Advisor',
        'usr-organizer-1',
        '2026-12-27',
        '10:00 – 15:30',
        'Cairo University · Cyber Range Lab',
        20,
        'HTTP/REST basics and TypeScript/Node.js',
        JSON.stringify(['AppSec', 'Threat Modeling', 'API Security', 'OAuth 2.0']),
        'Submit a threat model report and patched middleware suite eliminating injection and broken access control findings.',
        '',
        'WH-SEC-2026-7712',
        'published',
        now,
      ],
      [
        'ws-smart-grid',
        'Smart Grid Telemetry & Renewable Forecasting',
        'بيانات الشبكات الذكية والتنبؤ بالطاقة المتجددة',
        'Analyze solar and wind grid load timeseries in Python to detect anomalies and optimize clean-energy dispatch for Egypt Vision 2030.',
        'تحليل سلاسل بيانات الشبكات الكهربائية والطاقة الشمسية لاكتشاف الأعطال وتحسين توزيع الأحمال.',
        'Sustainability & Energy',
        'Intermediate',
        'Faculty of Engineering',
        'Alexandria University',
        'Dr. Hoda El-Kady',
        'Smart Energy Systems Researcher',
        'usr-organizer-1',
        '2026-12-29',
        '10:00 – 14:30',
        'Alexandria University · Power Lab 1',
        28,
        'Python and statistics fundamentals',
        JSON.stringify(['Time-Series Analytics', 'Smart Grids', 'Python', 'Anomaly Detection']),
        'Train a load forecasting notebook on campus smart-meter CSVs and present peak-shaving recommendations.',
        '',
        'WH-GRID-2026-5504',
        'published',
        now,
      ],
    ];

    for (const w of workshops) insertWorkshop.run(...w);

    // Registrations
    const insertReg = db.prepare(`
      INSERT INTO registrations (id, workshop_id, student_id, status, attended, attended_at, qr_token, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertReg.run('reg-1', 'ws-stm32-iot', 'usr-student-1', 'registered', 1, '2026-12-10T09:42:00Z', 'QR-REG-1', now);
    insertReg.run('reg-2', 'ws-edge-ai', 'usr-student-1', 'registered', 0, null, 'QR-REG-2', now);
    insertReg.run('reg-3', 'ws-fintech-ux', 'usr-student-3', 'registered', 1, '2026-12-14T13:10:00Z', 'QR-REG-3', now);
    insertReg.run('reg-4', 'ws-stm32-iot', 'usr-student-4', 'registered', 1, '2026-12-10T09:50:00Z', 'QR-REG-4', now);
    insertReg.run('reg-5', 'ws-cloud-k8s', 'usr-student-2', 'registered', 0, null, 'QR-REG-5', now);
    insertReg.run('reg-6', 'ws-edge-ai', 'usr-student-2', 'registered', 0, null, 'QR-REG-6', now);
    insertReg.run('reg-7', 'ws-fintech-ux', 'usr-student-1', 'registered', 1, '2026-12-14T13:05:00Z', 'QR-REG-7', now);

    // Materials
    const insertMat = db.prepare(`
      INSERT INTO materials (id, workshop_id, title, file_name, file_path, file_size, mime_type, uploaded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertMat.run('mat-1', 'ws-edge-ai', 'Edge AI & TensorRT Lab Guide', 'edge-ai-lab-guide.md', 'materials/edge-ai-lab-guide.md', 280, 'text/markdown', 'usr-organizer-1', now);
    insertMat.run('mat-2', 'ws-stm32-iot', 'STM32 FreeRTOS & CAN Workbook', 'stm32-rtos-workbook.md', 'materials/stm32-rtos-workbook.md', 210, 'text/markdown', 'usr-organizer-1', now);
    insertMat.run('mat-3', 'ws-cloud-k8s', 'Kubernetes & CI/CD Lab Checklist', 'kubernetes-cicd-checklist.md', 'materials/kubernetes-cicd-checklist.md', 230, 'text/markdown', 'usr-organizer-1', now);

    // Submissions (practical evaluations!)
    const insertSub = db.prepare(`
      INSERT INTO submissions (id, workshop_id, student_id, title, summary, repo_or_demo_url, attachment_name, attachment_path, status, score, evaluator_feedback, verified_skills_json, evaluated_by, evaluated_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertSub.run(
      'sub-1',
      'ws-stm32-iot',
      'usr-student-1',
      'CAN-Bus Vehicle Telemetry Node on STM32F4',
      'Implemented deterministic 100Hz IMU sampling task and CAN frame encoder with hardware watchdog recovery and DMA ring buffer.',
      'https://github.com/salma-mansour/stm32-can-telemetry',
      '',
      '',
      'verified',
      94,
      'Clean interrupt prioritization and zero dropped CAN frames under 80% bus load. Verified practical mastery.',
      JSON.stringify(['STM32', 'FreeRTOS', 'CAN Bus', 'Embedded C']),
      'usr-organizer-1',
      '2026-12-11T16:20:00Z',
      now
    );
    insertSub.run(
      'sub-2',
      'ws-fintech-ux',
      'usr-student-1',
      'Bilingual Instant Transfer Flow & Error Recovery',
      'Designed RTL-compliant Arabic/English checkout screens with accessible numeric keypads and clear network-retry states.',
      'https://github.com/salma-mansour/fintech-rtl-system',
      '',
      '',
      'submitted',
      null,
      '',
      JSON.stringify([]),
      null,
      null,
      now
    );
    insertSub.run(
      'sub-3',
      'ws-fintech-ux',
      'usr-student-3',
      'InstaPay Merchant Settlement Dashboard Prototype',
      'High-contrast bilingual merchant reconciliation interface validated across 8 student usability tests.',
      'https://github.com/mariam-ux/merchant-settlement-rtl',
      '',
      '',
      'verified',
      96,
      'Exceptional RTL layout fidelity and well-documented usability findings.',
      JSON.stringify(['UX Research', 'Design Systems', 'RTL Interfaces', 'FinTech']),
      'usr-organizer-1',
      '2026-12-15T14:00:00Z',
      now
    );
    insertSub.run(
      'sub-4',
      'ws-stm32-iot',
      'usr-student-4',
      'Substation Fault Logger via CAN & Modbus Bridge',
      'Dual-task FreeRTOS node logging overcurrent events with CRC-verified serial output.',
      'https://github.com/youssef-grid/stm32-substation-logger',
      '',
      '',
      'verified',
      89,
      'Solid deterministic scheduling; recommended minor cleanup on ISR queue depth.',
      JSON.stringify(['STM32', 'FreeRTOS', 'Embedded C']),
      'usr-organizer-1',
      '2026-12-11T17:10:00Z',
      now
    );

    // Certificates (issued ONLY after practical verification!)
    const insertCert = db.prepare(`
      INSERT INTO certificates (id, certificate_code, workshop_id, student_id, issued_by, verified_skills_json, issued_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertCert.run(
      'cert-1',
      'WH-EG-2026-STM32-001',
      'ws-stm32-iot',
      'usr-student-1',
      'usr-organizer-1',
      JSON.stringify(['STM32', 'FreeRTOS', 'CAN Bus', 'Embedded C']),
      '2026-12-11T16:25:00Z'
    );
    insertCert.run(
      'cert-2',
      'WH-EG-2026-FINUX-002',
      'ws-fintech-ux',
      'usr-student-3',
      'usr-organizer-1',
      JSON.stringify(['UX Research', 'Design Systems', 'RTL Interfaces', 'FinTech']),
      '2026-12-15T14:10:00Z'
    );
    insertCert.run(
      'cert-3',
      'WH-EG-2026-STM32-003',
      'ws-stm32-iot',
      'usr-student-4',
      'usr-organizer-1',
      JSON.stringify(['STM32', 'FreeRTOS', 'Embedded C']),
      '2026-12-11T17:15:00Z'
    );

    // Reviews
    const insertReview = db.prepare(`
      INSERT INTO reviews (id, workshop_id, student_id, rating, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertReview.run('rev-1', 'ws-stm32-iot', 'usr-student-1', 5, 'Debugging live CAN bus waveforms on the lab oscilloscopes made RTOS scheduling click immediately.', now);
    insertReview.run('rev-2', 'ws-stm32-iot', 'usr-student-4', 5, 'Very practical hardware setup and helpful evaluation rubric on our firmware project.', now);
    insertReview.run('rev-3', 'ws-fintech-ux', 'usr-student-3', 5, 'Loved the focus on real Arabic RTL financial accessibility standards.', now);

    // Notifications
    const insertNotif = db.prepare(`
      INSERT INTO notifications (id, user_id, title, title_ar, message, message_ar, kind, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertNotif.run(
      'notif-1',
      'usr-student-1',
      'Practical Project Verified & Certificate Issued',
      'تم اعتماد المشروع العملي وإصدار الشهادة',
      'Dr. Karim Haddad verified your STM32 CAN-Bus Telemetry Node (94/100) and added 4 verified skills to your Skill Passport.',
      'قام د. كريم حداد باعتماد مشروعك العملي في ورشة STM32 بدرجة 94/100 وإضافة 4 مهارات موثقة لجواز مهاراتك.',
      'success',
      0,
      now
    );
    insertNotif.run(
      'notif-2',
      'usr-student-1',
      'Upcoming Workshop Reminder: Edge AI Lab',
      'تذكير بورشة قادمة: مختبر الذكاء الاصطناعي الطرفي',
      'Your registered workshop starts Dec 18 at 10:00 in Innovation Hub Hall B. Download the lab guide before attending.',
      'تبدأ ورشتك المسجلة في 18 ديسمبر الساعة 10:00 في قاعة الابتكار B. يرجى تحميل دليل المختبر مسبقاً.',
      'reminder',
      0,
      now
    );
    insertNotif.run(
      'notif-3',
      'usr-organizer-1',
      '1 Practical Submission Awaiting Evaluation',
      'مشروع عملي جديد بانتظار التقييم',
      'Salma Mansour submitted "Bilingual Instant Transfer Flow" for FinTech Product Systems.',
      'قامت سلمى منصور بتسليم مشروع عملي جديد لورشة تصميم منتجات التكنولوجيا المالية.',
      'action',
      0,
      now
    );

    // Industry Opportunities
    const insertOpp = db.prepare(`
      INSERT INTO industry_opportunities (id, company_name, type, title, title_ar, description, required_skills_json, location, deadline_iso, status, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertOpp.run(
      'opp-1',
      'Valeo Egypt',
      'internship',
      'Embedded AI & ADAS Summer Engineering Internship',
      'تدريب صيفي في هندسة الأنظمة المدمجة والذكاء الاصطناعي',
      'Join our Cairo Smart Village R&D center to work on automotive sensor fusion, FreeRTOS diagnostics, and quantized edge vision.',
      JSON.stringify(['STM32', 'FreeRTOS', 'Embedded C', 'Edge AI', 'CAN Bus']),
      'Smart Village, Giza',
      '2027-01-20',
      'open',
      'usr-admin-1',
      now
    );
    insertOpp.run(
      'opp-2',
      'Fawry Digital Payments',
      'challenge',
      'Zero-Downtime Payment Gateway Observability Challenge',
      'تحدي مراقبة واستقرار بوابات الدفع الإلكتروني',
      'Build an automated Kubernetes alerting & circuit-breaker demo capable of handling peak transaction spikes with zero dropped requests.',
      JSON.stringify(['Docker', 'Kubernetes', 'CI/CD', 'API Security']),
      'Cairo / Hybrid',
      '2027-01-15',
      'open',
      'usr-admin-1',
      now
    );
    insertOpp.run(
      'opp-3',
      'Siemens Energy Egypt',
      'workshop_request',
      'Industry Topic Proposal: Digital Twins for Wind & Solar Microgrids',
      'مقترح ورشة صناعية: التوأم الرقمي لشبكات الطاقة المتجددة',
      'Co-host a 2-day university workshop teaching engineering seniors how to model Benban solar inverter telemetry.',
      JSON.stringify(['Smart Grids', 'Time-Series Analytics', 'Python', 'Anomaly Detection']),
      'Cairo & Alexandria Universities',
      '2027-02-01',
      'open',
      'usr-admin-1',
      now
    );
    insertOpp.run(
      'opp-4',
      'Paymob FinTech',
      'internship',
      'Bilingual Product & Design Systems Trainee',
      'برنامج تدريب تصميم المنتجات والنظم الثنائية اللغة',
      'Work alongside Paymob product teams crafting accessible Arabic RTL merchant tools and mobile checkout experiences.',
      JSON.stringify(['UX Research', 'Design Systems', 'RTL Interfaces', 'FinTech']),
      'Maadi, Cairo',
      '2027-01-25',
      'open',
      'usr-admin-1',
      now
    );

    const insertApp = db.prepare(`
      INSERT INTO industry_applications (id, opportunity_id, student_id, note, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertApp.run('app-1', 'opp-1', 'usr-student-1', 'Completed STM32 CAN-Bus Telemetry workshop with 94/100 verified score and enrolled in Edge AI Lab.', 'shortlisted', now);
  });

  tx();
}
