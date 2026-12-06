import type {
  BatchQueueItem,
  ExamQuestion,
  ExamRubric,
  GradedSubmission,
} from "../types.ts";
import {
  loadAllAttachmentBlobs,
  saveAttachmentBlobs,
  type StoredAttachmentBlob,
} from "./blobStore.ts";

const EXAMS_KEY = "markflow_exams_v1";
const SUBMISSIONS_KEY = "markflow_submissions_v1";
const ACTIVE_EXAM_KEY = "markflow_active_exam_id_v1";
const QUEUE_KEY = "markflow_queue_v1";

export const DEMO_EXAM: ExamRubric = {
  id: "exam-demo-photosynthesis",
  mode: "single",
  title: "Photosynthesis Biology Question",
  attemptLimit: null,
  question:
    "Explain the process of photosynthesis in plants, including the balanced chemical equation, its two main stages, and its ecological importance.",
  totalMarks: 10,
  modelAnswer:
    "Photosynthesis converts light energy into chemical energy (glucose) in chloroplasts. Balanced equation: 6CO2 + 6H2O -> C6H12O6 + 6O2. Light-dependent reactions occur in thylakoids (split water, release O2, make ATP & NADPH). Calvin cycle occurs in stroma (fixes CO2 using ATP & NADPH to form glucose). Releases atmospheric oxygen and sustains food webs.",
  strictness: "balanced",
  updatedAt: Date.now(),
  criteria: [
    {
      id: "crit-demo-1",
      title: "Definition & Reactants/Products",
      description:
        "Clearly defines photosynthesis and identifies sunlight, chlorophyll, CO2, water, glucose, and oxygen.",
      maxMarks: 2,
    },
    {
      id: "crit-demo-2",
      title: "Balanced Chemical Equation",
      description:
        "States 6 CO2 + 6 H2O -> C6H12O6 + 6 O2 with light/chlorophyll condition.",
      maxMarks: 2,
    },
    {
      id: "crit-demo-3",
      title: "Light-Dependent Reactions",
      description:
        "Mentions thylakoid site, photolysis of water, O2 release, and production of ATP/NADPH.",
      maxMarks: 2.5,
    },
    {
      id: "crit-demo-4",
      title: "Calvin Cycle (Light-Independent)",
      description:
        "Mentions stroma site and carbon fixation using ATP and NADPH to synthesize glucose.",
      maxMarks: 2.5,
    },
    {
      id: "crit-demo-5",
      title: "Ecological Importance",
      description:
        "Explains oxygen generation and role as primary producer in food chains.",
      maxMarks: 1,
    },
  ],
  questions: [
    {
      id: "q-demo-1",
      label: "Q1",
      question:
        "Explain the process of photosynthesis in plants, including the balanced chemical equation, its two main stages, and its ecological importance.",
      totalMarks: 10,
      modelAnswer:
        "Photosynthesis converts light energy into chemical energy (glucose) in chloroplasts. Balanced equation: 6CO2 + 6H2O -> C6H12O6 + 6O2. Light-dependent reactions occur in thylakoids (split water, release O2, make ATP & NADPH). Calvin cycle occurs in stroma (fixes CO2 using ATP & NADPH to form glucose). Releases atmospheric oxygen and sustains food webs.",
      criteria: [
        {
          id: "crit-demo-1",
          title: "Definition & Reactants/Products",
          description:
            "Clearly defines photosynthesis and identifies sunlight, chlorophyll, CO2, water, glucose, and oxygen.",
          maxMarks: 2,
        },
        {
          id: "crit-demo-2",
          title: "Balanced Chemical Equation",
          description:
            "States 6 CO2 + 6 H2O -> C6H12O6 + 6 O2 with light/chlorophyll condition.",
          maxMarks: 2,
        },
        {
          id: "crit-demo-3",
          title: "Light-Dependent Reactions",
          description:
            "Mentions thylakoid site, photolysis of water, O2 release, and production of ATP/NADPH.",
          maxMarks: 2.5,
        },
        {
          id: "crit-demo-4",
          title: "Calvin Cycle (Light-Independent)",
          description:
            "Mentions stroma site and carbon fixation using ATP and NADPH to synthesize glucose.",
          maxMarks: 2.5,
        },
        {
          id: "crit-demo-5",
          title: "Ecological Importance",
          description:
            "Explains oxygen generation and role as primary producer in food chains.",
          maxMarks: 1,
        },
      ],
    },
  ],
};

export function normalizeExam(raw: Partial<ExamRubric>): ExamRubric {
  const mode = raw.mode === "booklet" ? "booklet" : "single";
  const baseCriteria = Array.isArray(raw.criteria) ? raw.criteria : [];
  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];

  if (mode === "booklet" && rawQuestions.length > 0) {
    const questions: ExamQuestion[] = rawQuestions.map((q, idx) => ({
      id: q.id || `q-${Date.now()}-${idx}`,
      label: q.label || `Q${idx + 1}`,
      question: q.question || "",
      totalMarks: Math.max(1, Number(q.totalMarks) || 5),
      modelAnswer: q.modelAnswer || "",
      criteria: Array.isArray(q.criteria) ? q.criteria : [],
    }));
    const computedTotal = computeBookletTotalMarks(
      questions,
      raw.attemptLimit ?? null
    );
    return {
      id: raw.id || `exam-${Date.now()}`,
      mode: "booklet",
      title: raw.title || "Multi-Question Exam Booklet",
      attemptLimit: raw.attemptLimit ?? null,
      question:
        raw.title?.trim() ||
        `${questions.length}-Question Exam (${questions.map((q) => q.label).join(", ")})`,
      totalMarks: computedTotal,
      modelAnswer: raw.modelAnswer || "",
      strictness: raw.strictness || "balanced",
      criteria: questions.flatMap((q) => q.criteria),
      questions,
      updatedAt: raw.updatedAt || Date.now(),
    };
  }

  const singleQuestion: ExamQuestion = rawQuestions[0]
    ? {
        ...rawQuestions[0],
        question: raw.question ?? rawQuestions[0].question ?? "",
        totalMarks: raw.totalMarks ?? rawQuestions[0].totalMarks ?? 10,
        modelAnswer: raw.modelAnswer ?? rawQuestions[0].modelAnswer ?? "",
        criteria:
          baseCriteria.length > 0
            ? baseCriteria
            : rawQuestions[0].criteria || [],
      }
    : {
        id: `q-${raw.id || Date.now()}`,
        label: "Q1",
        question: raw.question || "",
        totalMarks: Math.max(1, Number(raw.totalMarks) || 10),
        modelAnswer: raw.modelAnswer || "",
        criteria: baseCriteria,
      };

  return {
    id: raw.id || `exam-${Date.now()}`,
    mode: "single",
    title: raw.title || "",
    attemptLimit: null,
    question: singleQuestion.question,
    totalMarks: singleQuestion.totalMarks,
    modelAnswer: singleQuestion.modelAnswer,
    strictness: raw.strictness || "balanced",
    criteria: singleQuestion.criteria,
    questions: [singleQuestion],
    updatedAt: raw.updatedAt || Date.now(),
  };
}

export function computeBookletTotalMarks(
  questions: ExamQuestion[],
  attemptLimit?: number | null
): number {
  if (questions.length === 0) return 10;
  if (
    attemptLimit &&
    attemptLimit > 0 &&
    attemptLimit < questions.length
  ) {
    const sorted = [...questions]
      .map((q) => Number(q.totalMarks) || 0)
      .sort((a, b) => b - a)
      .slice(0, attemptLimit);
    return Math.round(sorted.reduce((a, b) => a + b, 0) * 100) / 100;
  }
  return (
    Math.round(
      questions.reduce((sum, q) => sum + (Number(q.totalMarks) || 0), 0) * 100
    ) / 100
  );
}

export function getEffectiveQuestions(exam: ExamRubric): ExamQuestion[] {
  if (exam.mode === "booklet" && exam.questions.length > 0) {
    return exam.questions;
  }
  return [
    {
      id: exam.questions[0]?.id || `q-${exam.id}`,
      label: "Q1",
      question: exam.question,
      totalMarks: exam.totalMarks,
      modelAnswer: exam.modelAnswer,
      criteria: exam.criteria,
    },
  ];
}

export function isExamValidForGrading(exam: ExamRubric): boolean {
  const qs = getEffectiveQuestions(exam);
  if (qs.length === 0) return false;
  return qs.every(
    (q) =>
      q.question.trim().length > 0 &&
      q.criteria.some((c) => c.title.trim().length > 0)
  );
}

export function createBlankExam(mode: "single" | "booklet" = "single"): ExamRubric {
  const id = `exam-${Date.now()}`;
  if (mode === "booklet") {
    const q1: ExamQuestion = {
      id: `q-${Date.now()}-1`,
      label: "Q1",
      question: "",
      totalMarks: 5,
      modelAnswer: "",
      criteria: [],
    };
    const q2: ExamQuestion = {
      id: `q-${Date.now()}-2`,
      label: "Q2",
      question: "",
      totalMarks: 5,
      modelAnswer: "",
      criteria: [],
    };
    return {
      id,
      mode: "booklet",
      title: "",
      attemptLimit: null,
      question: "2-Question Exam Booklet",
      totalMarks: 10,
      modelAnswer: "",
      strictness: "balanced",
      criteria: [],
      questions: [q1, q2],
      updatedAt: Date.now(),
    };
  }
  return normalizeExam({
    id,
    mode: "single",
    question: "",
    totalMarks: 10,
    modelAnswer: "",
    strictness: "balanced",
    criteria: [],
    updatedAt: Date.now(),
  });
}

export function loadSavedExams(): ExamRubric[] {
  try {
    const raw = localStorage.getItem(EXAMS_KEY);
    if (raw === null) return [DEMO_EXAM];
    const parsed = JSON.parse(raw) as Array<Partial<ExamRubric>>;
    return Array.isArray(parsed) ? parsed.map(normalizeExam) : [];
  } catch {
    return [DEMO_EXAM];
  }
}

export function persistSavedExams(exams: ExamRubric[]) {
  try {
    localStorage.setItem(EXAMS_KEY, JSON.stringify(exams));
  } catch {
    // Ignore
  }
}

export function loadActiveExamId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_EXAM_KEY);
  } catch {
    return null;
  }
}

export function persistActiveExamId(id: string) {
  try {
    localStorage.setItem(ACTIVE_EXAM_KEY, id);
  } catch {
    // Ignore
  }
}

export function loadSubmissions(): GradedSubmission[] {
  try {
    const raw = localStorage.getItem(SUBMISSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GradedSubmission[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSubmissions(submissions: GradedSubmission[]) {
  const blobs: StoredAttachmentBlob[] = [];
  const lightweight = submissions.map((s) => ({
    ...s,
    attachments: s.attachments.map((a) => {
      if (a.data || a.previewUrl) {
        blobs.push({
          id: a.id,
          mimeType: a.mimeType,
          data: a.data,
          previewUrl: a.previewUrl,
        });
      }
      return {
        id: a.id,
        name: a.name,
        mimeType: a.mimeType,
        data: "",
      };
    }),
  }));

  void saveAttachmentBlobs(blobs);

  try {
    localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(lightweight));
  } catch {
    // Ignore
  }
}

export function loadQueue(): BatchQueueItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BatchQueueItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((q) => ({
      ...q,
      state: q.state === "grading" ? "pending" : q.state,
    }));
  } catch {
    return [];
  }
}

export function persistQueue(queue: BatchQueueItem[]) {
  const blobs: StoredAttachmentBlob[] = [];
  const lightweight = queue.map((item) => ({
    ...item,
    attachments: item.attachments.map((a) => {
      if (a.data || a.previewUrl) {
        blobs.push({
          id: a.id,
          mimeType: a.mimeType,
          data: a.data,
          previewUrl: a.previewUrl,
        });
      }
      return {
        id: a.id,
        name: a.name,
        mimeType: a.mimeType,
        data: "",
      };
    }),
  }));

  void saveAttachmentBlobs(blobs);

  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(lightweight));
  } catch {
    // Ignore
  }
}

export async function hydrateAttachmentsFromDb(
  submissions: GradedSubmission[],
  queue: BatchQueueItem[]
): Promise<{
  submissions: GradedSubmission[];
  queue: BatchQueueItem[];
}> {
  const blobMap = await loadAllAttachmentBlobs();
  const hydrateFile = <
    T extends { id: string; data: string; previewUrl?: string }
  >(
    a: T
  ): T => {
    const found = blobMap[a.id];
    if (!found) return a;
    return {
      ...a,
      data: a.data || found.data,
      previewUrl: a.previewUrl || found.previewUrl,
    };
  };

  return {
    submissions: submissions.map((s) => ({
      ...s,
      attachments: s.attachments.map(hydrateFile),
    })),
    queue: queue.map((q) => ({
      ...q,
      attachments: q.attachments.map(hydrateFile),
    })),
  };
}
