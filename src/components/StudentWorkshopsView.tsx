import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Compass,
  Cpu,
  QrCode,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { apiRequest } from '../api';
import { t } from '../i18n';
import { AIRecommendations, Language, UserProfile, Workshop } from '../types';

interface StudentWorkshopsViewProps {
  workshops: Workshop[];
  user: UserProfile | null;
  token: string | null;
  lang: Language;
  onSelectWorkshop: (ws: Workshop) => void;
  onOpenQrScanner: () => void;
  onOpenPassport: () => void;
  onRequireAuth: () => void;
  onNavigateIndustry: () => void;
}

export const StudentWorkshopsView: React.FC<StudentWorkshopsViewProps> = ({
  workshops,
  user,
  token,
  lang,
  onSelectWorkshop,
  onOpenQrScanner,
  onOpenPassport,
  onRequireAuth,
  onNavigateIndustry,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [collegeFilter, setCollegeFilter] = useState('all');
  const [skillFilter, setSkillFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [scopeTab, setScopeTab] = useState<'all' | 'mine' | 'completed'>('all');

  const [aiData, setAiData] = useState<AIRecommendations | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const categories = useMemo(
    () => Array.from(new Set(workshops.map((w) => w.category))),
    [workshops]
  );
  const colleges = useMemo(
    () => Array.from(new Set(workshops.map((w) => w.college))),
    [workshops]
  );
  const allSkills = useMemo(
    () => Array.from(new Set(workshops.flatMap((w) => w.skills))).sort(),
    [workshops]
  );

  const filtered = useMemo(() => {
    return workshops.filter((w) => {
      if (scopeTab === 'mine' && (!w.my_registration || w.my_registration.status === 'cancelled')) {
        return false;
      }
      if (scopeTab === 'completed' && !w.my_certificate && !w.my_registration?.attended) {
        return false;
      }
      if (categoryFilter !== 'all' && w.category !== categoryFilter) return false;
      if (levelFilter !== 'all' && w.level !== levelFilter) return false;
      if (collegeFilter !== 'all' && w.college !== collegeFilter) return false;
      if (skillFilter !== 'all' && !w.skills.includes(skillFilter)) return false;
      if (dateFilter && w.date_iso !== dateFilter) return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = [
          w.title,
          w.title_ar,
          w.description,
          w.instructor_name,
          w.category,
          w.college,
          ...w.skills,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [workshops, scopeTab, categoryFilter, levelFilter, collegeFilter, skillFilter, dateFilter, search]);

  const handleGenerateAi = async () => {
    if (!token) {
      onRequireAuth();
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiRequest<{ recommendations: AIRecommendations }>('/api/ai/recommendations', {
        method: 'POST',
        token,
        body: { language: lang },
      });
      setAiData(res.recommendations);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to fetch AI recommendations.');
    } finally {
      setAiLoading(false);
    }
  };

  const myRegisteredCount = workshops.filter(
    (w) => w.my_registration && w.my_registration.status === 'registered'
  ).length;
  const myCertificatesCount = workshops.filter((w) => Boolean(w.my_certificate)).length;

  return (
    <div className="space-y-10">
      {/* Editorial Hero Split */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
          <div className="flex flex-col justify-between p-8 lg:col-span-7 lg:p-10">
            <div className="space-y-4">
              <p className="text-xs font-medium tracking-wide text-blue-600 dark:text-blue-400">
                {t(lang, 'heroKicker')}
              </p>
              <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-100">
                {t(lang, 'heroTitle')}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
                {t(lang, 'heroSubtitle')}
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href="#workshop-catalog"
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700"
              >
                {t(lang, 'exploreCta')}
              </a>
              {user ? (
                <button
                  type="button"
                  onClick={onOpenPassport}
                  className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  {t(lang, 'passportCta')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  {t(lang, 'signIn')}
                </button>
              )}
              {user && (
                <button
                  type="button"
                  onClick={onOpenQrScanner}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <QrCode className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  {t(lang, 'scanQrBtn')}
                </button>
              )}
            </div>
          </div>

          <div className="relative min-h-[260px] lg:col-span-5">
            <img
              src="/src/assets/images/hero_university_workshop_1796241549901.jpg"
              alt="University students collaborating in innovation workshop"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        {/* 4-column metric strip directly below hero */}
        <div className="grid grid-cols-2 divide-y divide-slate-200 border-t border-slate-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-slate-800 dark:border-slate-800 rtl:sm:divide-x-reverse">
          <div className="px-6 py-4">
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {workshops.length}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'ورش نشطة حالياً' : 'Active Campus Workshops'}
            </p>
          </div>
          <div className="px-6 py-4">
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {user ? myRegisteredCount : '180+'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user
                ? lang === 'ar'
                  ? 'ورش مسجل بها'
                  : 'Your Registered Seats'
                : t(lang, 'statVerified')}
            </p>
          </div>
          <div className="px-6 py-4">
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {user ? myCertificatesCount : '4'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user
                ? lang === 'ar'
                  ? 'شهادات عملية مكتسبة'
                  : 'Earned Certificates'
                : t(lang, 'statPartners')}
            </p>
          </div>
          <div className="px-6 py-4">
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              6
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t(lang, 'statCampuses')}</p>
          </div>
        </div>
      </section>

      {/* AI Career & Skill Path Advisor */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Compass className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {t(lang, 'aiAdvisorTitle')}
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">{t(lang, 'aiAdvisorSub')}</p>
            {user && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {user.major} · {user.college} · {lang === 'ar' ? 'الهدف:' : 'Goal:'}{' '}
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {user.career_goal || user.major}
                </span>
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={aiLoading}
            onClick={handleGenerateAi}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            <Sparkles className="h-4 w-4" />
            {aiLoading ? t(lang, 'generatingAi') : t(lang, 'generateAiBtn')}
          </button>
        </div>

        {aiError && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {aiError}
          </div>
        )}

        {aiData && (
          <div className="mt-6 space-y-6 border-t border-slate-200 pt-6 dark:border-slate-800">
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">{aiData.summary}</p>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Recommended Workshops */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? 'الورش المرشحة لك' : 'Recommended Workshops'}
                </h3>
                <div className="space-y-2.5">
                  {aiData.recommendedWorkshops.map((rec) => {
                    const ws = workshops.find((w) => w.id === rec.workshopId);
                    return (
                      <button
                        key={rec.workshopId}
                        type="button"
                        onClick={() => ws && onSelectWorkshop(ws)}
                        className="w-full rounded-lg border border-slate-200 p-3 text-start transition-colors hover:border-blue-500 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-blue-500 dark:hover:bg-slate-800/60"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {ws ? (lang === 'ar' ? ws.title_ar : ws.title) : rec.workshopId}
                          </span>
                          <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                            {rec.matchScore}%
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{rec.rationale}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Missing Skills */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? 'المهارات المفقودة لسوق العمل' : 'Identified Skill Gaps'}
                </h3>
                <div className="space-y-2.5">
                  {aiData.missingSkills.map((ms, idx) => (
                    <div
                      key={`${ms.skill}-${idx}`}
                      className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{ms.skill}</span>
                        <span className="font-mono text-amber-600 dark:text-amber-400">{ms.priority}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{ms.reason}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Learning Path & Industry Matches */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {lang === 'ar' ? 'خطة التعلم والتدريب الصناعي' : 'Personalized Learning Path'}
                </h3>
                <div className="space-y-2.5">
                  {aiData.learningPath.map((step, idx) => (
                    <div
                      key={`${step.phase}-${idx}`}
                      className="rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {step.phase} · {step.focus}
                      </p>
                      <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">{step.actionItem}</p>
                      <p className="mt-1 font-mono text-xs text-slate-500">
                        {step.targetSkills.join(' · ')}
                      </p>
                    </div>
                  ))}
                  {aiData.matchedOpportunities.length > 0 && (
                    <button
                      type="button"
                      onClick={onNavigateIndustry}
                      className="w-full rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-start text-xs text-emerald-900 hover:bg-emerald-100/60 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
                    >
                      <span className="font-semibold">
                        {lang === 'ar' ? 'فرصة صناعية مقترحة: ' : 'Matched Industry Opportunity: '}
                      </span>
                      {aiData.matchedOpportunities[0].readinessNote}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Catalog Filter & Search Bar */}
      <section id="workshop-catalog" className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setScopeTab('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                scopeTab === 'all'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {lang === 'ar' ? 'جميع الورش' : 'All Workshops'}
            </button>
            {user && (
              <>
                <button
                  type="button"
                  onClick={() => setScopeTab('mine')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    scopeTab === 'mine'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {lang === 'ar' ? 'تسجيلاتي' : 'My Registrations'}
                </button>
                <button
                  type="button"
                  onClick={() => setScopeTab('completed')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    scopeTab === 'completed'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {lang === 'ar' ? 'المكتملة والشهادات' : 'Completed & Certificates'}
                </button>
              </>
            )}
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(lang, 'searchPlaceholder')}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 ps-9 pe-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Multi-Facet Filters */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">{t(lang, 'allCategories')}</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">{t(lang, 'allLevels')}</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>

          <select
            value={collegeFilter}
            onChange={(e) => setCollegeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">{t(lang, 'allColleges')}</option>
            {colleges.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">{lang === 'ar' ? 'كل المهارات' : 'All Skills'}</option>
            {allSkills.map((sk) => (
              <option key={sk} value={sk}>
                {sk}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter by date"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          />
        </div>

        {/* Workshop Cards Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            {lang === 'ar'
              ? 'لا توجد ورش مطابقة للفلاتر المحددة.'
              : 'No workshops match the current filters.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((ws) => {
              const title = lang === 'ar' ? ws.title_ar : ws.title;
              const desc = lang === 'ar' ? ws.description_ar : ws.description;
              const seatsLeft = Math.max(0, ws.capacity - ws.registered_count);
              const myReg = ws.my_registration;

              return (
                <article
                  key={ws.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                >
                  {/* Visual Header */}
                  <div className="relative aspect-4/3 w-full overflow-hidden border-b border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950">
                    {ws.image_url ? (
                      <img
                        src={ws.image_url}
                        alt={title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col justify-between bg-linear-to-br from-slate-100 via-slate-50 to-blue-50 p-5 dark:from-slate-900 dark:via-slate-950 dark:to-blue-950/40">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span>{ws.category}</span>
                          <Cpu className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                        </div>
                        <div>
                          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            {ws.university}
                          </p>
                          <p className="mt-1 text-base font-semibold text-slate-800 dark:text-slate-200">
                            {ws.skills.slice(0, 3).join(' · ')}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Body */}
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="truncate">
                          {ws.college} · {ws.level}
                        </span>
                        {ws.avg_rating && (
                          <span className="inline-flex shrink-0 items-center gap-1 font-mono font-semibold text-amber-600 dark:text-amber-400">
                            <Star className="h-3.5 w-3.5 fill-current" />
                            {ws.avg_rating}
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
                      <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {desc}
                      </p>

                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {ws.skills.join(' · ')}
                      </p>
                    </div>

                    <div className="mt-5 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1.5 font-mono">
                          <Calendar className="h-3.5 w-3.5" />
                          {ws.date_iso}
                        </span>
                        <span className="font-mono tabular-nums">
                          {seatsLeft > 0
                            ? `${seatsLeft} ${t(lang, 'seatsLeft')}`
                            : `${ws.waitlisted_count} ${t(lang, 'waitlistCount')}`}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-medium">
                          {ws.my_certificate ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                              <Award className="h-3.5 w-3.5" />
                              {lang === 'ar' ? 'شهادة موثقة' : 'Certified'}
                            </span>
                          ) : myReg?.attended ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {t(lang, 'attendedLabel')}
                            </span>
                          ) : myReg?.status === 'registered' ? (
                            <span className="text-blue-600 dark:text-blue-400">
                              {t(lang, 'registeredLabel')}
                            </span>
                          ) : myReg?.status === 'waitlisted' ? (
                            <span className="text-amber-600 dark:text-amber-400">
                              {t(lang, 'waitlistedLabel')}
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">{ws.instructor_name}</span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectWorkshop(ws)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          {lang === 'ar' ? 'التفاصيل' : 'Open'}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
