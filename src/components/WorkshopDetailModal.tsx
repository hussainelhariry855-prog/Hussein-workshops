import React, { useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  MapPin,
  QrCode,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../api';
import { t } from '../i18n';
import { Language, UserProfile, Workshop } from '../types';

interface WorkshopDetailModalProps {
  workshop: Workshop | null;
  onClose: () => void;
  user: UserProfile | null;
  token: string | null;
  lang: Language;
  onRequireAuth: () => void;
  onOpenQrScanner: () => void;
  onRefresh: () => void;
}

export const WorkshopDetailModal: React.FC<WorkshopDetailModalProps> = ({
  workshop,
  onClose,
  user,
  token,
  lang,
  onRequireAuth,
  onOpenQrScanner,
  onRefresh,
}) => {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Practical submission form state
  const [projTitle, setProjTitle] = useState('');
  const [projSummary, setProjSummary] = useState('');
  const [projUrl, setProjUrl] = useState('');
  const [projFile, setProjFile] = useState<File | null>(null);

  // Review state
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  if (!workshop) return null;

  const title = lang === 'ar' ? workshop.title_ar : workshop.title;
  const desc = lang === 'ar' ? workshop.description_ar : workshop.description;
  const seatsRemaining = Math.max(0, workshop.capacity - workshop.registered_count);
  const reg = workshop.my_registration;
  const isRegistered = reg?.status === 'registered';
  const isWaitlisted = reg?.status === 'waitlisted';
  const isAttended = Boolean(reg?.attended);

  const handleRegister = async () => {
    if (!token) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ status: string }>(`/api/workshops/${workshop.id}/register`, {
        method: 'POST',
        token,
      });
      setFeedback({
        type: 'ok',
        text:
          res.status === 'registered'
            ? lang === 'ar'
              ? 'تم تأكيد تسجيلك في الورشة.'
              : 'Seat confirmed! Check your notifications for arrival details.'
            : lang === 'ar'
              ? 'الورشة مكتملة، تمت إضافتك لقائمة الانتظار.'
              : 'Workshop is full — added you to the waitlist.',
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!token) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiRequest(`/api/workshops/${workshop.id}/cancel`, { method: 'POST', token });
      setFeedback({
        type: 'ok',
        text: lang === 'ar' ? 'تم إلغاء التسجيل بنجاح.' : 'Registration cancelled.',
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('title', projTitle);
      formData.append('summary', projSummary);
      if (projUrl) formData.append('repo_or_demo_url', projUrl);
      if (projFile) formData.append('attachment', projFile);

      await apiRequest(`/api/workshops/${workshop.id}/submissions`, {
        method: 'POST',
        token,
        body: formData,
        isFormData: true,
      });
      setProjTitle('');
      setProjSummary('');
      setProjUrl('');
      setProjFile(null);
      setFeedback({
        type: 'ok',
        text:
          lang === 'ar'
            ? 'تم تسليم مشروعك العملي بنجاح بانتظار تقييم المنظم.'
            : 'Practical project submitted for organizer skill evaluation.',
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Submission failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiRequest(`/api/workshops/${workshop.id}/reviews`, {
        method: 'POST',
        token,
        body: { rating, comment },
      });
      setComment('');
      setFeedback({
        type: 'ok',
        text: lang === 'ar' ? 'شكراً لتقييمك الورشة.' : 'Your review has been recorded.',
      });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Review failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white/95 px-6 py-4 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/95">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{workshop.category}</span>
              <span aria-hidden="true">·</span>
              <span>{workshop.level}</span>
              <span aria-hidden="true">·</span>
              <span>{workshop.college}</span>
              <span aria-hidden="true">·</span>
              <span>{workshop.university}</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {feedback && (
            <div
              className={`rounded-lg border px-4 py-3 text-sm ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Description + Meta Grid */}
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{desc}</p>

          <div className="grid grid-cols-1 gap-4 border-y border-slate-200 py-4 sm:grid-cols-3 dark:border-slate-800">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Calendar className="h-3.5 w-3.5" />
                <span>{lang === 'ar' ? 'الموعد' : 'Schedule'}</span>
              </div>
              <p className="font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                {workshop.date_iso} · {workshop.time_range}
              </p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <MapPin className="h-3.5 w-3.5" />
                <span>{lang === 'ar' ? 'الموقع' : 'Location'}</span>
              </div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{workshop.location}</p>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <UserCheck className="h-3.5 w-3.5" />
                <span>{lang === 'ar' ? 'المحاضر والسعة' : 'Instructor & Capacity'}</span>
              </div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {workshop.instructor_name} ·{' '}
                <span className="font-mono tabular-nums">
                  {workshop.registered_count}/{workshop.capacity}
                </span>
              </p>
            </div>
          </div>

          {/* Skills & Requirements */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'المهارات العملية المستهدفة' : 'Target Practical Skills'}
              </h4>
              <p className="mt-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                {workshop.skills.join(' · ')}
              </p>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'المتطلبات المسبقة' : 'Prerequisites'}
              </h4>
              <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">
                {workshop.requirements || (lang === 'ar' ? 'لا توجد متطلبات مسبقة' : 'Open to all majors')}
              </p>
            </div>
          </div>

          {/* Practical Assessment Brief */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'ar'
                ? 'المهمة العملية المطلوبة لتوثيق المهارة'
                : 'Required Practical Task for Skill Verification'}
            </h4>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {workshop.practical_task_brief}
            </p>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {!isRegistered && !isWaitlisted && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRegister}
                  className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {seatsRemaining > 0 ? t(lang, 'registerBtn') : t(lang, 'joinWaitlistBtn')}
                </button>
              )}

              {(isRegistered || isWaitlisted) && !isAttended && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCancel}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {t(lang, 'cancelRegBtn')}
                </button>
              )}

              {isRegistered && !isAttended && (
                <button
                  type="button"
                  onClick={onOpenQrScanner}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700"
                >
                  <QrCode className="h-4 w-4" />
                  {t(lang, 'scanQrBtn')}
                </button>
              )}
            </div>

            <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {isAttended && (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  {t(lang, 'attendedLabel')}
                </span>
              )}
              {isRegistered && !isAttended && <span>{t(lang, 'registeredLabel')}</span>}
              {isWaitlisted && <span>{t(lang, 'waitlistedLabel')}</span>}
            </div>
          </div>

          {/* Learning Materials */}
          <div>
            <h4 className="mb-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'ar' ? 'المواد التعليمية المرفقة' : 'Learning Materials'}
            </h4>
            {workshop.materials.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'لم يتم رفع مواد بعد.' : 'No materials uploaded yet.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {workshop.materials.map((m) => (
                  <div key={m.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 text-slate-400" />
                      <div>
                        <p className="font-medium text-slate-900 dark:text-slate-100">{m.title}</p>
                        <p className="font-mono text-xs text-slate-500">{m.file_name}</p>
                      </div>
                    </div>
                    <a
                      href={`/api/materials/${m.id}/download`}
                      className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {lang === 'ar' ? 'تحميل' : 'Download'}
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Practical Project Submission (if attended) */}
          {user && isAttended && (
            <div className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t(lang, 'submitProjectTitle')}
              </h4>

              {workshop.my_submission && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {workshop.my_submission.title}
                    </p>
                    <span className="font-mono text-xs font-medium text-blue-700 dark:text-blue-400">
                      {workshop.my_submission.status.toUpperCase()}
                      {workshop.my_submission.score !== null ? ` · ${workshop.my_submission.score}/100` : ''}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {workshop.my_submission.summary}
                  </p>
                  {workshop.my_submission.evaluator_feedback && (
                    <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">
                      {lang === 'ar' ? 'ملاحظات المقيّم: ' : 'Evaluator Feedback: '}
                      {workshop.my_submission.evaluator_feedback}
                    </p>
                  )}
                  {workshop.my_certificate && (
                    <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <Award className="h-4 w-4" />
                      <span>
                        {lang === 'ar' ? 'الشهادة المعتمدة: ' : 'Certificate Code: '}
                        <span className="font-mono">{workshop.my_certificate.certificate_code}</span>
                      </span>
                    </div>
                  )}
                </div>
              )}

              {(!workshop.my_submission || workshop.my_submission.status === 'revision_requested') && (
                <form onSubmit={handleProjectSubmit} className="space-y-3">
                  <input
                    type="text"
                    required
                    value={projTitle}
                    onChange={(e) => setProjTitle(e.target.value)}
                    placeholder={t(lang, 'projectTitleLabel')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <textarea
                    required
                    rows={3}
                    value={projSummary}
                    onChange={(e) => setProjSummary(e.target.value)}
                    placeholder={t(lang, 'projectSummaryLabel')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="url"
                      value={projUrl}
                      onChange={(e) => setProjUrl(e.target.value)}
                      placeholder={t(lang, 'projectUrlLabel')}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <input
                      type="file"
                      onChange={(e) => setProjFile(e.target.files?.[0] || null)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {t(lang, 'submitProjectBtn')}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Reviews & Feedback */}
          <div className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'ar' ? 'التقييمات والآراء' : 'Student Feedback'}
              </h4>
              {workshop.avg_rating && (
                <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {workshop.avg_rating} ({workshop.review_count})
                </span>
              )}
            </div>

            {user && isAttended && (
              <form onSubmit={handleReviewSubmit} className="space-y-2.5 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t(lang, 'rateWorkshopTitle')}
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        className={`p-1 ${n <= rating ? 'text-amber-500' : 'text-slate-300 dark:text-slate-700'}`}
                      >
                        <Star className="h-4 w-4 fill-current" />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={lang === 'ar' ? 'شارك تجربتك العملية في الورشة...' : 'Share feedback on the workshop content and lab...'}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                  >
                    {t(lang, 'submitReviewBtn')}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              {workshop.reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-lg border border-slate-200 px-4 py-3 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      {rev.student_name} · {rev.student_college}
                    </span>
                    <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                      {rev.rating}/5
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{rev.comment}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
