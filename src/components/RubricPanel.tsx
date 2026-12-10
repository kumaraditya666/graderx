import { useEffect, useRef, useState } from "react";
import {
  FileUp,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Wand2,
} from "lucide-react";
import type {
  ExamMode,
  ExamQuestion,
  ExamRubric,
  GradingStrictness,
  RubricCriterion,
} from "../types.ts";
import { processUploadedFile } from "../utils/fileHelpers.ts";
import { computeBookletTotalMarks } from "../utils/storage.ts";
import { apiFetch } from "../utils/apiKey.ts";

interface MarksInputProps {
  value: number;
  min: number;
  max?: number;
  step?: number;
  ariaLabel: string;
  className: string;
  onCommit: (val: number) => void;
}

function MarksInput({
  value,
  min,
  max = 500,
  step = 0.25,
  ariaLabel,
  className,
  onCommit,
}: MarksInputProps) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      aria-label={ariaLabel}
      value={draft}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw !== "" && !Number.isNaN(Number(raw))) {
          const n = Number(raw);
          if (n >= min && n <= max) {
            onCommit(n);
          }
        }
      }}
      onBlur={() => {
        const parsed = Number(draft);
        const clamped = Number.isNaN(parsed)
          ? min
          : Math.min(max, Math.max(min, parsed));
        setDraft(String(clamped));
        onCommit(clamped);
      }}
      className={className}
    />
  );
}

interface RubricPanelProps {
  exam: ExamRubric;
  savedExams: ExamRubric[];
  onChangeExam: (updated: ExamRubric) => void;
  onSelectSavedExam: (examId: string) => void;
  onSaveExam: () => void;
  onLoadDemo: () => void;
  onNotify: (type: "success" | "error", message: string) => void;
}

export function RubricPanel({
  exam,
  savedExams,
  onChangeExam,
  onSelectSavedExam,
  onSaveExam,
  onLoadDemo,
  onNotify,
}: RubricPanelProps) {
  const [generating, setGenerating] = useState(false);
  const [showModelAnswer, setShowModelAnswer] = useState(
    Boolean(exam.modelAnswer.trim())
  );
  const [activeQIndex, setActiveQIndex] = useState(0);
  const [showPaperImporter, setShowPaperImporter] = useState(false);
  const [paperPasteText, setPaperPasteText] = useState("");
  const questionFileRef = useRef<HTMLInputElement>(null);
  const bookletFileRef = useRef<HTMLInputElement>(null);

  const safeQIdx = Math.min(
    activeQIndex,
    Math.max(0, exam.questions.length - 1)
  );
  const activeBookletQ: ExamQuestion | undefined =
    exam.mode === "booklet" ? exam.questions[safeQIdx] : undefined;

  const currentQuestionText =
    exam.mode === "booklet"
      ? activeBookletQ?.question || ""
      : exam.question;
  const currentTotalMarks =
    exam.mode === "booklet"
      ? activeBookletQ?.totalMarks || 5
      : exam.totalMarks;
  const currentModelAnswer =
    exam.mode === "booklet"
      ? activeBookletQ?.modelAnswer || ""
      : exam.modelAnswer;
  const currentCriteria =
    exam.mode === "booklet"
      ? activeBookletQ?.criteria || []
      : exam.criteria;

  const allocatedMarks =
    Math.round(
      currentCriteria.reduce((sum, c) => sum + (Number(c.maxMarks) || 0), 0) *
        100
    ) / 100;
  const allocationDiff =
    Math.round((currentTotalMarks - allocatedMarks) * 100) / 100;
  const allocationPct =
    currentTotalMarks > 0
      ? Math.min(100, Math.max(0, (allocatedMarks / currentTotalMarks) * 100))
      : 0;

  function switchMode(nextMode: ExamMode) {
    if (nextMode === exam.mode) return;
    if (nextMode === "booklet") {
      const q1: ExamQuestion = {
        id: exam.questions[0]?.id || `q-${Date.now()}-1`,
        label: "Q1",
        question: exam.question,
        totalMarks: exam.totalMarks,
        modelAnswer: exam.modelAnswer,
        criteria: exam.criteria,
      };
      const questions =
        exam.questions.length > 1
          ? exam.questions
          : [
              q1,
              {
                id: `q-${Date.now()}-2`,
                label: "Q2",
                question: "",
                totalMarks: 5,
                modelAnswer: "",
                criteria: [],
              },
            ];
      const total = computeBookletTotalMarks(questions, exam.attemptLimit);
      onChangeExam({
        ...exam,
        mode: "booklet",
        title: exam.title || "Multi-Question Exam Booklet",
        questions,
        totalMarks: total,
        criteria: questions.flatMap((q) => q.criteria),
        updatedAt: Date.now(),
      });
      setActiveQIndex(0);
    } else {
      const first = exam.questions[0] || {
        id: `q-${Date.now()}`,
        label: "Q1",
        question: exam.question,
        totalMarks: exam.totalMarks,
        modelAnswer: exam.modelAnswer,
        criteria: exam.criteria,
      };
      onChangeExam({
        ...exam,
        mode: "single",
        attemptLimit: null,
        question: first.question,
        totalMarks: first.totalMarks,
        modelAnswer: first.modelAnswer,
        criteria: first.criteria,
        questions: [first],
        updatedAt: Date.now(),
      });
    }
  }

  function updateBookletQuestions(
    nextQuestions: ExamQuestion[],
    attemptLimit = exam.attemptLimit
  ) {
    const total = computeBookletTotalMarks(nextQuestions, attemptLimit);
    onChangeExam({
      ...exam,
      questions: nextQuestions,
      attemptLimit,
      totalMarks: total,
      question:
        exam.title?.trim() ||
        `${nextQuestions.length}-Question Exam (${nextQuestions
          .map((q) => q.label)
          .join(", ")})`,
      criteria: nextQuestions.flatMap((q) => q.criteria),
      updatedAt: Date.now(),
    });
  }

  function updateActiveQuestion(patch: Partial<ExamQuestion>) {
    if (exam.mode === "single") {
      const updatedQ: ExamQuestion = {
        id: exam.questions[0]?.id || `q-${exam.id}`,
        label: "Q1",
        question: patch.question ?? exam.question,
        totalMarks: patch.totalMarks ?? exam.totalMarks,
        modelAnswer: patch.modelAnswer ?? exam.modelAnswer,
        criteria: patch.criteria ?? exam.criteria,
      };
      onChangeExam({
        ...exam,
        question: updatedQ.question,
        totalMarks: updatedQ.totalMarks,
        modelAnswer: updatedQ.modelAnswer,
        criteria: updatedQ.criteria,
        questions: [updatedQ],
        updatedAt: Date.now(),
      });
      return;
    }

    if (!activeBookletQ) return;
    const nextQuestions = exam.questions.map((q, idx) =>
      idx === safeQIdx ? { ...q, ...patch } : q
    );
    updateBookletQuestions(nextQuestions);
  }

  async function handleGenerateRubric(attachmentFile?: File) {
    if (!currentQuestionText.trim() && !attachmentFile) {
      onNotify(
        "error",
        "Enter an exam question or upload a question paper first."
      );
      return;
    }

    setGenerating(true);
    try {
      let attachmentPayload:
        | { mimeType: string; data: string; name?: string }
        | undefined;
      if (attachmentFile) {
        const processed = await processUploadedFile(attachmentFile);
        attachmentPayload = {
          mimeType: processed.mimeType,
          data: processed.data,
          name: processed.name,
        };
      }

      const res = await apiFetch("/api/rubric/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: currentQuestionText,
          totalMarks: currentTotalMarks,
          modelAnswer: currentModelAnswer,
          attachment: attachmentPayload,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate rubric.");
      }

      updateActiveQuestion({
        question: data.extractedQuestion || currentQuestionText,
        totalMarks: Number(data.totalMarks) || currentTotalMarks,
        modelAnswer: data.modelAnswerOutline || currentModelAnswer,
        criteria: data.criteria || [],
      });

      if (data.modelAnswerOutline) {
        setShowModelAnswer(true);
      }
      onNotify("success", "Rubric key points generated.");
    } catch (err) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Could not generate rubric."
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleExtractBooklet(attachmentFile?: File) {
    if (!paperPasteText.trim() && !attachmentFile) {
      onNotify(
        "error",
        "Paste the question paper or upload a question paper file."
      );
      return;
    }

    setGenerating(true);
    try {
      let attachmentPayload:
        | { mimeType: string; data: string; name?: string }
        | undefined;
      if (attachmentFile) {
        const processed = await processUploadedFile(attachmentFile);
        attachmentPayload = {
          mimeType: processed.mimeType,
          data: processed.data,
          name: processed.name,
        };
      }

      const res = await apiFetch("/api/rubric/generate-booklet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paperText: paperPasteText,
          attachment: attachmentPayload,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to extract question paper.");
      }

      const qs = (data.questions || []) as ExamQuestion[];
      const limit = data.attemptLimit ?? null;
      const total = computeBookletTotalMarks(qs, limit);

      onChangeExam({
        ...exam,
        mode: "booklet",
        title: data.title || exam.title || "Exam Booklet",
        attemptLimit: limit,
        questions: qs,
        totalMarks: total,
        question:
          data.title ||
          `${qs.length}-Question Exam (${qs.map((q) => q.label).join(", ")})`,
        criteria: qs.flatMap((q) => q.criteria),
        updatedAt: Date.now(),
      });
      setActiveQIndex(0);
      setShowPaperImporter(false);
      setPaperPasteText("");
      onNotify(
        "success",
        `Extracted ${qs.length} questions and marking criteria.`
      );
    } catch (err) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Could not extract question paper."
      );
    } finally {
      setGenerating(false);
    }
  }

  function handleUpdateCriterion(
    id: string,
    patch: Partial<RubricCriterion>
  ) {
    updateActiveQuestion({
      criteria: currentCriteria.map((c) =>
        c.id === id ? { ...c, ...patch } : c
      ),
    });
  }

  function handleAddCriterion() {
    const remaining = Math.max(0.5, currentTotalMarks - allocatedMarks);
    const next: RubricCriterion = {
      id: `crit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: "",
      description: "",
      maxMarks: currentCriteria.length === 0 ? currentTotalMarks : remaining,
    };
    updateActiveQuestion({
      criteria: [...currentCriteria, next],
    });
  }

  function handleRemoveCriterion(id: string) {
    updateActiveQuestion({
      criteria: currentCriteria.filter((c) => c.id !== id),
    });
  }

  function handleScaleCriteriaToTotal() {
    if (currentCriteria.length === 0 || allocatedMarks <= 0) return;
    const scale = currentTotalMarks / allocatedMarks;
    let running = 0;
    const updated = currentCriteria.map((c, idx) => {
      if (idx === currentCriteria.length - 1) {
        return {
          ...c,
          maxMarks: Math.max(
            0.25,
            Math.round((currentTotalMarks - running) * 4) / 4
          ),
        };
      }
      const scaled = Math.max(0.25, Math.round(c.maxMarks * scale * 4) / 4);
      running += scaled;
      return { ...c, maxMarks: scaled };
    });
    updateActiveQuestion({ criteria: updated });
  }

  function handleSyncTotalToAllocated() {
    if (allocatedMarks <= 0) return;
    updateActiveQuestion({ totalMarks: allocatedMarks });
  }

  function handleAddBookletQuestion() {
    const nextNum = exam.questions.length + 1;
    const newQ: ExamQuestion = {
      id: `q-${Date.now()}-${nextNum}`,
      label: `Q${nextNum}`,
      question: "",
      totalMarks: 5,
      modelAnswer: "",
      criteria: [],
    };
    const nextList = [...exam.questions, newQ];
    updateBookletQuestions(nextList);
    setActiveQIndex(nextList.length - 1);
  }

  function handleRemoveBookletQuestion(idx: number) {
    if (exam.questions.length <= 1) return;
    const filtered = exam.questions
      .filter((_, i) => i !== idx)
      .map((q, i) => ({ ...q, label: `Q${i + 1}` }));
    const nextLimit =
      exam.attemptLimit && exam.attemptLimit >= filtered.length
        ? null
        : exam.attemptLimit;
    updateBookletQuestions(filtered, nextLimit);
    setActiveQIndex(Math.max(0, Math.min(idx, filtered.length - 1)));
  }

  const strictnessOptions: Array<{
    value: GradingStrictness;
    label: string;
    hint: string;
  }> = [
    { value: "lenient", label: "Lenient", hint: "Generous partial credit" },
    { value: "balanced", label: "Balanced", hint: "Standard academic" },
    { value: "strict", label: "Strict", hint: "Exact terms & steps" },
  ];

  return (
    <section
      aria-label="Exam question and grading rubric"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5 transition-colors studio-card-3d"
    >
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            1. Question & Marking Scheme
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Grade a single question or a full multi-question exam booklet.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLoadDemo}
            className="h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Load Sample
          </button>
          <button
            type="button"
            onClick={onSaveExam}
            disabled={!currentQuestionText.trim() || currentCriteria.length === 0}
            className="h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg transition-colors inline-flex items-center gap-1.5 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
        </div>
      </div>

      {/* Mode Switcher + Saved Exam Dropdown */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Exam rubric mode"
          className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
        >
          <button
            type="button"
            onClick={() => switchMode("single")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              exam.mode === "single"
                ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            Single Question
          </button>
          <button
            type="button"
            onClick={() => switchMode("booklet")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              exam.mode === "booklet"
                ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            Multi-Question Booklet
          </button>
        </div>

        {savedExams.length > 0 && (
          <select
            aria-label="Switch saved exam"
            value={savedExams.some((s) => s.id === exam.id) ? exam.id : ""}
            onChange={(e) => {
              if (e.target.value) onSelectSavedExam(e.target.value);
            }}
            className="flex-1 min-w-[180px] h-9 px-3 text-xs text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white dark:focus:bg-slate-950 truncate"
          >
            <option value="">Switch saved rubric...</option>
            {savedExams.map((s) => (
              <option key={s.id} value={s.id}>
                {s.mode === "booklet" ? "[Booklet] " : ""}
                {s.question
                  ? `${s.question.slice(0, 58)}${s.question.length > 58 ? "..." : ""} (${s.totalMarks}m)`
                  : "Untitled exam"}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Multi-Question Booklet Controls */}
      {exam.mode === "booklet" && (
        <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              aria-label="Exam booklet title"
              value={exam.title || ""}
              onChange={(e) =>
                onChangeExam({
                  ...exam,
                  title: e.target.value,
                  question: e.target.value || exam.question,
                  updatedAt: Date.now(),
                })
              }
              placeholder="Exam title (e.g. Midterm Physics Section B)"
              className="flex-1 min-w-[200px] h-9 px-3 text-sm font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white dark:focus:bg-slate-950"
            />

            <div className="flex items-center gap-2">
              <input
                ref={bookletFileRef}
                type="file"
                accept="image/*,application/pdf,.heic,.heif"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleExtractBooklet(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                disabled={generating}
                onClick={() => bookletFileRef.current?.click()}
                className="h-9 px-3 text-xs font-medium text-sky-700 dark:text-sky-300 hover:text-sky-800 dark:hover:text-sky-200 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <FileUp className="w-3.5 h-3.5" />
                Scan Full Paper
              </button>
              <button
                type="button"
                onClick={() => setShowPaperImporter((v) => !v)}
                className="h-9 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg whitespace-nowrap shrink-0"
              >
                Paste Paper
              </button>
            </div>
          </div>

          {showPaperImporter && (
            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
              <textarea
                rows={3}
                value={paperPasteText}
                onChange={(e) => setPaperPasteText(e.target.value)}
                placeholder="Paste your full question paper (e.g. 'Attempt any 2 of 3: Q1 (5m)... Q2 (5m)... Q3 (5m)...') to auto-build all rubrics..."
                className="w-full px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPaperImporter(false)}
                  className="h-8 px-2.5 text-xs text-slate-600 dark:text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={generating || !paperPasteText.trim()}
                  onClick={() => handleExtractBooklet()}
                  className="h-8 px-3 text-xs font-semibold text-white bg-slate-900 dark:bg-sky-500 dark:text-slate-950 hover:bg-slate-800 rounded disabled:opacity-45 inline-flex items-center gap-1.5"
                >
                  {generating && <Loader2 className="w-3 h-3 animate-spin" />}
                  Build Questions & Rubrics
                </button>
              </div>
            </div>
          )}

          {/* Booklet Attempt Rule + Grand Total */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <span>Attempt rule:</span>
              <select
                aria-label="Question attempt rule"
                value={exam.attemptLimit || 0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  updateBookletQuestions(
                    exam.questions,
                    val > 0 && val < exam.questions.length ? val : null
                  );
                }}
                className="h-8 px-2 text-xs text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-sky-600"
              >
                <option value={0}>
                  All {exam.questions.length} questions required
                </option>
                {Array.from(
                  { length: Math.max(0, exam.questions.length - 1) },
                  (_, i) => i + 1
                ).map((k) => (
                  <option key={k} value={k}>
                    Best {k} of {exam.questions.length} count
                  </option>
                ))}
              </select>
            </div>
            <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
              Grand Total: {exam.totalMarks} marks
            </span>
          </div>

          {/* Question Selector Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {exam.questions.map((q, idx) => {
              const active = idx === safeQIdx;
              const qCritCount = q.criteria.filter((c) => c.title.trim()).length;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setActiveQIndex(idx)}
                  className={`h-8 px-3 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center gap-1.5 ${
                    active
                      ? "bg-slate-900 dark:bg-sky-500 text-white dark:text-slate-950 border-slate-900 dark:border-sky-500"
                      : "bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                  }`}
                >
                  <span>{q.label}</span>
                  <span
                    className={`font-mono-tabular text-[11px] ${
                      active
                        ? "text-slate-300 dark:text-slate-800"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {q.totalMarks}m{qCritCount === 0 ? "!" : ""}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleAddBookletQuestion}
              className="h-8 px-2.5 text-xs font-medium text-sky-700 dark:text-sky-400 hover:text-sky-800 border border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-400 rounded-lg inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Q{exam.questions.length + 1}
            </button>
            {exam.questions.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemoveBookletQuestion(safeQIdx)}
                className="h-8 px-2 text-xs text-slate-400 hover:text-red-600 dark:hover:text-red-400 ml-auto"
                title={`Remove ${activeBookletQ?.label}`}
              >
                Remove {activeBookletQ?.label}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Active Question Input + Upload Question Paper */}
      <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
        <div className="flex items-center justify-between gap-3">
          <label
            htmlFor="exam-question-input"
            className="text-sm font-medium text-slate-800 dark:text-slate-200"
          >
            {exam.mode === "booklet"
              ? `${activeBookletQ?.label || "Q1"} Prompt`
              : "Exam Question"}
          </label>
          <div>
            <input
              ref={questionFileRef}
              type="file"
              accept="image/*,application/pdf,.heic,.heif"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleGenerateRubric(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => questionFileRef.current?.click()}
              disabled={generating}
              className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <FileUp className="w-3.5 h-3.5" />
              Scan question (Image/PDF)
            </button>
          </div>
        </div>

        <textarea
          id="exam-question-input"
          rows={3}
          value={currentQuestionText}
          onChange={(e) => updateActiveQuestion({ question: e.target.value })}
          placeholder="Type or paste the exam question, or click 'Scan question' above..."
          className="w-full px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600 focus:border-transparent resize-y placeholder:text-slate-400 dark:placeholder:text-slate-500"
        />

        {/* Marks + Strictness + Generate CTA */}
        <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label
                htmlFor="total-marks-input"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                {exam.mode === "booklet"
                  ? `${activeBookletQ?.label || "Q1"} Marks`
                  : "Total Marks"}
              </label>
              <MarksInput
                value={currentTotalMarks}
                min={1}
                max={500}
                step={0.5}
                ariaLabel="Question marks"
                onCommit={(val) => updateActiveQuestion({ totalMarks: val })}
                className="w-24 h-10 px-3 text-sm font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Grading Strictness
              </span>
              <div
                role="group"
                aria-label="Grading strictness"
                className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg"
              >
                {strictnessOptions.map((opt) => {
                  const active = exam.strictness === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      title={opt.hint}
                      onClick={() =>
                        onChangeExam({
                          ...exam,
                          strictness: opt.value,
                          updatedAt: Date.now(),
                        })
                      }
                      className={`h-8 px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleGenerateRubric()}
            disabled={generating || !currentQuestionText.trim()}
            className="h-10 px-4 text-sm font-semibold text-white dark:text-slate-950 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-lg transition-colors inline-flex items-center gap-2 disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap shrink-0"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                Generate Rubric
              </>
            )}
          </button>
        </div>
      </div>

      {/* Optional Reference / Model Answer Notes */}
      <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
        <button
          type="button"
          onClick={() => setShowModelAnswer((v) => !v)}
          className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
        >
          {showModelAnswer
            ? "Hide model answer & grading notes"
            : "+ Add model answer or special instructions (optional)"}
        </button>

        {showModelAnswer && (
          <textarea
            rows={2}
            value={currentModelAnswer}
            onChange={(e) =>
              updateActiveQuestion({ modelAnswer: e.target.value })
            }
            placeholder="Paste expected formula, key terms, or notes like 'Deduct 0.5 marks if SI units are missing'..."
            className="mt-2.5 w-full px-3.5 py-2 text-xs text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white dark:focus:bg-slate-950 resize-y"
          />
        )}
      </div>

      {/* Rubric Criteria Table */}
      <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {exam.mode === "booklet"
                ? `${activeBookletQ?.label || "Q1"} Criteria`
                : "Rubric Key Points"}
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span
              className={`font-mono-tabular text-xs font-medium ${
                Math.abs(allocationDiff) < 0.01
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-amber-700 dark:text-amber-400"
              }`}
            >
              {allocatedMarks} / {currentTotalMarks} marks
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {currentCriteria.length > 0 && Math.abs(allocationDiff) >= 0.01 && (
              <>
                <button
                  type="button"
                  onClick={handleSyncTotalToAllocated}
                  className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Set total = {allocatedMarks}
                </button>
                <span className="text-slate-300 dark:text-slate-700 text-xs" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={handleScaleCriteriaToTotal}
                  className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  Fit to {currentTotalMarks}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleAddCriterion}
              className="h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Criterion
            </button>
          </div>
        </div>

        {/* Crisp Allocation Progress Line */}
        {currentCriteria.length > 0 && (
          <div className="h-1 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                Math.abs(allocationDiff) < 0.01
                  ? "bg-emerald-600 dark:bg-emerald-400"
                  : "bg-amber-500"
              }`}
              style={{ width: `${allocationPct}%` }}
            />
          </div>
        )}

        {currentCriteria.length === 0 ? (
          <div className="py-7 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50/60 dark:bg-slate-950/50 px-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No rubric criteria yet. Enter a question and click{" "}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Generate Rubric
              </span>{" "}
              or add criteria manually.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            {currentCriteria.map((criterion, index) => (
              <div
                key={criterion.id}
                className="p-3 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors flex items-start gap-3"
              >
                <span className="font-mono-tabular text-xs font-medium text-slate-400 dark:text-slate-500 pt-2.5 w-5 shrink-0 text-right">
                  {index + 1}.
                </span>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <input
                    type="text"
                    value={criterion.title}
                    onChange={(e) =>
                      handleUpdateCriterion(criterion.id, {
                        title: e.target.value,
                      })
                    }
                    placeholder="Criterion title (e.g. Balanced Equation)"
                    className="w-full px-2.5 py-1.5 text-sm font-medium text-slate-900 dark:text-slate-100 bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-sky-600 focus:bg-white dark:focus:bg-slate-950 rounded focus:outline-none"
                  />
                  <input
                    type="text"
                    value={criterion.description}
                    onChange={(e) =>
                      handleUpdateCriterion(criterion.id, {
                        description: e.target.value,
                      })
                    }
                    placeholder="Expectation / partial credit guidance..."
                    className="w-full px-2.5 py-1 text-xs text-slate-600 dark:text-slate-400 bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-sky-600 focus:bg-white dark:focus:bg-slate-950 rounded focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1.5 shrink-0 pt-1">
                  <MarksInput
                    value={criterion.maxMarks}
                    min={0.25}
                    max={500}
                    step={0.25}
                    ariaLabel={`Marks for ${criterion.title || `criterion ${index + 1}`}`}
                    onCommit={(val) =>
                      handleUpdateCriterion(criterion.id, { maxMarks: val })
                    }
                    className="w-16 h-8 px-2 text-right text-sm font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white dark:focus:bg-slate-950"
                  />
                  <button
                    type="button"
                    aria-label="Remove criterion"
                    onClick={() => handleRemoveCriterion(criterion.id)}
                    className="h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
