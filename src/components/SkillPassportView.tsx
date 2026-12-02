import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, ExternalLink, Lock, ShieldCheck, Unlock } from 'lucide-react';
import { apiRequest } from '../api';
import { t } from '../i18n';
import { Language, PassportData, UserProfile } from '../types';

interface SkillPassportViewProps {
  studentId: string;
  currentUser: UserProfile | null;
  token: string | null;
  lang: Language;
  onProfileUpdated: (user: UserProfile) => void;
}

export const SkillPassportView: React.FC<SkillPassportViewProps> = ({
  studentId,
  currentUser,
  token,
  lang,
  onProfileUpdated,
}) => {
  const [passport, setPassport] = useState<PassportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isOwner = currentUser?.id === studentId;
  const [careerGoal, setCareerGoal] = useState('');
  const [interestsText, setInterestsText] = useState('');
  const [passportPublic, setPassportPublic] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const loadPassport = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<PassportData>(`/api/passport/${studentId}`, { token });
      setPassport(data);
      setCareerGoal(data.student.career_goal || '');
      setInterestsText((data.student.interests || []).join(', '));
      setPassportPublic(data.student.passport_public);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Skill Passport.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPassport();
  }, [studentId, token]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/profile', {
        method: 'PATCH',
        token,
        body: {
          career_goal: careerGoal,
          interests: interestsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          passport_public: passportPublic,
        },
      });
      onProfileUpdated(res.user);
      setSavedMsg(lang === 'ar' ? 'تم حفظ تحديثات الجواز المهني.' : 'Career profile saved.');
      void loadPassport();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900" />
        <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (error || !passport) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
        {error || 'Passport unavailable.'}
      </div>
    );
  }

  const s = passport.student;
  const displayName = lang === 'ar' ? s.name_ar : s.name;

  return (
    <div className="space-y-8">
      {/* Header Profile Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            {s.avatar_url ? (
              <img
                src={s.avatar_url}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="h-20 w-20 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-2xl font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {displayName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{s.university}</span>
                <span aria-hidden="true">·</span>
                <span>{s.college}</span>
                <span aria-hidden="true">·</span>
                <span>{s.major}</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{displayName}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {s.career_goal || (lang === 'ar' ? 'مسار هندسي وتقني' : 'Engineering & Applied Technology')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 border-t border-slate-200 pt-4 md:border-t-0 md:pt-0 dark:border-slate-800">
            <div>
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {passport.verifiedSkills.length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'مهارات موثقة' : 'Verified Skills'}
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {passport.projects.length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'مشاريع مقيّمة' : 'Verified Projects'}
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {passport.certificates.length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'شهادات معتمدة' : 'Certificates'}
              </p>
            </div>
          </div>
        </div>

        {/* Owner Editable Career Goal & Industry Consent */}
        {isOwner && (
          <form
            onSubmit={handleSaveProfile}
            className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 md:grid-cols-12 dark:border-slate-800"
          >
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {t(lang, 'careerGoalLabel')}
              </label>
              <input
                type="text"
                value={careerGoal}
                onChange={(e) => setCareerGoal(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {lang === 'ar' ? 'مجالات الاهتمام (مفصولة بفاصلة)' : 'Interests (comma-separated)'}
              </label>
              <input
                type="text"
                value={interestsText}
                onChange={(e) => setInterestsText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div className="flex flex-col justify-between gap-2 md:col-span-4">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={passportPublic}
                  onChange={(e) => setPassportPublic(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                {passportPublic ? (
                  <Unlock className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-slate-500" />
                )}
                <span>{t(lang, 'passportPublicLabel')}</span>
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  {t(lang, 'saveProfileBtn')}
                </button>
                {savedMsg && <span className="text-xs text-emerald-600 dark:text-emerald-400">{savedMsg}</span>}
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Verified Practical Skills */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t(lang, 'verifiedSkillsHeading')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'تُمنح فقط بعد تقييم مشروع عملي حقيقي وليس بمجرد حضور الجلسة.'
                : 'Earned strictly through evaluated practical work—never by passive attendance.'}
            </p>
          </div>
        </div>

        {passport.verifiedSkills.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            {t(lang, 'noVerifiedYet')}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {passport.verifiedSkills.map((sk) => (
              <div
                key={sk.skill}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{sk.level}</span>
                  <span className="font-mono tabular-nums">{sk.score}/100</span>
                </div>
                <p className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">{sk.skill}</p>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-blue-600 dark:bg-blue-500"
                    style={{ width: `${sk.progress}%` }}
                  />
                </div>
                <p className="mt-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                  {sk.evidenceCount} {lang === 'ar' ? 'مشروع موثق' : 'verified deliverable(s)'}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Practical Portfolio */}
      <section className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {t(lang, 'portfolioHeading')}
        </h3>
        {passport.projects.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            {t(lang, 'noVerifiedYet')}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {passport.projects.map((proj) => (
              <article
                key={proj.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{lang === 'ar' ? proj.workshop_title_ar : proj.workshop_title}</span>
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {proj.score}/100
                    </span>
                  </div>
                  <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">{proj.title}</h4>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{proj.summary}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? 'ملاحظات المقيّم: ' : 'Instructor Evaluation: '}
                    {proj.evaluator_feedback}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">
                    {proj.verified_skills.join(' · ')}
                  </span>
                  {proj.repo_or_demo_url && (
                    <a
                      href={proj.repo_or_demo_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {lang === 'ar' ? 'معاينة العمل' : 'View Repository'}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Verified Certificates */}
      <section className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {t(lang, 'certificatesHeading')}
        </h3>
        {passport.certificates.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            {lang === 'ar' ? 'لا توجد شهادات مصدرة بعد.' : 'No certificates issued yet.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {passport.certificates.map((cert) => (
              <div
                key={cert.id}
                className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <Award className="h-4 w-4" />
                    <span>{lang === 'ar' ? 'شهادة كفاءة عملية موثقة' : 'Verified Competency Certificate'}</span>
                  </div>
                  <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'ar' ? cert.workshop_title_ar : cert.workshop_title}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {cert.university} · {cert.college} · {cert.issuer_name}
                  </p>
                  <p className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {cert.certificate_code}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {cert.verified_skills.join(' · ')}
                  </p>
                </div>
                {cert.qrDataUrl && (
                  <img
                    src={cert.qrDataUrl}
                    alt={`Verification QR for ${cert.certificate_code}`}
                    className="h-24 w-24 shrink-0 rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700"
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
