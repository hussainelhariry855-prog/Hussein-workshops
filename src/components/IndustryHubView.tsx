import React, { useEffect, useMemo, useState } from 'react';
import { Briefcase, Building2, CheckCircle2, Plus, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api';
import { t } from '../i18n';
import { IndustryOpportunity, Language, TalentSummary, UserProfile } from '../types';

interface IndustryHubViewProps {
  user: UserProfile | null;
  token: string | null;
  lang: Language;
  onRequireAuth: () => void;
  onViewStudentPassport: (studentId: string) => void;
}

export const IndustryHubView: React.FC<IndustryHubViewProps> = ({
  user,
  token,
  lang,
  onRequireAuth,
  onViewStudentPassport,
}) => {
  const [opportunities, setOpportunities] = useState<IndustryOpportunity[]>([]);
  const [talent, setTalent] = useState<TalentSummary[]>([]);
  const [typeFilter, setTypeFilter] = useState<'all' | 'internship' | 'challenge' | 'workshop_request'>('all');
  const [skillSearch, setSkillSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [showPostForm, setShowPostForm] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [oppType, setOppType] = useState<'internship' | 'challenge' | 'workshop_request'>('challenge');
  const [oppTitle, setOppTitle] = useState('');
  const [oppTitleAr, setOppTitleAr] = useState('');
  const [oppDesc, setOppDesc] = useState('');
  const [oppSkills, setOppSkills] = useState('');
  const [oppLocation, setOppLocation] = useState('Cairo / Hybrid');
  const [oppDeadline, setOppDeadline] = useState('2027-02-15');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [oppRes, talentRes] = await Promise.all([
        apiRequest<{ opportunities: IndustryOpportunity[] }>('/api/industry/opportunities', { token }),
        apiRequest<{ talent: TalentSummary[] }>('/api/industry/talent', { token }),
      ]);
      setOpportunities(oppRes.opportunities);
      setTalent(talentRes.talent);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [token]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      onRequireAuth();
      return;
    }
    try {
      await apiRequest('/api/industry/opportunities', {
        method: 'POST',
        token,
        body: {
          company_name: companyName,
          type: oppType,
          title: oppTitle,
          title_ar: oppTitleAr || oppTitle,
          description: oppDesc,
          required_skills: oppSkills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          location: oppLocation,
          deadline_iso: oppDeadline,
        },
      });
      setShowPostForm(false);
      setCompanyName('');
      setOppTitle('');
      setOppTitleAr('');
      setOppDesc('');
      setOppSkills('');
      setFeedback(lang === 'ar' ? 'تم نشر الفرصة الصناعية بنجاح.' : 'Opportunity published to Industry Hub.');
      void loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Publish failed.');
    }
  };

  const handleApply = async (oppId: string) => {
    if (!token) {
      onRequireAuth();
      return;
    }
    try {
      await apiRequest(`/api/industry/opportunities/${oppId}/apply`, {
        method: 'POST',
        token,
        body: { note: 'Shared verified Skill Passport portfolio.' },
      });
      setFeedback(
        lang === 'ar'
          ? 'تم إرسال طلبك ومشاركة جواز مهاراتك الموثق.'
          : 'Application submitted with your verified Skill Passport.'
      );
      void loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Application failed.');
    }
  };

  const filteredOpps = useMemo(
    () => opportunities.filter((o) => (typeFilter === 'all' ? true : o.type === typeFilter)),
    [opportunities, typeFilter]
  );

  const filteredTalent = useMemo(() => {
    if (!skillSearch.trim()) return talent;
    const q = skillSearch.toLowerCase();
    return talent.filter(
      (st) =>
        st.name.toLowerCase().includes(q) ||
        st.major.toLowerCase().includes(q) ||
        st.verifiedSkills.some((sk) => sk.skill.toLowerCase().includes(q))
    );
  }, [talent, skillSearch]);

  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {t(lang, 'industryTitle')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t(lang, 'industrySub')}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!user) {
              onRequireAuth();
            } else {
              setShowPostForm((v) => !v);
            }
          }}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          {t(lang, 'postOppBtn')}
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {showPostForm && (
        <form
          onSubmit={handlePublish}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'ar'
              ? 'نشر تحدٍ هندسي أو تدريب أو مقترح ورشة'
              : 'Publish Industry Challenge, Internship, or Workshop Request'}
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Company Name (e.g., Valeo Egypt)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <select
              value={oppType}
              onChange={(e) =>
                setOppType(e.target.value as 'internship' | 'challenge' | 'workshop_request')
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="internship">Internship / Training</option>
              <option value="challenge">Real-World Engineering Challenge</option>
              <option value="workshop_request">Suggested Workshop Topic</option>
            </select>
            <input
              type="text"
              value={oppLocation}
              onChange={(e) => setOppLocation(e.target.value)}
              placeholder="Location"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              required
              value={oppTitle}
              onChange={(e) => setOppTitle(e.target.value)}
              placeholder="Title (English)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              value={oppTitleAr}
              onChange={(e) => setOppTitleAr(e.target.value)}
              placeholder="العنوان (بالعربية)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="date"
              value={oppDeadline}
              onChange={(e) => setOppDeadline(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <input
            type="text"
            required
            value={oppSkills}
            onChange={(e) => setOppSkills(e.target.value)}
            placeholder="Requested Verified Skills (comma-separated, e.g., STM32, FreeRTOS, Edge AI)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <textarea
            required
            rows={2}
            value={oppDesc}
            onChange={(e) => setOppDesc(e.target.value)}
            placeholder="Scope, problem statement, and expected outcomes"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            {lang === 'ar' ? 'نشر الآن' : 'Publish'}
          </button>
        </form>
      )}

      {/* Opportunities Filter & Grid */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 sm:w-fit dark:bg-slate-800">
          {[
            { id: 'all', en: 'All Opportunities', ar: 'جميع الفرص' },
            { id: 'internship', en: 'Internships', ar: 'التدريب المهني' },
            { id: 'challenge', en: 'Challenges', ar: 'التحديات' },
            { id: 'workshop_request', en: 'Topic Proposals', ar: 'مقترحات الورش' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id as typeof typeFilter)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                typeFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {lang === 'ar' ? tab.ar : tab.en}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900" />
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredOpps.map((opp) => (
              <article
                key={opp.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                      <Building2 className="h-3.5 w-3.5" />
                      {opp.company_name} · {opp.type.replace('_', ' ')}
                    </span>
                    {opp.match_percent !== null && (
                      <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                        {opp.match_percent}% {lang === 'ar' ? 'توافق' : 'skill match'}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'ar' ? opp.title_ar : opp.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{opp.description}</p>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'ar' ? 'المهارات المطلوبة: ' : 'Required Skills: '}
                    {opp.required_skills.join(' · ')}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {opp.location} · {opp.deadline_iso}
                  </span>
                  {opp.my_application ? (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t(lang, 'appliedLabel')} ({opp.my_application.status})
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleApply(opp.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                    >
                      <Briefcase className="h-3.5 w-3.5" />
                      {t(lang, 'applyOppBtn')}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Consented Verified Student Portfolios Discovery */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t(lang, 'discoverTalentHeading')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'يظهر فقط الطلاب الذين وافقوا على مشاركة جواز مهاراتهم مع الشركات.'
                : 'Displays only students who opted in to share their verified practical portfolios.'}
            </p>
          </div>
          <input
            type="search"
            value={skillSearch}
            onChange={(e) => setSkillSearch(e.target.value)}
            placeholder={lang === 'ar' ? 'تصفية حسب المهارة أو التخصص...' : 'Filter talent by verified skill or major...'}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:max-w-xs dark:border-slate-700 dark:bg-slate-900"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {filteredTalent.map((st) => (
            <div
              key={st.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {st.university} · {st.major}
                </p>
                <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {lang === 'ar' ? st.name_ar : st.name}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">{st.career_goal}</p>
                <div className="pt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {st.verifiedSkills.length > 0 ? (
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      {st.verifiedSkills.map((s) => s.skill).join(' · ')}
                    </span>
                  ) : (
                    <span className="text-slate-400">
                      {lang === 'ar' ? 'قيد استكمال أول مشروع' : 'Enrolled in active labs'}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <span className="font-mono text-slate-500">
                  {st.projectCount} {lang === 'ar' ? 'مشاريع' : 'projects'} · {st.certificateCount}{' '}
                  {lang === 'ar' ? 'شهادات' : 'certs'}
                </span>
                <button
                  type="button"
                  onClick={() => onViewStudentPassport(st.id)}
                  className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  {t(lang, 'viewPassportBtn')}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
