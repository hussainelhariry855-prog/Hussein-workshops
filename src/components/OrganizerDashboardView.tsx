import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  FileUp,
  Plus,
  QrCode,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api';
import { t } from '../i18n';
import {
  CertificateRecord,
  Language,
  RegistrationRecord,
  SubmissionRecord,
  UserProfile,
  Workshop,
} from '../types';

interface OrganizerDashboardViewProps {
  workshops: Workshop[];
  user: UserProfile;
  token: string;
  lang: Language;
  onRefresh: () => void;
}

export const OrganizerDashboardView: React.FC<OrganizerDashboardViewProps> = ({
  workshops,
  user,
  token,
  lang,
  onRefresh,
}) => {
  const managedWorkshops =
    user.role === 'admin' ? workshops : workshops.filter((w) => w.organizer_id === user.id);

  const [selectedId, setSelectedId] = useState<string>(managedWorkshops[0]?.id || '');
  const [activeTab, setActiveTab] = useState<'roster' | 'evaluate' | 'materials' | 'qr'>('evaluate');

  const [rosterRegs, setRosterRegs] = useState<RegistrationRecord[]>([]);
  const [rosterSubs, setRosterSubs] = useState<SubmissionRecord[]>([]);
  const [rosterCerts, setRosterCerts] = useState<CertificateRecord[]>([]);
  const [qrInfo, setQrInfo] = useState<{ payload: string; qr_secret: string; qrDataUrl: string } | null>(null);
  const [loadingRoster, setLoadingRoster] = useState(false);

  // Create / Edit workshop modal state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [wsTitle, setWsTitle] = useState('');
  const [wsTitleAr, setWsTitleAr] = useState('');
  const [wsDesc, setWsDesc] = useState('');
  const [wsCategory, setWsCategory] = useState('AI & Data Science');
  const [wsLevel, setWsLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [wsCollege, setWsCollege] = useState(user.college || 'Faculty of Engineering');
  const [wsUniversity, setWsUniversity] = useState(user.university || 'Cairo University');
  const [wsDate, setWsDate] = useState('2026-12-30');
  const [wsTime, setWsTime] = useState('10:00 – 15:00');
  const [wsLocation, setWsLocation] = useState('Innovation Hub · Hall A');
  const [wsCapacity, setWsCapacity] = useState(30);
  const [wsSkills, setWsSkills] = useState('Python, Machine Learning, Model Evaluation');
  const [wsBrief, setWsBrief] = useState('');
  const [wsRequirements, setWsRequirements] = useState('');

  // Material upload
  const [matTitle, setMatTitle] = useState('');
  const [matFile, setMatFile] = useState<File | null>(null);

  // Evaluation state per submission
  const [evalScore, setEvalScore] = useState<Record<string, number>>({});
  const [evalFeedback, setEvalFeedback] = useState<Record<string, string>>({});
  const [evalSkills, setEvalSkills] = useState<Record<string, string>>({});

  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const selectedWorkshop = managedWorkshops.find((w) => w.id === selectedId) || managedWorkshops[0] || null;

  useEffect(() => {
    if (!selectedWorkshop) return;
    if (selectedId !== selectedWorkshop.id) {
      setSelectedId(selectedWorkshop.id);
      return;
    }
    const fetchRosterAndQr = async () => {
      setLoadingRoster(true);
      try {
        const [roster, qr] = await Promise.all([
          apiRequest<{
            registrations: RegistrationRecord[];
            submissions: SubmissionRecord[];
            certificates: CertificateRecord[];
          }>(`/api/workshops/${selectedWorkshop.id}/roster`, { token }),
          apiRequest<{ payload: string; qr_secret: string; qrDataUrl: string }>(
            `/api/workshops/${selectedWorkshop.id}/qr`,
            { token }
          ),
        ]);
        setRosterRegs(roster.registrations);
        setRosterSubs(roster.submissions);
        setRosterCerts(roster.certificates);
        setQrInfo(qr);

        const defaultScores: Record<string, number> = {};
        const defaultFb: Record<string, string> = {};
        const defaultSk: Record<string, string> = {};
        for (const sub of roster.submissions) {
          defaultScores[sub.id] = sub.score ?? 90;
          defaultFb[sub.id] = sub.evaluator_feedback || 'Strong practical implementation.';
          defaultSk[sub.id] =
            sub.verified_skills.length > 0
              ? sub.verified_skills.join(', ')
              : selectedWorkshop.skills.join(', ');
        }
        setEvalScore(defaultScores);
        setEvalFeedback(defaultFb);
        setEvalSkills(defaultSk);
      } catch (err) {
        setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load roster.' });
      } finally {
        setLoadingRoster(false);
      }
    };
    void fetchRosterAndQr();
  }, [selectedWorkshop?.id, token]);

  const openEditWorkshop = (ws: Workshop) => {
    setEditingId(ws.id);
    setWsTitle(ws.title);
    setWsTitleAr(ws.title_ar);
    setWsDesc(ws.description);
    setWsCategory(ws.category);
    setWsLevel(ws.level);
    setWsCollege(ws.college);
    setWsUniversity(ws.university);
    setWsDate(ws.date_iso);
    setWsTime(ws.time_range);
    setWsLocation(ws.location);
    setWsCapacity(ws.capacity);
    setWsSkills(ws.skills.join(', '));
    setWsBrief(ws.practical_task_brief);
    setWsRequirements(ws.requirements);
    setShowCreateForm(true);
  };

  const resetForm = () => {
    setEditingId(null);
    setWsTitle('');
    setWsTitleAr('');
    setWsDesc('');
    setWsBrief('');
    setWsRequirements('');
    setShowCreateForm(false);
  };

  const handleSaveWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const payload = {
        title: wsTitle,
        title_ar: wsTitleAr || wsTitle,
        description: wsDesc,
        description_ar: wsDesc,
        category: wsCategory,
        level: wsLevel,
        college: wsCollege,
        university: wsUniversity,
        date_iso: wsDate,
        time_range: wsTime,
        location: wsLocation,
        capacity: Number(wsCapacity),
        requirements: wsRequirements,
        skills: wsSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        practical_task_brief: wsBrief,
      };
      if (editingId) {
        await apiRequest(`/api/workshops/${editingId}`, { method: 'PATCH', token, body: payload });
        setBanner({ type: 'ok', text: lang === 'ar' ? 'تم تحديث بيانات الورشة.' : 'Workshop updated.' });
      } else {
        const res = await apiRequest<{ id: string }>('/api/workshops', {
          method: 'POST',
          token,
          body: payload,
        });
        setSelectedId(res.id);
        setBanner({ type: 'ok', text: lang === 'ar' ? 'تم إنشاء الورشة ونشرها.' : 'Workshop published.' });
      }
      resetForm();
      onRefresh();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    }
  };

  const handleAttendanceToggle = async (reg: RegistrationRecord) => {
    try {
      await apiRequest(`/api/organizer/registrations/${reg.id}/attendance`, {
        method: 'POST',
        token,
        body: { attended: !reg.attended },
      });
      setRosterRegs((prev) =>
        prev.map((r) => (r.id === reg.id ? { ...r, attended: reg.attended ? 0 : 1 } : r))
      );
      onRefresh();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handlePromoteWaitlist = async (reg: RegistrationRecord) => {
    try {
      await apiRequest(`/api/organizer/registrations/${reg.id}/attendance`, {
        method: 'POST',
        token,
        body: { status: 'registered' },
      });
      setRosterRegs((prev) =>
        prev.map((r) => (r.id === reg.id ? { ...r, status: 'registered' } : r))
      );
      onRefresh();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Promotion failed.' });
    }
  };

  const handleEvaluate = async (subId: string, status: 'verified' | 'revision_requested') => {
    setBanner(null);
    try {
      const skillsArr = (evalSkills[subId] || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiRequest(`/api/submissions/${subId}/evaluate`, {
        method: 'POST',
        token,
        body: {
          status,
          score: evalScore[subId] ?? 88,
          evaluator_feedback: evalFeedback[subId] || '',
          verified_skills: skillsArr,
        },
      });
      setRosterSubs((prev) =>
        prev.map((s) =>
          s.id === subId
            ? {
                ...s,
                status,
                score: evalScore[subId] ?? 88,
                evaluator_feedback: evalFeedback[subId] || '',
                verified_skills: status === 'verified' ? skillsArr : [],
              }
            : s
        )
      );
      setBanner({
        type: 'ok',
        text:
          status === 'verified'
            ? lang === 'ar'
              ? 'تم اعتماد المشروع وتوثيق المهارات في جواز الطالب.'
              : 'Practical project verified and skills added to student Skill Passport.'
            : lang === 'ar'
              ? 'تم إرسال طلب التعديل للطالب.'
              : 'Revision requested from student.',
      });
      onRefresh();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Evaluation failed.' });
    }
  };

  const handleIssueCert = async (workshopId: string, studentId: string) => {
    setBanner(null);
    try {
      const res = await apiRequest<{ id: string; certificate_code: string }>(
        `/api/workshops/${workshopId}/certificates`,
        {
          method: 'POST',
          token,
          body: { student_id: studentId },
        }
      );
      setBanner({
        type: 'ok',
        text: `${t(lang, 'certIssuedLabel')}: ${res.certificate_code}`,
      });
      // Refresh roster certificates
      const roster = await apiRequest<{
        registrations: RegistrationRecord[];
        submissions: SubmissionRecord[];
        certificates: CertificateRecord[];
      }>(`/api/workshops/${workshopId}/roster`, { token });
      setRosterCerts(roster.certificates);
      onRefresh();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Certificate issuance failed.' });
    }
  };

  const handleUploadMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorkshop || !matFile) return;
    setBanner(null);
    try {
      const fd = new FormData();
      fd.append('title', matTitle || matFile.name);
      fd.append('file', matFile);
      await apiRequest(`/api/workshops/${selectedWorkshop.id}/materials`, {
        method: 'POST',
        token,
        body: fd,
        isFormData: true,
      });
      setMatTitle('');
      setMatFile(null);
      setBanner({ type: 'ok', text: lang === 'ar' ? 'تم رفع المادة التعليمية.' : 'Material uploaded.' });
      onRefresh();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Upload failed.' });
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {t(lang, 'organizerTitle')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t(lang, 'organizerSub')}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (showCreateForm) {
              resetForm();
            } else {
              setEditingId(null);
              setShowCreateForm(true);
            }
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          {showCreateForm ? (lang === 'ar' ? 'إغلاق النموذج' : 'Close Form') : t(lang, 'createWorkshopBtn')}
        </button>
      </div>

      {banner && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            banner.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Create / Edit Workshop Form */}
      {showCreateForm && (
        <form
          onSubmit={handleSaveWorkshop}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {editingId
              ? lang === 'ar'
                ? 'تعديل الورشة'
                : 'Edit Workshop'
              : lang === 'ar'
                ? 'إنشاء ورشة جديدة'
                : 'Create New Workshop'}
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <input
              type="text"
              required
              value={wsTitle}
              onChange={(e) => setWsTitle(e.target.value)}
              placeholder="Workshop Title (English)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              value={wsTitleAr}
              onChange={(e) => setWsTitleAr(e.target.value)}
              placeholder="عنوان الورشة (بالعربية)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              required
              value={wsCategory}
              onChange={(e) => setWsCategory(e.target.value)}
              placeholder="Category (e.g., AI & Data Science)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <select
              value={wsLevel}
              onChange={(e) => setWsLevel(e.target.value as 'Beginner' | 'Intermediate' | 'Advanced')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
            <input
              type="text"
              required
              value={wsUniversity}
              onChange={(e) => setWsUniversity(e.target.value)}
              placeholder="University"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              required
              value={wsCollege}
              onChange={(e) => setWsCollege(e.target.value)}
              placeholder="College / Faculty"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="date"
              required
              value={wsDate}
              onChange={(e) => setWsDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              required
              value={wsTime}
              onChange={(e) => setWsTime(e.target.value)}
              placeholder="Time Range (e.g., 10:00 – 15:00)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              required
              value={wsLocation}
              onChange={(e) => setWsLocation(e.target.value)}
              placeholder="Room / Lab Location"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="number"
              min={5}
              max={500}
              required
              value={wsCapacity}
              onChange={(e) => setWsCapacity(Number(e.target.value))}
              placeholder="Seat Capacity"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <input
            type="text"
            value={wsSkills}
            onChange={(e) => setWsSkills(e.target.value)}
            placeholder="Target Verified Skills (comma-separated)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <input
            type="text"
            value={wsRequirements}
            onChange={(e) => setWsRequirements(e.target.value)}
            placeholder="Prerequisites / Requirements"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <textarea
            required
            rows={2}
            value={wsDesc}
            onChange={(e) => setWsDesc(e.target.value)}
            placeholder="Workshop Description"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <textarea
            required
            rows={2}
            value={wsBrief}
            onChange={(e) => setWsBrief(e.target.value)}
            placeholder="Practical Project Deliverable Brief (what students must build to earn verification)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <div className="flex gap-3">
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              {editingId ? (lang === 'ar' ? 'حفظ التعديلات' : 'Save Changes') : (lang === 'ar' ? 'نشر الورشة' : 'Publish Workshop')}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        </form>
      )}

      {/* Workshop Selector + Performance Strip */}
      {selectedWorkshop && (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 md:flex-row md:items-center md:justify-between dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'الورشة المحددة:' : 'Active Workshop:'}
              </label>
              <select
                value={selectedWorkshop.id}
                onChange={(e) => setSelectedId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {managedWorkshops.map((w) => (
                  <option key={w.id} value={w.id}>
                    {lang === 'ar' ? w.title_ar : w.title} ({w.date_iso})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => openEditWorkshop(selectedWorkshop)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {lang === 'ar' ? 'تعديل' : 'Edit'}
              </button>
            </div>

            <div className="flex items-center gap-6 text-xs">
              <div>
                <p className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {selectedWorkshop.registered_count}/{selectedWorkshop.capacity}
                </p>
                <p className="text-slate-500">{lang === 'ar' ? 'مسجلون' : 'Registered'}</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {selectedWorkshop.waitlisted_count}
                </p>
                <p className="text-slate-500">{lang === 'ar' ? 'انتظار' : 'Waitlist'}</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {selectedWorkshop.attended_count}
                </p>
                <p className="text-slate-500">{lang === 'ar' ? 'حضور' : 'Attended'}</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {selectedWorkshop.avg_rating ?? '—'}
                </p>
                <p className="text-slate-500">{lang === 'ar' ? 'التقييم' : 'Rating'}</p>
              </div>
            </div>
          </div>

          {/* Sub-navigation tabs */}
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
            {[
              { id: 'evaluate', label: t(lang, 'evaluateTab'), icon: ClipboardCheck },
              { id: 'roster', label: t(lang, 'rosterTab'), icon: Users },
              { id: 'materials', label: t(lang, 'materialsTab'), icon: FileUp },
              { id: 'qr', label: t(lang, 'qrTab'), icon: QrCode },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                    activeTab === tab.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {loadingRoster ? (
            <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900" />
          ) : (
            <>
              {/* Tab 1: Practical Evaluations & Certificate Issuance */}
              {activeTab === 'evaluate' && (
                <div className="space-y-4">
                  {rosterSubs.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                      {lang === 'ar'
                        ? 'لم يسلم أي طالب مشروعه العملي لهذه الورشة بعد.'
                        : 'No student practical submissions for this workshop yet.'}
                    </div>
                  ) : (
                    rosterSubs.map((sub) => {
                      const cert = rosterCerts.find((c) => c.student_id === sub.student_id);
                      return (
                        <div
                          key={sub.id}
                          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {lang === 'ar' ? sub.student_name_ar : sub.student_name} · {sub.college} · {sub.major}
                              </p>
                              <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                                {sub.title}
                              </h4>
                            </div>
                            <span
                              className={`font-mono text-xs font-semibold ${
                                sub.status === 'verified'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : sub.status === 'revision_requested'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-blue-600 dark:text-blue-400'
                              }`}
                            >
                              {sub.status.toUpperCase()}
                            </span>
                          </div>

                          <p className="text-sm text-slate-600 dark:text-slate-300">{sub.summary}</p>
                          <div className="flex flex-wrap gap-4 text-xs">
                            {sub.repo_or_demo_url && (
                              <a
                                href={sub.repo_or_demo_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                              >
                                {sub.repo_or_demo_url}
                              </a>
                            )}
                            {sub.attachment_name && (
                              <a
                                href={`/api/submissions/${sub.id}/attachment`}
                                className="font-medium text-slate-700 underline dark:text-slate-300"
                              >
                                {sub.attachment_name}
                              </a>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 md:grid-cols-12 dark:border-slate-800">
                            <div className="md:col-span-2">
                              <label className="block text-xs text-slate-500">
                                {lang === 'ar' ? 'الدرجة /100' : 'Score (0-100)'}
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={evalScore[sub.id] ?? 90}
                                onChange={(e) =>
                                  setEvalScore((p) => ({ ...p, [sub.id]: Number(e.target.value) }))
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
                              />
                            </div>
                            <div className="md:col-span-5">
                              <label className="block text-xs text-slate-500">
                                {lang === 'ar' ? 'المهارات الموثقة' : 'Verified Skills (comma-separated)'}
                              </label>
                              <input
                                type="text"
                                value={evalSkills[sub.id] ?? ''}
                                onChange={(e) =>
                                  setEvalSkills((p) => ({ ...p, [sub.id]: e.target.value }))
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                              />
                            </div>
                            <div className="md:col-span-5">
                              <label className="block text-xs text-slate-500">
                                {lang === 'ar' ? 'ملاحظات التقييم' : 'Evaluator Feedback'}
                              </label>
                              <input
                                type="text"
                                value={evalFeedback[sub.id] ?? ''}
                                onChange={(e) =>
                                  setEvalFeedback((p) => ({ ...p, [sub.id]: e.target.value }))
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => void handleEvaluate(sub.id, 'verified')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {lang === 'ar' ? 'اعتماد وتوثيق المهارات' : 'Verify Skills'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleEvaluate(sub.id, 'revision_requested')}
                                className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                {lang === 'ar' ? 'طلب تعديل' : 'Request Revision'}
                              </button>
                            </div>

                            {sub.status === 'verified' && (
                              <div>
                                {cert ? (
                                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                    <Award className="h-4 w-4" />
                                    {cert.certificate_code}
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => void handleIssueCert(selectedWorkshop.id, sub.student_id)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                                  >
                                    <Award className="h-3.5 w-3.5" />
                                    {t(lang, 'issueCertBtn')}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* Tab 2: Attendance & Waitlist Roster */}
              {activeTab === 'roster' && (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <table className="w-full text-start text-sm">
                    <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3 text-start font-medium">{lang === 'ar' ? 'الطالب' : 'Student'}</th>
                        <th className="px-4 py-3 text-start font-medium">{lang === 'ar' ? 'الكلية' : 'College'}</th>
                        <th className="px-4 py-3 text-start font-medium">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                        <th className="px-4 py-3 text-start font-medium">{lang === 'ar' ? 'الحضور' : 'Attendance'}</th>
                        <th className="px-4 py-3 text-end font-medium">{lang === 'ar' ? 'إجراء' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {rosterRegs.map((reg) => (
                        <tr key={reg.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {lang === 'ar' ? reg.student_name_ar : reg.student_name}
                            </p>
                            <p className="font-mono text-xs text-slate-500">{reg.student_email}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                            {reg.college} · {reg.major}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs">{reg.status}</td>
                          <td className="px-4 py-3 text-xs">
                            {reg.attended ? (
                              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                {lang === 'ar' ? 'حاضر' : 'Checked In'}
                              </span>
                            ) : (
                              <span className="text-slate-400">{lang === 'ar' ? 'لم يحضر' : 'Pending'}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-end">
                            {reg.status === 'waitlisted' ? (
                              <button
                                type="button"
                                onClick={() => void handlePromoteWaitlist(reg)}
                                className="rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700"
                              >
                                {lang === 'ar' ? 'تأكيد المقعد' : 'Confirm Seat'}
                              </button>
                            ) : reg.status === 'registered' ? (
                              <button
                                type="button"
                                onClick={() => void handleAttendanceToggle(reg)}
                                className="rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                              >
                                {reg.attended
                                  ? lang === 'ar'
                                    ? 'إلغاء الحضور'
                                    : 'Undo Check-In'
                                  : lang === 'ar'
                                    ? 'تسجيل حضور'
                                    : 'Mark Present'}
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab 3: Materials Upload */}
              {activeTab === 'materials' && (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  <form
                    onSubmit={handleUploadMaterial}
                    className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'ar' ? 'رفع مادة تعليمية أو دليل عملي' : 'Upload Workshop Material'}
                    </h4>
                    <input
                      type="text"
                      required
                      value={matTitle}
                      onChange={(e) => setMatTitle(e.target.value)}
                      placeholder={lang === 'ar' ? 'عنوان الملف (مثال: دليل المختبر)' : 'Material Title (e.g., Lab Workbook PDF)'}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                    <input
                      type="file"
                      required
                      onChange={(e) => setMatFile(e.target.files?.[0] || null)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      {lang === 'ar' ? 'رفع الملف' : 'Upload File'}
                    </button>
                  </form>

                  <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'ar' ? 'الملفات المتاحة حالياً' : 'Published Materials'}
                    </h4>
                    {selectedWorkshop.materials.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                      >
                        <div>
                          <p className="font-medium text-slate-900 dark:text-slate-100">{m.title}</p>
                          <p className="font-mono text-slate-500">{m.file_name}</p>
                        </div>
                        <a
                          href={`/api/materials/${m.id}/download`}
                          className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                        >
                          {lang === 'ar' ? 'تحميل' : 'Download'}
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 4: Session QR Code */}
              {activeTab === 'qr' && qrInfo && (
                <div className="flex flex-col items-center gap-4 rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                  <img
                    src={qrInfo.qrDataUrl}
                    alt="Workshop Attendance QR Code"
                    className="h-56 w-56 rounded-xl border border-slate-200 bg-white p-3"
                  />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'ar' ? 'اعرض هذا الرمز للطلاب عند مدخل القاعة' : 'Display this QR code in the workshop hall'}
                    </p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'ar' ? 'الرمز المباشر:' : 'Direct Session Code:'}{' '}
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{qrInfo.qr_secret}</span>
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
