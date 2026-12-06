export type GradingStrictness = "lenient" | "balanced" | "strict";

export type SubmissionStatus = "approved" | "needs_review";

export type ExamMode = "single" | "booklet";

export interface RubricCriterion {
  id: string;
  title: string;
  description: string;
  maxMarks: number;
}

export interface ExamQuestion {
  id: string;
  label: string; // e.g. "Q1"
  question: string;
  totalMarks: number;
  modelAnswer: string;
  criteria: RubricCriterion[];
}

export interface ExamRubric {
  id: string;
  mode: ExamMode;
  title?: string; // Optional booklet title
  attemptLimit?: number | null; // e.g. attempt any 3 of 5
  question: string;
  totalMarks: number;
  modelAnswer: string;
  strictness: GradingStrictness;
  criteria: RubricCriterion[];
  questions: ExamQuestion[];
  updatedAt: number;
}

export interface AttachmentFile {
  id: string;
  name: string;
  mimeType: string;
  data: string; // base64 without data URL prefix
  previewUrl?: string;
}

export interface CriterionBreakdown {
  criterionId: string;
  criterionTitle: string;
  questionLabel?: string;
  maxMarks: number;
  awardedMarks: number;
  rationale: string;
  evidenceQuote: string;
}

export interface QuestionGradeResult {
  questionId: string;
  questionLabel: string;
  questionText: string;
  maxMarks: number;
  awardedMarks: number;
  attempted: boolean;
  countedInTotal: boolean;
  transcription: string;
  breakdown: CriterionBreakdown[];
}

export interface GradedSubmission {
  id: string;
  examId: string;
  questionSnapshot: string;
  studentName: string;
  rollNumber: string;
  answerText: string;
  attachments: AttachmentFile[];
  transcription: string;
  overallFeedback: string;
  confidence: "high" | "medium" | "low";
  illegibleNote: string;
  breakdown: CriterionBreakdown[];
  questionResults?: QuestionGradeResult[];
  totalAwarded: number;
  totalMarks: number;
  status: SubmissionStatus;
  gradedAt: number;
  manuallyAdjusted: boolean;
  dismissedSimilarityWarning?: boolean;
}

export interface BatchQueueItem {
  id: string;
  studentName: string;
  rollNumber: string;
  answerText: string;
  attachments: AttachmentFile[];
  state: "pending" | "grading" | "done" | "error";
  errorMessage?: string;
  submissionId?: string;
}

export interface SimilarityMatch {
  otherSubmissionId: string;
  otherStudentName: string;
  otherRollNumber: string;
  similarityPct: number;
}

export type AppView = "landing" | "workbench" | "queue" | "gradebook" | "rubrics";
