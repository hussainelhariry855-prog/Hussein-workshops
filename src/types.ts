export type Language = 'en' | 'ar';
export type ThemeMode = 'light' | 'dark';
export type UserRole = 'student' | 'organizer' | 'admin';

export interface UserProfile {
  id: string;
  name: string;
  name_ar: string;
  email: string;
  role: UserRole;
  university: string;
  college: string;
  major: string;
  career_goal: string;
  interests: string[];
  avatar_url: string;
  passport_public: boolean;
  bio: string;
}

export interface WorkshopMaterial {
  id: string;
  title: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  created_at: string;
}

export interface WorkshopReview {
  id: string;
  rating: number;
  comment: string;
  created_at: string;
  student_name: string;
  student_college: string;
}

export interface RegistrationRecord {
  id: string;
  workshop_id?: string;
  student_id?: string;
  status: 'registered' | 'waitlisted' | 'cancelled';
  attended: number;
  attended_at: string | null;
  qr_token: string;
  created_at?: string;
  student_name?: string;
  student_name_ar?: string;
  student_email?: string;
  college?: string;
  major?: string;
  university?: string;
}

export interface SubmissionRecord {
  id: string;
  workshop_id: string;
  student_id: string;
  student_name?: string;
  student_name_ar?: string;
  college?: string;
  major?: string;
  title: string;
  summary: string;
  repo_or_demo_url: string;
  attachment_name: string;
  status: 'submitted' | 'verified' | 'revision_requested';
  score: number | null;
  evaluator_feedback: string;
  verified_skills: string[];
  evaluated_at: string | null;
  created_at: string;
}

export interface CertificateRecord {
  id: string;
  certificate_code: string;
  workshop_id?: string;
  workshop_title?: string;
  workshop_title_ar?: string;
  college?: string;
  university?: string;
  issuer_name?: string;
  student_id?: string;
  student_name?: string;
  verified_skills: string[];
  issued_at: string;
  qrDataUrl?: string;
}

export interface Workshop {
  id: string;
  title: string;
  title_ar: string;
  description: string;
  description_ar: string;
  category: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  college: string;
  university: string;
  instructor_name: string;
  instructor_title: string;
  organizer_id: string;
  organizer_name: string;
  date_iso: string;
  time_range: string;
  location: string;
  capacity: number;
  requirements: string;
  skills: string[];
  practical_task_brief: string;
  image_url: string;
  status: 'published' | 'completed' | 'draft';
  qr_secret?: string;
  registered_count: number;
  waitlisted_count: number;
  attended_count: number;
  avg_rating: number | null;
  review_count: number;
  materials: WorkshopMaterial[];
  reviews: WorkshopReview[];
  my_registration: RegistrationRecord | null;
  my_submission: SubmissionRecord | null;
  my_certificate: CertificateRecord | null;
  my_review: { id: string; rating: number; comment: string } | null;
}

export interface VerifiedSkillMetric {
  skill: string;
  level: string;
  score: number;
  progress: number;
  evidenceCount: number;
}

export interface PassportData {
  student: UserProfile;
  attendedCount: number;
  verifiedSkills: VerifiedSkillMetric[];
  projects: Array<{
    id: string;
    workshop_id: string;
    workshop_title: string;
    workshop_title_ar: string;
    category: string;
    title: string;
    summary: string;
    repo_or_demo_url: string;
    score: number;
    evaluator_feedback: string;
    verified_skills: string[];
    evaluated_at: string;
  }>;
  certificates: CertificateRecord[];
}

export interface NotificationItem {
  id: string;
  title: string;
  title_ar: string;
  message: string;
  message_ar: string;
  kind: string;
  is_read: number;
  created_at: string;
}

export interface IndustryOpportunity {
  id: string;
  company_name: string;
  type: 'internship' | 'challenge' | 'workshop_request';
  title: string;
  title_ar: string;
  description: string;
  required_skills: string[];
  location: string;
  deadline_iso: string;
  status: 'open' | 'closed';
  applicant_count: number;
  match_percent: number | null;
  my_application: { id: string; status: string; created_at: string } | null;
}

export interface TalentSummary {
  id: string;
  name: string;
  name_ar: string;
  university: string;
  college: string;
  major: string;
  career_goal: string;
  avatar_url: string;
  verifiedSkills: VerifiedSkillMetric[];
  projectCount: number;
  certificateCount: number;
}

export interface AIRecommendations {
  summary: string;
  recommendedWorkshops: Array<{
    workshopId: string;
    matchScore: number;
    rationale: string;
  }>;
  missingSkills: Array<{
    skill: string;
    priority: string;
    reason: string;
  }>;
  learningPath: Array<{
    phase: string;
    focus: string;
    targetSkills: string[];
    actionItem: string;
  }>;
  matchedOpportunities: Array<{
    opportunityId: string;
    readinessNote: string;
  }>;
}

export interface AdminAnalytics {
  summary: {
    totalUsers: number;
    totalStudents: number;
    totalWorkshops: number;
    totalCertificates: number;
    attendanceRate: number;
    completionRate: number;
    avgEvaluationScore: number;
    avgRating: number;
    totalReviews: number;
  };
  categories: Array<{ category: string; workshop_count: number; enrollment_count: number }>;
  popularSkills: Array<{ skill: string; count: number }>;
  industryDemands: string[];
  collegeSkillSummary: Array<{
    college: string;
    studentCount: number;
    verifiedSkills: string[];
    missingHighDemandSkills: string[];
  }>;
  users: Array<{
    id: string;
    name: string;
    name_ar: string;
    email: string;
    role: UserRole;
    university: string;
    college: string;
    major: string;
    created_at: string;
  }>;
  recentFeedback: Array<{
    id: string;
    rating: number;
    comment: string;
    created_at: string;
    workshop_title: string;
    student_name: string;
  }>;
}
