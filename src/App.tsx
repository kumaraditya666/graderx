import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Moon,
  Share2,
  Sun,
  X,
} from "lucide-react";
import { TopBar } from "./components/TopBar.tsx";
import { ApiKeyGate } from "./components/ApiKeyGate.tsx";
import { clearApiKey, apiFetch, useHasApiKey } from "./utils/apiKey.ts";
import { LandingView } from "./components/LandingView.tsx";
import { RubricPanel } from "./components/RubricPanel.tsx";
import { SubmissionPanel } from "./components/SubmissionPanel.tsx";
import { ReviewWorkspace } from "./components/ReviewWorkspace.tsx";
import { BatchQueueView } from "./components/BatchQueueView.tsx";
import { GradebookView } from "./components/GradebookView.tsx";
import { SavedRubricsView } from "./components/SavedRubricsView.tsx";
import type {
  AppView,
  AttachmentFile,
  BatchQueueItem,
  ExamRubric,
  GradedSubmission,
} from "./types.ts";
import { deleteAttachmentBlobs } from "./utils/blobStore.ts";
import {
  createSampleAnswerSheetAttachment,
  decodeRubricFromHash,
  exportSubmissionsToCsv,
  getPublicShareUrl,
  processUploadedFile,
} from "./utils/fileHelpers.ts";
import { computeSimilarityMap } from "./utils/similarity.ts";
import {
  createBlankExam,
  DEMO_EXAM,
  hydrateAttachmentsFromDb,
  isExamValidForGrading,
  loadActiveExamId,
  loadQueue,
  loadSavedExams,
  loadSubmissions,
  persistActiveExamId,
  persistQueue,
  persistSavedExams,
  persistSubmissions,
} from "./utils/storage.ts";

interface ToastState {
  id: number;
  type: "success" | "error";
  message: string;
}

export default function App() {
  const hasApiKey = useHasApiKey();
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      const saved = localStorage.getItem("markflow_theme");
      if (saved === "dark" || saved === "light") return saved;
      return document.documentElement.classList.contains("dark")
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem("markflow_theme", theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const [savedExams, setSavedExams] = useState<ExamRubric[]>(() =>
    loadSavedExams()
  );
  const [exam, setExam] = useState<ExamRubric>(() => {
    const exams = loadSavedExams();
    const activeId = loadActiveExamId();
    return exams.find((e) => e.id === activeId) || exams[0] || createBlankExam();
  });
  const [submissions, setSubmissions] = useState<GradedSubmission[]>(() =>
    loadSubmissions()
  );
  const [queue, setQueue] = useState<BatchQueueItem[]>(() => loadQueue());

  const [activeView, setActiveView] = useState<AppView>("landing");
  const [isRunningBatch, setIsRunningBatch] = useState(false);
  const batchStopRequestedRef = useRef(false);
  const batchAbortControllerRef = useRef<AbortController | null>(null);

  const [studentName, setStudentName] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [attachments, setAttachments] = useState<AttachmentFile[]>([]);
  const [gradingSingle, setGradingSingle] = useState(false);
  const [regrading, setRegrading] = useState(false);

  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [returnView, setReturnView] = useState<AppView>("workbench");

  const [toast, setToast] = useState<ToastState | null>(null);
  const reviewRef = useRef<HTMLDivElement>(null);

  const notify = useCallback((type: "success" | "error", message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  // Hydrate attachments from IndexedDB on initial mount
  useEffect(() => {
    let cancelled = false;
    hydrateAttachmentsFromDb(submissions, queue).then((hydrated) => {
      if (cancelled) return;
      setSubmissions(hydrated.submissions);
      setQueue(hydrated.queue);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load shared rubric from URL hash (#rubric=...) if present
  useEffect(() => {
    if (typeof window === "undefined") return;
    const shared = decodeRubricFromHash(window.location.hash);
    if (!shared) return;
    setExam(shared);
    setSavedExams((prev) => [shared, ...prev]);
    setActiveView("workbench");
    setInspectedId(null);
    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search
    );
    notify("success", "Loaded shared exam rubric into Workbench.");
  }, [notify]);

  async function handleCopyShareLink() {
    const shareUrl = getPublicShareUrl();
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify("success", `Share link copied: ${shareUrl}`);
    } catch {
      notify("error", `Copy blocked — share this URL manually: ${shareUrl}`);
    }
  }

  useEffect(() => {
    persistSavedExams(savedExams);
  }, [savedExams]);

  useEffect(() => {
    if (exam.id) persistActiveExamId(exam.id);
  }, [exam.id]);

  useEffect(() => {
    persistSubmissions(submissions);
  }, [submissions]);

  useEffect(() => {
    persistQueue(queue);
  }, [queue]);

  useEffect(() => {
    if (!isRunningBatch) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isRunningBatch]);

  // Global Ctrl+V / Cmd+V screenshot paste in workbench
  useEffect(() => {
    if (activeView !== "workbench") return;

    async function handlePaste(e: ClipboardEvent) {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length === 0) return;

      e.preventDefault();
      try {
        const processed = await Promise.all(
          imageFiles.map((f) => processUploadedFile(f))
        );
        setAttachments((prev) => [...prev, ...processed]);
        notify("success", `Pasted ${processed.length} image(s) from clipboard.`);
      } catch (err) {
        notify(
          "error",
          err instanceof Error ? err.message : "Could not paste image."
        );
      }
    }

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [activeView, notify]);

  const similarityMap = useMemo(
    () => computeSimilarityMap(submissions),
    [submissions]
  );

  function upsertExamInSaved(target: ExamRubric) {
    if (!isExamValidForGrading(target)) return;
    setSavedExams((prev) => {
      const exists = prev.some((e) => e.id === target.id);
      if (exists) {
        return prev.map((e) => (e.id === target.id ? target : e));
      }
      return [target, ...prev];
    });
  }

  function handleChangeExam(updated: ExamRubric) {
    setExam(updated);
    if (savedExams.some((e) => e.id === updated.id)) {
      setSavedExams((prev) =>
        prev.map((e) => (e.id === updated.id ? updated : e))
      );
    }
  }

  function handleSaveExam() {
    if (!isExamValidForGrading(exam)) {
      notify(
        "error",
        "Add question text and at least one rubric criterion before saving."
      );
      return;
    }
    upsertExamInSaved(exam);
    notify("success", "Exam rubric saved locally.");
  }

  function handleSelectSavedExam(id: string) {
    const found = savedExams.find((e) => e.id === id);
    if (found) {
      upsertExamInSaved(exam);
      setExam(found);
      setInspectedId(null);
    }
  }

  function handleNewExam() {
    upsertExamInSaved(exam);
    const blank = createBlankExam(exam.mode);
    setExam(blank);
    setInspectedId(null);
    setStudentName("");
    setRollNumber("");
    setAnswerText("");
    setAttachments([]);
    setActiveView("workbench");
  }

  function handleLoadDemo() {
    upsertExamInSaved(exam);
    const demoCopy: ExamRubric = {
      ...DEMO_EXAM,
      updatedAt: Date.now(),
    };
    setExam(demoCopy);
    upsertExamInSaved(demoCopy);
    setInspectedId(null);
    notify("success", "Sample Photosynthesis exam loaded.");
  }

  function handleTrySampleExam() {
    handleLoadDemo();
    setStudentName("Aarav Sharma");
    setRollNumber("BIO-104");
    setAnswerText("");
    setAttachments([createSampleAnswerSheetAttachment()]);
    setActiveView("workbench");
    notify(
      "success",
      "Sample exam & handwritten sheet loaded. Click Grade Answer to test!"
    );
  }

  async function callGradeEndpoint(payload: {
    targetExam: ExamRubric;
    studentName: string;
    rollNumber: string;
    answerText: string;
    attachments: AttachmentFile[];
    signal?: AbortSignal;
  }): Promise<GradedSubmission> {
    const validCriteria = payload.targetExam.criteria.filter((c) =>
      c.title.trim()
    );
    const res = await apiFetch("/api/grade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: payload.signal,
      body: JSON.stringify({
        mode: payload.targetExam.mode,
        question:
          payload.targetExam.title?.trim() || payload.targetExam.question,
        totalMarks: payload.targetExam.totalMarks,
        modelAnswer: payload.targetExam.modelAnswer,
        strictness: payload.targetExam.strictness,
        criteria: validCriteria,
        questions:
          payload.targetExam.mode === "booklet"
            ? payload.targetExam.questions
            : undefined,
        attemptLimit:
          payload.targetExam.mode === "booklet"
            ? payload.targetExam.attemptLimit
            : null,
        studentName: payload.studentName,
        rollNumber: payload.rollNumber,
        answerText: payload.answerText,
        attachments: payload.attachments
          .filter((a) => Boolean(a.data))
          .map((a) => ({
            mimeType: a.mimeType,
            data: a.data,
            name: a.name,
          })),
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to grade answer.");
    }

    const questionLabelSnapshot =
      payload.targetExam.mode === "booklet"
        ? payload.targetExam.title?.trim() ||
          `${payload.targetExam.questions.length}-Question Booklet`
        : payload.targetExam.question;

    const submission: GradedSubmission = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      examId: payload.targetExam.id,
      questionSnapshot: questionLabelSnapshot,
      studentName: data.studentName || "",
      rollNumber: data.rollNumber || "",
      answerText: payload.answerText,
      attachments: payload.attachments,
      transcription: data.transcription || "",
      overallFeedback: data.overallFeedback || "",
      confidence: data.confidence || "high",
      illegibleNote: data.illegibleNote || "",
      breakdown: data.breakdown || [],
      questionResults: data.questionResults,
      totalAwarded: Number(data.totalAwarded) || 0,
      totalMarks: Number(data.totalMarks) || payload.targetExam.totalMarks,
      status: data.confidence === "low" ? "needs_review" : "approved",
      gradedAt: Date.now(),
      manuallyAdjusted: false,
    };

    return submission;
  }

  async function handleGradeSingle() {
    if (!isExamValidForGrading(exam)) {
      notify(
        "error",
        "Complete all question prompts and add at least one rubric criterion first."
      );
      return;
    }

    setGradingSingle(true);
    upsertExamInSaved(exam);
    try {
      const graded = await callGradeEndpoint({
        targetExam: exam,
        studentName,
        rollNumber,
        answerText,
        attachments,
      });

      setSubmissions((prev) => [graded, ...prev]);
      setInspectedId(graded.id);
      setReturnView("workbench");
      notify(
        "success",
        `Graded: ${graded.totalAwarded} / ${graded.totalMarks} marks`
      );
      setTimeout(() => {
        reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "Failed to evaluate answer."
      );
    } finally {
      setGradingSingle(false);
    }
  }

  async function handleRegradeSubmission(existing: GradedSubmission) {
    if (!isExamValidForGrading(exam)) {
      notify("error", "Define a complete rubric in the Workbench first.");
      return;
    }

    setRegrading(true);
    upsertExamInSaved(exam);
    try {
      const hasAttachmentData = existing.attachments.some((a) => Boolean(a.data));
      const regraded = await callGradeEndpoint({
        targetExam: exam,
        studentName: existing.studentName,
        rollNumber: existing.rollNumber,
        answerText: hasAttachmentData
          ? existing.answerText
          : existing.answerText || existing.transcription,
        attachments: existing.attachments,
      });

      const updated: GradedSubmission = {
        ...regraded,
        id: existing.id,
        gradedAt: Date.now(),
      };

      setSubmissions((prev) =>
        prev.map((s) => (s.id === existing.id ? updated : s))
      );
      notify(
        "success",
        `Re-graded against current rubric: ${updated.totalAwarded} / ${updated.totalMarks}`
      );
    } catch (err) {
      notify(
        "error",
        err instanceof Error ? err.message : "Failed to re-grade submission."
      );
    } finally {
      setRegrading(false);
    }
  }

  function handleQueueMultipleAsBatch(files: AttachmentFile[]) {
    const newItems: BatchQueueItem[] = files.map((file) => ({
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      studentName: "",
      rollNumber: "",
      answerText: "",
      attachments: [file],
      state: "pending",
    }));
    setQueue((prev) => [...prev, ...newItems]);
    setActiveView("queue");
    notify(
      "success",
      `Added ${newItems.length} answer sheets to Batch Queue.`
    );
  }

  async function handleRunBatch() {
    if (!isExamValidForGrading(exam)) {
      notify("error", "Set up the rubric in the Workbench first.");
      return;
    }

    const targets = queue.filter(
      (q) => q.state === "pending" || q.state === "error"
    );
    if (targets.length === 0) return;

    const batchExam: ExamRubric = JSON.parse(JSON.stringify(exam));
    batchStopRequestedRef.current = false;
    setIsRunningBatch(true);
    upsertExamInSaved(batchExam);

    let completedInRun = 0;

    for (const item of targets) {
      if (batchStopRequestedRef.current) break;

      const controller = new AbortController();
      batchAbortControllerRef.current = controller;

      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? { ...q, state: "grading", errorMessage: undefined }
            : q
        )
      );

      try {
        const graded = await callGradeEndpoint({
          targetExam: batchExam,
          studentName: item.studentName,
          rollNumber: item.rollNumber,
          answerText: item.answerText,
          attachments: item.attachments,
          signal: controller.signal,
        });
        setSubmissions((prev) => [graded, ...prev]);
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  state: "done",
                  submissionId: graded.id,
                  studentName: graded.studentName,
                  rollNumber: graded.rollNumber,
                }
              : q
          )
        );
        completedInRun += 1;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, state: "pending" } : q
            )
          );
          break;
        }
        const msg = err instanceof Error ? err.message : "Grading failed";
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, state: "error", errorMessage: msg } : q
          )
        );
      }
    }

    batchAbortControllerRef.current = null;
    setIsRunningBatch(false);
    if (batchStopRequestedRef.current) {
      notify("success", `Batch paused after ${completedInRun} paper(s).`);
    } else {
      notify("success", `Batch finished: ${completedInRun} paper(s) graded.`);
    }
  }

  function handleStopBatch() {
    batchStopRequestedRef.current = true;
    batchAbortControllerRef.current?.abort();
  }

  function handleNextStudent() {
    setStudentName("");
    setRollNumber("");
    setAnswerText("");
    setAttachments([]);
    setInspectedId(null);
    setActiveView("workbench");
    window.scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(() => {
      document.getElementById("student-answer-text")?.focus();
    }, 150);
  }

  function handleUpdateSubmission(updated: GradedSubmission) {
    setSubmissions((prev) =>
      prev.map((s) => (s.id === updated.id ? updated : s))
    );
  }

  function handleDeleteSubmission(id: string) {
    const target = submissions.find((s) => s.id === id);
    if (target) {
      const queuedIds = new Set(
        queue.flatMap((q) => q.attachments.map((a) => a.id))
      );
      const orphanIds = target.attachments
        .map((a) => a.id)
        .filter((aid) => !queuedIds.has(aid));
      void deleteAttachmentBlobs(orphanIds);
    }
    setSubmissions((prev) => prev.filter((s) => s.id !== id));
    if (inspectedId === id) setInspectedId(null);
  }

  function handleRemoveQueueItem(id: string) {
    const item = queue.find((q) => q.id === id);
    if (item && !item.submissionId) {
      void deleteAttachmentBlobs(item.attachments.map((a) => a.id));
    }
    setQueue((prev) => prev.filter((q) => q.id !== id));
  }

  function handleInspectSubmission(id: string, fromView: AppView) {
    setInspectedId(id);
    setReturnView(fromView);
    if (fromView === "workbench") {
      setTimeout(() => {
        reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }
  }

  function handleImportBackup(
    importedExams: ExamRubric[],
    importedSubmissions: GradedSubmission[]
  ) {
    let addedExams = 0;
    let addedSubs = 0;

    setSavedExams((prev) => {
      const existingIds = new Set(prev.map((e) => e.id));
      const fresh = importedExams.filter((e) => !existingIds.has(e.id));
      addedExams = fresh.length;
      return [...fresh, ...prev];
    });

    setSubmissions((prev) => {
      const existingIds = new Set(prev.map((s) => s.id));
      const fresh = importedSubmissions.filter((s) => !existingIds.has(s.id));
      addedSubs = fresh.length;
      return [...fresh, ...prev];
    });

    notify(
      "success",
      `Imported ${addedExams} rubric(s) and ${addedSubs} graded paper(s).`
    );
  }

  const canGrade = isExamValidForGrading(exam);

  const inspectedSubmission = inspectedId
    ? submissions.find((s) => s.id === inspectedId) || null
    : null;

  const inspectedExamForSubmission = inspectedSubmission
    ? savedExams.find((e) => e.id === inspectedSubmission.examId) || exam
    : exam;

  const currentExamSubmissions = submissions.filter(
    (s) => s.examId === exam.id
  );

  const pendingQueueCount = queue.filter(
    (q) => q.state === "pending" || q.state === "grading"
  ).length;

  const activeExamHeadline =
    exam.title?.trim() || exam.question?.trim() || "Untitled Assessment";

  if (!hasApiKey) {
    return <ApiKeyGate />;
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors duration-200">
        <TopBar
          activeView={activeView}
          onSelectView={(v) => {
            setActiveView(v);
            if (v !== "workbench") {
              setInspectedId(null);
            }
          }}
          onNewExam={handleNewExam}
          onRemoveKey={clearApiKey}
          queueCount={pendingQueueCount}
          gradebookCount={submissions.length}
        />

        {/* Workspace Command Ribbon */}
        <div className="no-print print-hide-on-slip border-b border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/60 backdrop-blur-xs">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            {activeView === "landing" ? (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Teacher Evaluation Studio
                </span>
                <span
                  className="text-slate-300 dark:text-slate-700"
                  aria-hidden="true"
                >
                  ·
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Handwritten OCR, out-of-order booklets &amp; copy-similarity checks
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate max-w-[360px]">
                  {activeExamHeadline}
                </span>
                <span
                  className="text-slate-300 dark:text-slate-700"
                  aria-hidden="true"
                >
                  ·
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  {exam.mode === "booklet"
                    ? `Booklet (${exam.questions.length} Qs)`
                    : "Single Question"}
                </span>
                <span
                  className="text-slate-300 dark:text-slate-700"
                  aria-hidden="true"
                >
                  ·
                </span>
                <span className="font-mono-tabular text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {exam.totalMarks} marks
                </span>
                <span
                  className="text-slate-300 dark:text-slate-700"
                  aria-hidden="true"
                >
                  ·
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400 capitalize">
                  {exam.strictness}
                </span>
                <span
                  className="text-slate-300 dark:text-slate-700"
                  aria-hidden="true"
                >
                  ·
                </span>
                <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                  {currentExamSubmissions.length} graded
                </span>
              </div>
            )}

            <div className="flex items-center gap-3 shrink-0">
              {activeView !== "landing" && (
                <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <kbd className="px-1.5 py-0.5 font-mono-tabular text-[10px] bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded">
                    Ctrl+V
                  </kbd>
                  <span>paste</span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <kbd className="px-1.5 py-0.5 font-mono-tabular text-[10px] bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded">
                    Ctrl+Enter
                  </kbd>
                  <span>grade</span>
                </span>
              )}

              <button
                type="button"
                onClick={handleCopyShareLink}
                className="h-8 px-2.5 text-xs font-medium text-sky-700 dark:text-sky-300 hover:text-sky-900 dark:hover:text-white bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 hover:border-sky-300 dark:hover:border-sky-700 rounded-lg studio-btn-neutral-3d inline-flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share Link</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setTheme((t) => (t === "light" ? "dark" : "light"))
                }
                aria-label={
                  theme === "light"
                    ? "Switch to dark studio mode"
                    : "Switch to light studio mode"
                }
                className="h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg studio-btn-neutral-3d inline-flex items-center gap-1.5"
              >
                {theme === "light" ? (
                  <>
                    <Moon className="w-3.5 h-3.5 text-slate-600" />
                    <span>Dark Studio</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span>Light Studio</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Non-blocking Animated Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              role="status"
              aria-live="polite"
              className="no-print fixed bottom-5 right-5 z-50 max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg rounded-xl px-4 py-3 flex items-center gap-3"
            >
              {toast.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
              )}
              <span className="text-xs font-medium text-slate-800 dark:text-slate-200 flex-1">
                {toast.message}
              </span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToast(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
          <AnimatePresence mode="wait">
            {/* LANDING OVERVIEW */}
            {activeView === "landing" && (
              <motion.div
                key="view-landing"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <LandingView
                  theme={theme}
                  onStartWorkbench={() => setActiveView("workbench")}
                  onTrySampleExam={handleTrySampleExam}
                  onNavigate={(v) => setActiveView(v)}
                />
              </motion.div>
            )}

            {/* WORKBENCH VIEW */}
            {activeView === "workbench" && (
              <motion.div
                key="view-workbench"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-8"
              >
                <div className="no-print print-hide-on-slip grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-5">
                    <RubricPanel
                      exam={exam}
                      savedExams={savedExams}
                      onChangeExam={handleChangeExam}
                      onSelectSavedExam={handleSelectSavedExam}
                      onSaveExam={handleSaveExam}
                      onLoadDemo={handleLoadDemo}
                      onNotify={notify}
                    />
                  </div>

                  <div className="lg:col-span-7 space-y-6">
                    <SubmissionPanel
                      examMode={exam.mode}
                      canGrade={canGrade}
                      grading={gradingSingle}
                      studentName={studentName}
                      rollNumber={rollNumber}
                      answerText={answerText}
                      attachments={attachments}
                      onChangeStudentName={setStudentName}
                      onChangeRollNumber={setRollNumber}
                      onChangeAnswerText={setAnswerText}
                      onAddAttachments={(files) =>
                        setAttachments((prev) => [...prev, ...files])
                      }
                      onRemoveAttachment={(id) =>
                        setAttachments((prev) =>
                          prev.filter((a) => a.id !== id)
                        )
                      }
                      onQueueMultipleAsBatch={handleQueueMultipleAsBatch}
                      onGradeNow={handleGradeSingle}
                      onClearInput={() => {
                        setStudentName("");
                        setRollNumber("");
                        setAnswerText("");
                        setAttachments([]);
                      }}
                      onNotify={notify}
                    />

                    {currentExamSubmissions.length > 0 && (
                      <section
                        aria-label="Recent grades for this exam"
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3 studio-card-3d"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Graded for this exam ({currentExamSubmissions.length})
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                exportSubmissionsToCsv(currentExamSubmissions)
                              }
                              className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 inline-flex items-center gap-1"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Export CSV
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveView("gradebook")}
                              className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                            >
                              Open Gradebook
                            </button>
                          </div>
                        </div>

                        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                          {currentExamSubmissions.slice(0, 5).map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() =>
                                handleInspectSubmission(sub.id, "workbench")
                              }
                              className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                                inspectedId === sub.id
                                  ? "bg-sky-50/70 dark:bg-sky-950/40"
                                  : ""
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                                  {sub.rollNumber || "—"}
                                </span>
                                <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                  {sub.studentName || "Unnamed Student"}
                                </span>
                              </div>
                              <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                                {sub.totalAwarded} / {sub.totalMarks}
                              </span>
                            </button>
                          ))}
                        </div>
                      </section>
                    )}
                  </div>
                </div>

                {/* Side-by-Side Review Workspace */}
                {inspectedSubmission && (
                  <div ref={reviewRef}>
                    <ReviewWorkspace
                      submission={inspectedSubmission}
                      attemptLimit={inspectedExamForSubmission.attemptLimit}
                      similarityMatches={
                        similarityMap[inspectedSubmission.id] || []
                      }
                      regrading={regrading}
                      onUpdateSubmission={handleUpdateSubmission}
                      onRegrade={handleRegradeSubmission}
                      onInspectOther={(otherId) =>
                        handleInspectSubmission(otherId, "workbench")
                      }
                      onNextStudent={handleNextStudent}
                      onNotify={notify}
                    />
                  </div>
                )}
              </motion.div>
            )}

            {/* BATCH QUEUE VIEW */}
            {activeView === "queue" && (
              <motion.div
                key="view-queue"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                {inspectedSubmission && returnView === "queue" ? (
                  <ReviewWorkspace
                    submission={inspectedSubmission}
                    attemptLimit={inspectedExamForSubmission.attemptLimit}
                    similarityMatches={
                      similarityMap[inspectedSubmission.id] || []
                    }
                    regrading={regrading}
                    onUpdateSubmission={handleUpdateSubmission}
                    onRegrade={handleRegradeSubmission}
                    onInspectOther={(otherId) =>
                      handleInspectSubmission(otherId, "queue")
                    }
                    onNextStudent={handleNextStudent}
                    onClose={() => setInspectedId(null)}
                    onNotify={notify}
                  />
                ) : (
                  <BatchQueueView
                    exam={exam}
                    queue={queue}
                    submissions={submissions}
                    isRunningBatch={isRunningBatch}
                    onAddQueueItems={(items) =>
                      setQueue((prev) => [...prev, ...items])
                    }
                    onUpdateQueueItem={(id, patch) =>
                      setQueue((prev) =>
                        prev.map((q) => (q.id === id ? { ...q, ...patch } : q))
                      )
                    }
                    onRemoveQueueItem={handleRemoveQueueItem}
                    onClearCompleted={() =>
                      setQueue((prev) => prev.filter((q) => q.state !== "done"))
                    }
                    onRunBatch={handleRunBatch}
                    onStopBatch={handleStopBatch}
                    onInspectSubmission={(id) =>
                      handleInspectSubmission(id, "queue")
                    }
                    onGoToWorkbench={() => setActiveView("workbench")}
                    onNotify={notify}
                  />
                )}
              </motion.div>
            )}

            {/* GRADEBOOK VIEW */}
            {activeView === "gradebook" && (
              <motion.div
                key="view-gradebook"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                {inspectedSubmission && returnView === "gradebook" ? (
                  <ReviewWorkspace
                    submission={inspectedSubmission}
                    attemptLimit={inspectedExamForSubmission.attemptLimit}
                    similarityMatches={
                      similarityMap[inspectedSubmission.id] || []
                    }
                    regrading={regrading}
                    onUpdateSubmission={handleUpdateSubmission}
                    onRegrade={handleRegradeSubmission}
                    onInspectOther={(otherId) =>
                      handleInspectSubmission(otherId, "gradebook")
                    }
                    onNextStudent={handleNextStudent}
                    onClose={() => setInspectedId(null)}
                    onNotify={notify}
                  />
                ) : (
                  <GradebookView
                    activeExamId={exam.id}
                    submissions={submissions}
                    similarityMap={similarityMap}
                    onInspectSubmission={(id) =>
                      handleInspectSubmission(id, "gradebook")
                    }
                    onDeleteSubmission={handleDeleteSubmission}
                    onToggleStatus={(id) =>
                      setSubmissions((prev) =>
                        prev.map((s) =>
                          s.id === id
                            ? {
                                ...s,
                                status:
                                  s.status === "approved"
                                    ? "needs_review"
                                    : "approved",
                              }
                            : s
                        )
                      )
                    }
                    onGoToWorkbench={() => setActiveView("workbench")}
                  />
                )}
              </motion.div>
            )}

            {/* SAVED RUBRICS & BACKUP VIEW */}
            {activeView === "rubrics" && (
              <motion.div
                key="view-rubrics"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <SavedRubricsView
                  exams={savedExams}
                  activeExamId={exam.id}
                  submissions={submissions}
                  onLoadExam={(id) => {
                    handleSelectSavedExam(id);
                    setActiveView("workbench");
                  }}
                  onDuplicateExam={(id) => {
                    const source = savedExams.find((e) => e.id === id);
                    if (!source) return;
                    const now = Date.now();
                    const copy: ExamRubric = {
                      ...source,
                      id: `exam-${now}`,
                      title: source.title ? `${source.title} (Copy)` : undefined,
                      question: `${source.question} (Copy)`,
                      updatedAt: now,
                      criteria: source.criteria.map((c, idx) => ({
                        ...c,
                        id: `crit-${now}-${idx}`,
                      })),
                      questions: source.questions.map((q, qIdx) => ({
                        ...q,
                        id: `q-${now}-${qIdx}`,
                        criteria: q.criteria.map((c, cIdx) => ({
                          ...c,
                          id: `crit-${now}-${qIdx}-${cIdx}`,
                        })),
                      })),
                    };
                    setSavedExams((prev) => [copy, ...prev]);
                    notify("success", "Rubric duplicated.");
                  }}
                  onDeleteExam={(id) => {
                    const remaining = savedExams.filter((e) => e.id !== id);
                    setSavedExams(remaining);
                    if (exam.id === id) {
                      setExam(remaining[0] || createBlankExam());
                    }
                    notify("success", "Rubric deleted.");
                  }}
                  onImportBackup={handleImportBackup}
                  onNotify={notify}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>
    </MotionConfig>
  );
}
