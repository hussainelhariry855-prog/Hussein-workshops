import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface StudentRecommendationInput {
  language: 'en' | 'ar';
  student: {
    name: string;
    university: string;
    college: string;
    major: string;
    careerGoal: string;
    interests: string[];
    verifiedSkills: Array<{ skill: string; level: string; score: number }>;
    completedWorkshopIds: string[];
  };
  workshops: Array<{
    id: string;
    title: string;
    category: string;
    level: string;
    college: string;
    skills: string[];
    date_iso: string;
  }>;
  opportunities: Array<{
    id: string;
    company_name: string;
    type: string;
    title: string;
    required_skills: string[];
  }>;
}

export interface StudentRecommendationResult {
  summary: string;
  recommendedWorkshops: Array<{
    workshopId: string;
    matchScore: number;
    rationale: string;
  }>;
  missingSkills: Array<{
    skill: string;
    priority: 'High' | 'Medium';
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

export async function generateStudentRecommendations(
  input: StudentRecommendationInput
): Promise<StudentRecommendationResult> {
  const ai = createGeminiClient();
  const langLabel = input.language === 'ar' ? 'Arabic (Modern Standard Arabic suitable for university students)' : 'English';

  const prompt = `Analyze this university student's academic profile, verified practical skills (NOT mere attendance), career goal, available campus workshops, and Egyptian industry opportunities.
Respond in ${langLabel}. Keep every workshopId and opportunityId strictly matching the provided IDs.

Student Profile:
${JSON.stringify(input.student)}

Available Workshops:
${JSON.stringify(input.workshops)}

Industry Opportunities:
${JSON.stringify(input.opportunities)}
`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are a university academic & career advisor for Egyptian universities aligned with Egypt Vision 2030. Return concise, practical, evidence-based recommendations grounded strictly in the provided workshop IDs and opportunity IDs.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: {
            type: Type.STRING,
            description: '2-sentence personalized career alignment summary.',
          },
          recommendedWorkshops: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                workshopId: { type: Type.STRING },
                matchScore: { type: Type.INTEGER },
                rationale: { type: Type.STRING },
              },
              required: ['workshopId', 'matchScore', 'rationale'],
            },
          },
          missingSkills: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                skill: { type: Type.STRING },
                priority: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ['skill', 'priority', 'reason'],
            },
          },
          learningPath: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                phase: { type: Type.STRING },
                focus: { type: Type.STRING },
                targetSkills: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                actionItem: { type: Type.STRING },
              },
              required: ['phase', 'focus', 'targetSkills', 'actionItem'],
            },
          },
          matchedOpportunities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                opportunityId: { type: Type.STRING },
                readinessNote: { type: Type.STRING },
              },
              required: ['opportunityId', 'readinessNote'],
            },
          },
        },
        required: [
          'summary',
          'recommendedWorkshops',
          'missingSkills',
          'learningPath',
          'matchedOpportunities',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  return JSON.parse(rawText) as StudentRecommendationResult;
}

export interface AdminCurriculumInput {
  language: 'en' | 'ar';
  collegeSkillSummary: Array<{
    college: string;
    studentCount: number;
    verifiedSkills: string[];
    missingHighDemandSkills: string[];
  }>;
  industryDemands: string[];
  existingWorkshopTitles: string[];
}

export interface AdminCurriculumResult {
  executiveSummary: string;
  futureWorkshops: Array<{
    title: string;
    targetCollege: string;
    skillsCovered: string[];
    industryAlignment: string;
    recommendedLevel: string;
  }>;
}

export async function generateAdminCurriculumRecommendations(
  input: AdminCurriculumInput
): Promise<AdminCurriculumResult> {
  const ai = createGeminiClient();
  const langLabel = input.language === 'ar' ? 'Arabic' : 'English';

  const prompt = `As a higher-education curriculum strategist for Egyptian universities, analyze cross-college verified skills vs. industry skill requirements and recommend 3 high-impact new workshops to launch next semester.
Respond in ${langLabel}.

College Skill Summary:
${JSON.stringify(input.collegeSkillSummary)}

Industry Demanded Skills:
${JSON.stringify(input.industryDemands)}

Existing Workshops:
${JSON.stringify(input.existingWorkshopTitles)}
`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'Provide strategic, actionable workshop recommendations tailored to Egyptian universities and Vision 2030 digital transformation goals.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          executiveSummary: { type: Type.STRING },
          futureWorkshops: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                targetCollege: { type: Type.STRING },
                skillsCovered: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                industryAlignment: { type: Type.STRING },
                recommendedLevel: { type: Type.STRING },
              },
              required: [
                'title',
                'targetCollege',
                'skillsCovered',
                'industryAlignment',
                'recommendedLevel',
              ],
            },
          },
        },
        required: ['executiveSummary', 'futureWorkshops'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  return JSON.parse(rawText) as AdminCurriculumResult;
}
