import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Loader2,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  GradedSubmission,
  SimilarityMatch,
  SubmissionStatus,
} from "../types.ts";
import { formatStudentReportText } from "../utils/fileHelpers.ts";
import { ScoreGauge } from "./ScoreGauge.tsx";

interface BreakdownMarkInputProps {
  value: number;
  max: number;
  ariaLabel: string;
  isFull: boolean;
  isZero: boolean;
  onCommit: (val: number) => void;
}

function BreakdownMarkInput({
  value,
  max,
  ariaLabel,
  isFull,
  isZero,
  onCommit,
}: BreakdownMarkInputProps) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  return (
    <input
      type="number"
      min={0}
      max={max}
      step={0.25}
      aria-label={ariaLabel}
      value={draft}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw !== "" && !Number.isNaN(Number(raw))) {
          const n = Number(raw);
          if (n >= 0 && n <= max) {
            onCommit(n);
          }
        }
      }}
      onBlur={() => {
        const parsed = Number(draft);
        const clamped = Number.isNaN(parsed)
          ? 0
          : Math.min(max, Math.max(0, Math.round(parsed * 4) / 4));
        setDraft(String(clamped));
        onCommit(clamped);
      }}
      className={`w-16 h-8 px-1.5 text-center text-sm font-mono-tabular font-semibold border rounded-md focus:outline-none focus:ring-2 focus:ring-sky-600 transition-colors ${
        isFull
          ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300"
          : isZero
          ? "border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/50 text-red-800 dark:text-red-300"
          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
      }`}
    />
  );
}

function CriterionMeter({ awarded, max }: { awarded: number; max: number }) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, awarded / max)) : 0;
  const barColor =
    ratio >= 0.99
      ? "bg-emerald-500 dark:bg-emerald-400"
      : ratio >= 0.5
      ? "bg-sky-600 dark:bg-sky-400"
      : ratio > 0
      ? "bg-amber-500 dark:bg-amber-400"
      : "bg-red-500 dark:bg-red-400";

  return (
    <div
      className="h-1 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-2"
      aria-hidden="true"
    >
      <div
        className={`h-full rounded-full transition-[width,background-color] duration-200 ${barColor}`}
        style={{ width: `${ratio * 100}%` }}
      />
    </div>
  );
}

interface ReviewWorkspaceProps {
  submission: GradedSubmission;
  attemptLimit?: number | null;
  similarityMatches?: SimilarityMatch[];
  regrading?: boolean;
  onUpdateSubmission: (updated: GradedSubmission) => void;
  onRegrade?: (submission: GradedSubmission) => void;
  onInspectOther?: (otherSubmissionId: string) => void;
  onNextStudent: () => void;
  onClose?: () => void;
  onNotify: (type: "success" | "error", message: string) => void;
}

export function ReviewWorkspace({
  submission,
  attemptLimit,
  similarityMatches = [],
  regrading = false,
  onUpdateSubmission,
  onRegrade,
  onInspectOther,
  onNextStudent,
  onClose,
  onNotify,
}: ReviewWorkspaceProps) {
  const imageAttachments = submission.attachments.filter((a) =>
    Boolean(a.previewUrl)
  );
  const pdfAttachments = submission.attachments.filter(
    (a) => a.mimeType === "application/pdf" && Boolean(a.data)
  );

  const [leftTab, setLeftTab] = useState<"sheet" | "pdf" | "transcription">(
    imageAttachments.length > 0
      ? "sheet"
      : pdfAttachments.length > 0
      ? "pdf"
      : "transcription"
  );
  const [pageIdx, setPageIdx] = useState(0);
  const [pdfIdx, setPdfIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    setPageIdx(0);
    setPdfIdx(0);
    setZoom(1);
    setRotation(0);
    if (imageAttachments.length > 0) setLeftTab("sheet");
    else if (pdfAttachments.length > 0) setLeftTab("pdf");
    else setLeftTab("transcription");
  }, [submission.id, imageAttachments.length, pdfAttachments.length]);

  const safePageIdx = Math.min(pageIdx, Math.max(0, imageAttachments.length - 1));
  const currentImage = imageAttachments[safePageIdx];

  const safePdfIdx = Math.min(pdfIdx, Math.max(0, pdfAttachments.length - 1));
  const currentPdf = pdfAttachments[safePdfIdx];

  const pdfBlobUrl = useMemo(() => {
    if (!currentPdf?.data) return null;
    try {
      const binary = atob(currentPdf.data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: "application/pdf" });
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  }, [currentPdf]);

  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  const pct =
    submission.totalMarks > 0
      ? Math.round((submission.totalAwarded / submission.totalMarks) * 1000) /
        10
      : 0;

  function updateSingleCriterionMarks(criterionIdx: number, nextValue: number) {
    const nextBreakdown = submission.breakdown.map((b, i) => {
      if (i !== criterionIdx) return b;
      const clamped = Math.min(
        b.maxMarks,
        Math.max(0, Math.round(nextValue * 4) / 4)
      );
      return { ...b, awardedMarks: clamped };
    });
    const nextTotal =
      Math.round(
        nextBreakdown.reduce((sum, b) => sum + b.awardedMarks, 0) * 100
      ) / 100;

    onUpdateSubmission({
      ...submission,
      breakdown: nextBreakdown,
      totalAwarded: nextTotal,
      manuallyAdjusted: true,
    });
  }

  function updateBookletCriterionMarks(
    questionIdx: number,
    criterionIdx: number,
    nextValue: number
  ) {
    if (!submission.questionResults) return;
    const nextQuestions = submission.questionResults.map((qr, qIdx) => {
      if (qIdx !== questionIdx) return qr;
      const nextB = qr.breakdown.map((b, cIdx) => {
        if (cIdx !== criterionIdx) return b;
        const clamped = Math.min(
          b.maxMarks,
          Math.max(0, Math.round(nextValue * 4) / 4)
        );
        return { ...b, awardedMarks: clamped };
      });
      const qAwarded =
        Math.round(nextB.reduce((s, b) => s + b.awardedMarks, 0) * 100) / 100;
      return {
        ...qr,
        attempted: qAwarded > 0 ? true : qr.attempted,
        awardedMarks: qAwarded,
        breakdown: nextB,
      };
    });

    const limit =
      attemptLimit &&
      attemptLimit > 0 &&
      attemptLimit < nextQuestions.length
        ? attemptLimit
        : null;

    if (limit) {
      const ranked = nextQuestions
        .map((q, idx) => ({ idx, score: q.awardedMarks, attempted: q.attempted }))
        .sort((a, b) => {
          if (a.attempted !== b.attempted) return a.attempted ? -1 : 1;
          return b.score - a.score;
        });
      const counted = new Set(ranked.slice(0, limit).map((r) => r.idx));
      nextQuestions.forEach((q, idx) => {
        q.countedInTotal = counted.has(idx);
      });
    }

    const nextTotal =
      Math.round(
        nextQuestions
          .filter((q) => q.countedInTotal)
          .reduce((s, q) => s + q.awardedMarks, 0) * 100
      ) / 100;

    onUpdateSubmission({
      ...submission,
      questionResults: nextQuestions,
      breakdown: nextQuestions.flatMap((q) => q.breakdown),
      totalAwarded: nextTotal,
      manuallyAdjusted: true,
    });
  }

  function setStatus(status: SubmissionStatus) {
    onUpdateSubmission({ ...submission, status });
  }

  async function handleCopyReport() {
    try {
      await navigator.clipboard.writeText(formatStudentReportText(submission));
      onNotify("success", "Student report copied to clipboard.");
    } catch {
      onNotify("error", "Clipboard access blocked by browser.");
    }
  }

  function handlePrintSlip() {
    document.body.setAttribute("data-print-mode", "slip");
    const cleanup = () => {
      document.body.removeAttribute("data-print-mode");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 1000);
  }

  const canRegrade =
    Boolean(onRegrade) &&
    (Boolean(submission.answerText.trim()) ||
      Boolean(submission.transcription.trim()) ||
      submission.attachments.some((a) => Boolean(a.data)));

  const isBooklet =
    Boolean(submission.questionResults) &&
    (submission.questionResults?.length || 0) > 0;

  return (
    <>
      {/* Printable Individual Student Report Slip (explicit white print surface) */}
      <div className="hidden print-slip-only p-8 bg-white text-slate-900 space-y-5">
        <div className="border-b border-slate-300 pb-4 flex items-baseline justify-between">
          <div>
            <h1 className="text-xl font-bold">
              {submission.studentName || "Unnamed Student"}
              {submission.rollNumber ? ` (${submission.rollNumber})` : ""}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {submission.questionSnapshot}
            </p>
          </div>
          <div className="text-right">
            <div className="font-mono-tabular text-2xl font-bold">
              {submission.totalAwarded} / {submission.totalMarks}
            </div>
            <div className="font-mono-tabular text-xs text-slate-600">
              {pct}% · {new Date(submission.gradedAt).toLocaleDateString()}
            </div>
          </div>
        </div>

        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-300 text-xs font-semibold text-slate-600">
              <th className="py-2 pr-4">Criterion</th>
              <th className="py-2 pr-4">Rationale</th>
              <th className="py-2 text-right">Marks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {submission.breakdown.map((b, i) => (
              <tr key={`${b.criterionId}-${i}`}>
                <td className="py-2 pr-4 font-medium align-top">
                  {b.questionLabel ? `${b.questionLabel}: ` : ""}
                  {b.criterionTitle}
                </td>
                <td className="py-2 pr-4 text-xs text-slate-700 align-top">
                  {b.rationale}
                </td>
                <td className="py-2 text-right font-mono-tabular font-semibold align-top whitespace-nowrap">
                  {b.awardedMarks} / {b.maxMarks}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {submission.overallFeedback && (
          <div className="pt-2 border-t border-slate-300 text-sm">
            <span className="font-semibold">Feedback: </span>
            <span>{submission.overallFeedback}</span>
          </div>
        )}
      </div>

      {/* Interactive Review Workspace */}
      <motion.section
        key={submission.id}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        aria-label="Grading verification and mark override"
        className="no-print print-hide-on-slip bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden studio-card-3d"
      >
        {/* Top Review Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg inline-flex items-center gap-1 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label="Student name"
                value={submission.studentName}
                onChange={(e) =>
                  onUpdateSubmission({
                    ...submission,
                    studentName: e.target.value,
                  })
                }
                placeholder="Student Name"
                className="h-9 px-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white dark:focus:bg-slate-900 w-44"
              />
              <input
                type="text"
                aria-label="Roll number"
                value={submission.rollNumber}
                onChange={(e) =>
                  onUpdateSubmission({
                    ...submission,
                    rollNumber: e.target.value,
                  })
                }
                placeholder="Roll No."
                className="h-9 px-2.5 text-sm font-mono-tabular text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white dark:focus:bg-slate-900 w-28"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              {submission.status === "approved" ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approved
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Needs review
                </span>
              )}
              {submission.manuallyAdjusted && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-600 dark:text-slate-400">
                    Adjusted by teacher
                  </span>
                </>
              )}
              {submission.confidence !== "high" && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-amber-700 dark:text-amber-400 font-medium">
                    {submission.confidence === "low"
                      ? "Low scan clarity"
                      : "Medium scan clarity"}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Score Gauge + Report Slip Actions */}
          <div className="flex items-center gap-4 shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyReport}
                className="h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg inline-flex items-center gap-1 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Slip
              </button>
              <button
                type="button"
                onClick={handlePrintSlip}
                className="h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg inline-flex items-center gap-1 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Slip
              </button>
            </div>

            <div className="flex items-center gap-3 pl-2 border-l border-slate-200 dark:border-slate-800">
              <div className="text-right">
                <div className="flex items-baseline justify-end gap-1">
                  <span className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {submission.totalAwarded}
                  </span>
                  <span className="font-mono-tabular text-sm text-slate-500 dark:text-slate-400">
                    / {submission.totalMarks}
                  </span>
                </div>
                <span className="block font-mono-tabular text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Total Marks
                </span>
              </div>
              <ScoreGauge
                awarded={submission.totalAwarded}
                total={submission.totalMarks}
                size={56}
              />
            </div>
          </div>
        </div>

        {/* Illegible warning banner */}
        {submission.illegibleNote && (
          <div className="px-5 sm:px-6 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{submission.illegibleNote}</span>
          </div>
        )}

        {/* Duplicate / Copy Similarity Alert */}
        {similarityMatches.length > 0 && !submission.dismissedSimilarityWarning && (
          <div className="px-5 sm:px-6 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                High answer similarity ({similarityMatches[0].similarityPct}%)
                detected with{" "}
                <span className="font-semibold">
                  {similarityMatches[0].otherStudentName}
                </span>{" "}
                ({similarityMatches[0].otherRollNumber}).
              </span>
            </div>
            <div className="flex items-center gap-2">
              {onInspectOther && (
                <button
                  type="button"
                  onClick={() =>
                    onInspectOther(similarityMatches[0].otherSubmissionId)
                  }
                  className="font-semibold text-amber-900 dark:text-amber-200 underline underline-offset-2 hover:text-amber-700 dark:hover:text-amber-100"
                >
                  Open match
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onUpdateSubmission({
                    ...submission,
                    dismissedSimilarityWarning: true,
                  })
                }
                className="text-amber-800 dark:text-amber-300 hover:text-amber-950 dark:hover:text-white"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Side-by-Side Split Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
          {/* Left: Scanned Answer Sheet Lightbox / PDF / Transcription */}
          <div className="lg:col-span-5 flex flex-col bg-slate-100/70 dark:bg-slate-950/60">
            <div className="px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {imageAttachments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLeftTab("sheet")}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                      leftTab === "sheet"
                        ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    Images ({imageAttachments.length})
                  </button>
                )}
                {pdfAttachments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLeftTab("pdf")}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                      leftTab === "pdf"
                        ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    PDF ({pdfAttachments.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLeftTab("transcription")}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    leftTab === "transcription"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Transcription
                </button>
              </div>

              {leftTab === "sheet" && currentImage && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() =>
                      setZoom((z) =>
                        Math.max(0.6, Math.round((z - 0.2) * 10) / 10)
                      )
                    }
                    className="h-8 w-8 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300 w-10 text-center">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() =>
                      setZoom((z) =>
                        Math.min(2.4, Math.round((z + 0.2) * 10) / 10)
                      )
                    }
                    className="h-8 w-8 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Rotate 90 degrees"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                    className="h-8 w-8 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="p-4 flex-1 min-h-[380px] max-h-[640px] overflow-auto">
              {leftTab === "sheet" && currentImage ? (
                <div className="flex flex-col gap-3">
                  {/* Archival Dark Lightbox Frame */}
                  <div className="w-full overflow-auto rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-900 dark:bg-black p-3 shadow-inner">
                    <div
                      className="flex justify-center mx-auto"
                      style={{
                        width: `${zoom * 100}%`,
                        minWidth: "100%",
                      }}
                    >
                      <img
                        src={currentImage.previewUrl}
                        alt={currentImage.name || "Student answer sheet"}
                        referrerPolicy="no-referrer"
                        style={{
                          transform:
                            rotation !== 0 ? `rotate(${rotation}deg)` : undefined,
                        }}
                        className="w-full h-auto block rounded bg-white shadow-md transition-transform duration-150"
                      />
                    </div>
                  </div>
                  {imageAttachments.length > 1 && (
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={safePageIdx === 0}
                        onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
                        className="h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded disabled:opacity-40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                        Page {safePageIdx + 1} / {imageAttachments.length}
                      </span>
                      <button
                        type="button"
                        disabled={safePageIdx === imageAttachments.length - 1}
                        onClick={() =>
                          setPageIdx((p) =>
                            Math.min(imageAttachments.length - 1, p + 1)
                          )
                        }
                        className="h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded disabled:opacity-40"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ) : leftTab === "pdf" && pdfBlobUrl ? (
                <div className="space-y-3 h-full flex flex-col">
                  <iframe
                    title={currentPdf?.name || "PDF Answer Sheet"}
                    src={pdfBlobUrl}
                    className="w-full h-[480px] rounded border border-slate-200 dark:border-slate-700 bg-white"
                  />
                  {pdfAttachments.length > 1 && (
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={safePdfIdx === 0}
                        onClick={() => setPdfIdx((p) => Math.max(0, p - 1))}
                        className="h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded disabled:opacity-40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                        PDF {safePdfIdx + 1} / {pdfAttachments.length}
                      </span>
                      <button
                        type="button"
                        disabled={safePdfIdx === pdfAttachments.length - 1}
                        onClick={() =>
                          setPdfIdx((p) =>
                            Math.min(pdfAttachments.length - 1, p + 1)
                          )
                        }
                        className="h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded disabled:opacity-40"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
                  {submission.attachments.some(
                    (a) => a.mimeType === "application/pdf"
                  ) && (
                    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 pb-2 border-b border-slate-200 dark:border-slate-800">
                      <FileText className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      <span>
                        PDF attached:{" "}
                        {submission.attachments
                          .filter((a) => a.mimeType === "application/pdf")
                          .map((a) => a.name)
                          .join(", ")}
                      </span>
                    </div>
                  )}
                  <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed font-normal">
                    {submission.transcription ||
                      submission.answerText ||
                      "No transcription available."}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right: Criterion Breakdown (Booklet or Single) + Teacher Mark Override */}
          <div className="lg:col-span-7 flex flex-col bg-white dark:bg-slate-900">
            {isBooklet && submission.questionResults ? (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {submission.questionResults.map((qr, qIdx) => (
                  <div
                    key={qr.questionId || qIdx}
                    className="bg-white dark:bg-slate-900"
                  >
                    <div className="px-5 py-3 bg-slate-50/90 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {qr.questionLabel}
                          </span>
                          {!qr.attempted && (
                            <>
                              <span
                                className="text-slate-300 dark:text-slate-600"
                                aria-hidden="true"
                              >
                                ·
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">
                                Not attempted
                              </span>
                            </>
                          )}
                          {qr.attempted && !qr.countedInTotal && (
                            <>
                              <span
                                className="text-slate-300 dark:text-slate-600"
                                aria-hidden="true"
                              >
                                ·
                              </span>
                              <span className="text-amber-700 dark:text-amber-400 font-medium">
                                Excluded (best-of limit)
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                          {qr.questionText}
                        </p>
                      </div>
                      <span
                        className={`font-mono-tabular text-sm font-bold shrink-0 ${
                          qr.countedInTotal
                            ? "text-slate-900 dark:text-slate-100"
                            : "text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {qr.awardedMarks} / {qr.maxMarks}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {qr.breakdown.map((item, cIdx) => {
                        const isFull = item.awardedMarks >= item.maxMarks;
                        const isZero = item.awardedMarks <= 0;
                        return (
                          <div
                            key={`${item.criterionId}-${cIdx}`}
                            className="p-4 sm:px-6 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="flex-1 min-w-[200px]">
                                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {item.criterionTitle}
                                </h3>
                                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                                  {item.rationale}
                                </p>
                                {item.evidenceQuote && (
                                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 italic">
                                    Evidence: &ldquo;{item.evidenceQuote}&rdquo;
                                  </p>
                                )}
                              </div>

                              <div className="shrink-0">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    aria-label={`Decrease marks for ${item.criterionTitle}`}
                                    onClick={() =>
                                      updateBookletCriterionMarks(
                                        qIdx,
                                        cIdx,
                                        item.awardedMarks - 0.5
                                      )
                                    }
                                    disabled={item.awardedMarks <= 0}
                                    className="h-8 w-8 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md disabled:opacity-35 transition-colors"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>

                                  <BreakdownMarkInput
                                    value={item.awardedMarks}
                                    max={item.maxMarks}
                                    ariaLabel={`Awarded marks for ${item.criterionTitle}`}
                                    isFull={isFull}
                                    isZero={isZero}
                                    onCommit={(val) =>
                                      updateBookletCriterionMarks(
                                        qIdx,
                                        cIdx,
                                        val
                                      )
                                    }
                                  />

                                  <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 px-0.5">
                                    / {item.maxMarks}
                                  </span>

                                  <button
                                    type="button"
                                    aria-label={`Increase marks for ${item.criterionTitle}`}
                                    onClick={() =>
                                      updateBookletCriterionMarks(
                                        qIdx,
                                        cIdx,
                                        item.awardedMarks + 0.5
                                      )
                                    }
                                    disabled={item.awardedMarks >= item.maxMarks}
                                    className="h-8 w-8 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md disabled:opacity-35 transition-colors"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <CriterionMeter
                                  awarded={item.awardedMarks}
                                  max={item.maxMarks}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {submission.breakdown.map((item, idx) => {
                  const isFull = item.awardedMarks >= item.maxMarks;
                  const isZero = item.awardedMarks <= 0;
                  return (
                    <div
                      key={`${item.criterionId}-${idx}`}
                      className="p-4 sm:px-6 space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex-1 min-w-[200px]">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular text-xs text-slate-400 dark:text-slate-500">
                              {idx + 1}.
                            </span>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {item.criterionTitle}
                            </h3>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                            {item.rationale}
                          </p>
                          {item.evidenceQuote && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 italic">
                              Evidence: &ldquo;{item.evidenceQuote}&rdquo;
                            </p>
                          )}
                        </div>

                        <div className="shrink-0">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Decrease marks for ${item.criterionTitle}`}
                              onClick={() =>
                                updateSingleCriterionMarks(
                                  idx,
                                  item.awardedMarks - 0.5
                                )
                              }
                              disabled={item.awardedMarks <= 0}
                              className="h-8 w-8 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md disabled:opacity-35 transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>

                            <BreakdownMarkInput
                              value={item.awardedMarks}
                              max={item.maxMarks}
                              ariaLabel={`Awarded marks for ${item.criterionTitle}`}
                              isFull={isFull}
                              isZero={isZero}
                              onCommit={(val) =>
                                updateSingleCriterionMarks(idx, val)
                              }
                            />

                            <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 px-0.5">
                              / {item.maxMarks}
                            </span>

                            <button
                              type="button"
                              aria-label={`Increase marks for ${item.criterionTitle}`}
                              onClick={() =>
                                updateSingleCriterionMarks(
                                  idx,
                                  item.awardedMarks + 0.5
                                )
                              }
                              disabled={item.awardedMarks >= item.maxMarks}
                              className="h-8 w-8 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md disabled:opacity-35 transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <CriterionMeter
                            awarded={item.awardedMarks}
                            max={item.maxMarks}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Teacher Feedback Editor */}
            <div className="p-4 sm:px-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2">
              <label
                htmlFor="overall-feedback-edit"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Overall Feedback (included in CSV export & report slip)
              </label>
              <textarea
                id="overall-feedback-edit"
                rows={2}
                value={submission.overallFeedback}
                onChange={(e) =>
                  onUpdateSubmission({
                    ...submission,
                    overallFeedback: e.target.value,
                  })
                }
                className="w-full px-3 py-2 text-xs text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600 resize-y"
              />
            </div>

            {/* Review Footer Actions */}
            <div className="px-5 sm:px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStatus("approved")}
                  className={`h-10 px-3.5 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 ${
                    submission.status === "approved"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Approve Marks
                </button>
                <button
                  type="button"
                  onClick={() => setStatus("needs_review")}
                  className={`h-10 px-3.5 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 ${
                    submission.status === "needs_review"
                      ? "bg-amber-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                  Flag for Review
                </button>
                {canRegrade && onRegrade && (
                  <button
                    type="button"
                    disabled={regrading}
                    onClick={() => onRegrade(submission)}
                    title="Re-evaluate this paper using the active rubric in the Workbench"
                    className="h-10 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                  >
                    {regrading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Re-grade
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={onNextStudent}
                className="h-10 px-5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg studio-btn-3d inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                Next Student
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </motion.section>
    </>
  );
}
