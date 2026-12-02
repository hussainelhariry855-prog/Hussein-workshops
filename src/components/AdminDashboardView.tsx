import React, { useEffect, useState } from 'react';
import { Sparkles, Star } from 'lucide-react';
import { apiRequest } from '../api';
import { t } from '../i18n';
import { AdminAnalytics, Language, UserRole } from '../types';

interface AdminDashboardViewProps {
  token: string;
  lang: Language;
}

interface CurriculumForecast {
  executiveSummary: string;
  futureWorkshops: Array<{
    title: string;
    targetCollege: string;
    skillsCovered: string[];
    industryAlignment: string;
    recommendedLevel: string;
  }>;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({ token, lang }) => {
  const [data, setData] = useState<AdminAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [forecast, setForecast] = useState<CurriculumForecast | null>(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);

  const loadAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AdminAnalytics>('/api/admin/analytics', { token });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics();
  }, [token]);

  const handleRunCurriculumAi = async () => {
    setForecastLoading(true);
    setForecastError(null);
    try {
      const res = await apiRequest<{ curriculum: CurriculumForecast }>('/api/admin/ai-curriculum', {
        method: 'POST',
        token,
        body: { language: lang },
      });
      setForecast(res.curriculum);
    } catch (err) {
      setForecastError(err instanceof Error ? err.message : 'Failed to run curriculum forecast.');
    } finally {
      setForecastLoading(false);
    }
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    try {
      await apiRequest(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        token,
        body: { role },
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((u) => (u.id === userId ? { ...u, role } : u)),
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Role update failed.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
        {error || 'Analytics unavailable.'}
      </div>
    );
  }

  const maxCatEnroll = Math.max(1, ...data.categories.map((c) => c.enrollment_count));
  const maxSkillCount = Math.max(1, ...data.popularSkills.map((s) => s.count));

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {t(lang, 'adminTitle')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t(lang, 'adminSub')}</p>
        </div>
        <button
          type="button"
          disabled={forecastLoading}
          onClick={handleRunCurriculumAi}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-700"
        >
          <Sparkles className="h-4 w-4" />
          {forecastLoading
            ? lang === 'ar'
              ? 'جاري التحليل...'
              : 'Analyzing College Gaps...'
            : t(lang, 'runCurriculumAiBtn')}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-3 lg:grid-cols-6 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 rtl:sm:divide-x-reverse">
        {[
          { label: lang === 'ar' ? 'إجمالي المستخدمين' : 'Total Users', val: data.summary.totalUsers },
          { label: lang === 'ar' ? 'الطلاب' : 'Students', val: data.summary.totalStudents },
          { label: lang === 'ar' ? 'الورش' : 'Workshops', val: data.summary.totalWorkshops },
          { label: lang === 'ar' ? 'نسبة الحضور' : 'Attendance Rate', val: `${data.summary.attendanceRate}%` },
          { label: lang === 'ar' ? 'معدل الإنجاز العملي' : 'Skill Verification', val: `${data.summary.completionRate}%` },
          { label: lang === 'ar' ? 'متوسط التقييم' : 'Avg Rating', val: `${data.summary.avgRating}/5` },
        ].map((kpi) => (
          <div key={kpi.label} className="p-5">
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {kpi.val}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
          </div>
        ))}
      </div>

      {/* AI Curriculum Recommendations */}
      {forecastError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          {forecastError}
        </div>
      )}

      {forecast && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar'
              ? 'توصيات الذكاء الاصطناعي لورش الفصل القادم'
              : 'AI Recommendations for Next-Semester Workshops'}
          </h3>
          <p className="text-sm text-slate-700 dark:text-slate-300">{forecast.executiveSummary}</p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {forecast.futureWorkshops.map((fw, idx) => (
              <div
                key={`${fw.title}-${idx}`}
                className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
              >
                <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                  {fw.targetCollege} · {fw.recommendedLevel}
                </p>
                <h4 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {fw.title}
                </h4>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{fw.industryAlignment}</p>
                <p className="mt-2 font-mono text-xs text-slate-500">{fw.skillsCovered.join(' · ')}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Charts Row: Category Enrollment + Popular Verified Skills */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar' ? 'الإقبال حسب مجال الورشة' : 'Enrollments by Workshop Category'}
          </h3>
          <div className="space-y-3">
            {data.categories.map((cat) => (
              <div key={cat.category} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{cat.category}</span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {cat.enrollment_count} {lang === 'ar' ? 'تسجيل' : 'enrollments'} · {cat.workshop_count}{' '}
                    {lang === 'ar' ? 'ورش' : 'workshops'}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-blue-600 dark:bg-blue-500"
                    style={{ width: `${Math.round((cat.enrollment_count / maxCatEnroll) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar' ? 'المهارات العملية الأكثر توثيقاً' : 'Most Verified Practical Skills'}
          </h3>
          <div className="space-y-3">
            {data.popularSkills.map((sk) => (
              <div key={sk.skill} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{sk.skill}</span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {sk.count} {lang === 'ar' ? 'طلاب موثقين' : 'verified students'}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                    style={{ width: `${Math.round((sk.count / maxSkillCount) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Cross-College Missing Skills Matrix */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar'
              ? 'خريطة المهارات المفقودة مقارنة بمتطلبات الصناعة حسب الكلية'
              : 'Cross-College Skill Gap Matrix vs. Industry Demand'}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-6 py-3 text-start font-medium">{lang === 'ar' ? 'الكلية' : 'College'}</th>
                <th className="px-6 py-3 text-start font-medium">{lang === 'ar' ? 'الطلاب' : 'Students'}</th>
                <th className="px-6 py-3 text-start font-medium">
                  {lang === 'ar' ? 'المهارات الموثقة حالياً' : 'Verified Skills'}
                </th>
                <th className="px-6 py-3 text-start font-medium">
                  {lang === 'ar' ? 'مهارات سوق عمل مفقودة' : 'Missing High-Demand Skills'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.collegeSkillSummary.map((c) => (
                <tr key={c.college}>
                  <td className="px-6 py-3 font-medium text-slate-900 dark:text-slate-100">{c.college}</td>
                  <td className="px-6 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {c.studentCount}
                  </td>
                  <td className="px-6 py-3 text-xs text-emerald-700 dark:text-emerald-400">
                    {c.verifiedSkills.length > 0 ? c.verifiedSkills.join(' · ') : '—'}
                  </td>
                  <td className="px-6 py-3 text-xs text-amber-700 dark:text-amber-400">
                    {c.missingHighDemandSkills.slice(0, 6).join(' · ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Feedback & User Role Management */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar' ? 'أحدث آراء الطلاب' : 'Recent Workshop Feedback'}
          </h3>
          <div className="space-y-3">
            {data.recentFeedback.map((fb) => (
              <div key={fb.id} className="border-b border-slate-100 pb-3 last:border-b-0 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>{fb.workshop_title}</span>
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-600 dark:text-amber-400">
                    <Star className="h-3 w-3 fill-current" />
                    {fb.rating}/5
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{fb.comment}</p>
                <p className="mt-0.5 text-xs text-slate-400">{fb.student_name}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'ar' ? 'إدارة الحسابات والصلاحيات' : 'Platform Users & Role Control'}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-start font-medium">{lang === 'ar' ? 'الاسم' : 'User'}</th>
                  <th className="px-4 py-3 text-start font-medium">{lang === 'ar' ? 'الجامعة' : 'University'}</th>
                  <th className="px-4 py-3 text-end font-medium">{lang === 'ar' ? 'الدور' : 'Role'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {lang === 'ar' ? u.name_ar : u.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                      {u.university} · {u.college}
                    </td>
                    <td className="px-4 py-2.5 text-end">
                      <select
                        value={u.role}
                        onChange={(e) => void handleRoleChange(u.id, e.target.value as UserRole)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                      >
                        <option value="student">student</option>
                        <option value="organizer">organizer</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
