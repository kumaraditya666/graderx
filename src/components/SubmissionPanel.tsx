import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Camera,
  FileText,
  ImagePlus,
  Loader2,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import type { AttachmentFile, ExamMode } from "../types.ts";
import {
  createSampleAnswerSheetAttachment,
  processUploadedFile,
} from "../utils/fileHelpers.ts";

interface SubmissionPanelProps {
  examMode: ExamMode;
  canGrade: boolean;
  grading: boolean;
  studentName: string;
  rollNumber: string;
  answerText: string;
  attachments: AttachmentFile[];
  onChangeStudentName: (v: string) => void;
  onChangeRollNumber: (v: string) => void;
  onChangeAnswerText: (v: string) => void;
  onAddAttachments: (files: AttachmentFile[]) => void;
  onRemoveAttachment: (id: string) => void;
  onQueueMultipleAsBatch: (files: AttachmentFile[]) => void;
  onGradeNow: () => void;
  onClearInput: () => void;
  onNotify: (type: "success" | "error", message: string) => void;
}

const GRADING_STEPS = [
  "Reading handwriting, diagrams, and equations...",
  "Matching student points against rubric criteria...",
  "Preparing evidence-backed marks and feedback...",
];

export function SubmissionPanel({
  examMode,
  canGrade,
  grading,
  studentName,
  rollNumber,
  answerText,
  attachments,
  onChangeStudentName,
  onChangeRollNumber,
  onChangeAnswerText,
  onAddAttachments,
  onRemoveAttachment,
  onQueueMultipleAsBatch,
  onGradeNow,
  onClearInput,
  onNotify,
}: SubmissionPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [multiFileMode, setMultiFileMode] = useState<"single_student" | "batch">(
    examMode === "booklet" ? "single_student" : "batch"
  );
  const [processingFiles, setProcessingFiles] = useState(false);
  const [gradingStepIdx, setGradingStepIdx] = useState(0);

  useEffect(() => {
    setMultiFileMode(examMode === "booklet" ? "single_student" : "batch");
  }, [examMode]);

  useEffect(() => {
    if (!grading) {
      setGradingStepIdx(0);
      return;
    }
    const interval = setInterval(() => {
      setGradingStepIdx((prev) =>
        prev < GRADING_STEPS.length - 1 ? prev + 1 : prev
      );
    }, 1800);
    return () => clearInterval(interval);
  }, [grading]);

  async function handleFiles(fileList: FileList | File[], forceSingle = false) {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setProcessingFiles(true);
    try {
      const processed = await Promise.all(
        incoming.map((f) => processUploadedFile(f))
      );

      if (!forceSingle && processed.length > 1 && multiFileMode === "batch") {
        onQueueMultipleAsBatch(processed);
      } else {
        onAddAttachments(processed);
      }
    } catch (err) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Failed to process file."
      );
    } finally {
      setProcessingFiles(false);
    }
  }

  function handleLoadSampleScript() {
    const sample = createSampleAnswerSheetAttachment();
    onAddAttachments([sample]);
    onNotify("success", "Sample handwritten answer sheet attached.");
  }

  const hasContent = answerText.trim().length > 0 || attachments.length > 0;

  return (
    <section
      aria-label="Student answer submission"
      className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5 transition-colors overflow-hidden studio-card-3d"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            2. Student Answer Sheet
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {examMode === "booklet"
              ? "Upload or snap all pages of a student's answer booklet—order doesn't matter."
              : "Drop handwritten photos or PDFs, snap a photo, paste with Ctrl+V, or type text."}
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadSampleScript}
          className="h-9 px-3 text-xs font-medium text-sky-700 dark:text-sky-300 hover:text-sky-800 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Try Sample Sheet
        </button>
      </div>

      {/* Optional Student Metadata */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="student-name-input"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
          >
            Student Name (auto-detected if on sheet)
          </label>
          <input
            id="student-name-input"
            type="text"
            value={studentName}
            onChange={(e) => onChangeStudentName(e.target.value)}
            placeholder="Optional — e.g. Aarav Sharma"
            className="w-full h-10 px-3 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600 placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
        </div>
        <div>
          <label
            htmlFor="roll-number-input"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
          >
            Roll Number / ID (optional)
          </label>
          <input
            id="roll-number-input"
            type="text"
            value={rollNumber}
            onChange={(e) => onChangeRollNumber(e.target.value)}
            placeholder="Optional — e.g. CS-204"
            className="w-full h-10 px-3 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600 placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
        </div>
      </div>

      {/* Architectural Dot-Grid Dropzone + Camera Snap */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            handleFiles(e.dataTransfer.files);
          }
        }}
        className={`relative border-2 border-dashed rounded-xl p-6 text-center transition-colors bg-dot-grid ${
          dragOver
            ? "border-sky-600 dark:border-sky-400 bg-sky-50/80 dark:bg-sky-950/40"
            : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-slate-50/70 dark:bg-slate-950/60"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,application/pdf,.heic,.heif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              handleFiles(e.target.files);
            }
            e.target.value = "";
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              handleFiles(e.target.files, true);
            }
            e.target.value = "";
          }}
        />

        <div className="flex flex-col items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xs flex items-center justify-center text-slate-700 dark:text-slate-200">
            {processingFiles ? (
              <Loader2 className="w-5 h-5 animate-spin text-sky-600 dark:text-sky-400" />
            ) : (
              <Upload className="w-5 h-5" />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-4 text-xs font-semibold text-white dark:text-slate-950 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-lg inline-flex items-center gap-1.5 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Sheets
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="h-9 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg inline-flex items-center gap-1.5 transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              Take Photo
            </button>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400">
            Drag & drop PNG, JPG, HEIC, or PDF, or press{" "}
            <kbd className="px-1.5 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-[11px] font-mono-tabular text-slate-800 dark:text-slate-200">
              Ctrl+V
            </kbd>{" "}
            to paste a screenshot.
          </p>
        </div>

        {/* Multi-file behavior toggle */}
        <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span>When dropping multiple files:</span>
          <div className="inline-flex p-0.5 bg-slate-200/80 dark:bg-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setMultiFileMode("batch")}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                multiFileMode === "batch"
                  ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              1 file = 1 student (Batch Queue)
            </button>
            <button
              type="button"
              onClick={() => setMultiFileMode("single_student")}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                multiFileMode === "single_student"
                  ? "bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              Multiple pages for 1 student
            </button>
          </div>
        </div>
      </div>

      {/* Attached Files Preview Strip */}
      {attachments.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {attachments.map((file, idx) => (
            <motion.div
              key={file.id}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="relative group border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-950"
            >
              {file.previewUrl ? (
                <img
                  src={file.previewUrl}
                  alt={file.name || `Page ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-28 object-cover"
                />
              ) : (
                <div className="w-full h-28 flex flex-col items-center justify-center gap-1 px-2 text-slate-600 dark:text-slate-400">
                  <FileText className="w-6 h-6 text-sky-600 dark:text-sky-400" />
                  <span className="text-xs font-medium truncate max-w-full">
                    {file.name}
                  </span>
                </div>
              )}
              <div className="px-2 py-1.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                  {file.name || `Page ${idx + 1}`}
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => onRemoveAttachment(file.id)}
                  className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 p-0.5 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          ))}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-full min-h-[112px] border border-dashed border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg flex flex-col items-center justify-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            <ImagePlus className="w-4 h-4" />
            Add page
          </button>
        </div>
      )}

      {/* Optional Text Answer Input */}
      <div>
        <label
          htmlFor="student-answer-text"
          className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
        >
          Typed / Pasted Answer Text (optional if image or PDF is attached)
        </label>
        <textarea
          id="student-answer-text"
          rows={4}
          value={answerText}
          onChange={(e) => onChangeAnswerText(e.target.value)}
          onKeyDown={(e) => {
            if (
              (e.metaKey || e.ctrlKey) &&
              e.key === "Enter" &&
              canGrade &&
              hasContent &&
              !grading
            ) {
              e.preventDefault();
              onGradeNow();
            }
          }}
          placeholder="Paste student's typed answer here, or leave blank when grading uploaded answer sheets..."
          className="w-full px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600 resize-y placeholder:text-slate-400 dark:placeholder:text-slate-500"
        />
      </div>

      {/* Live Multi-Step Evaluation Status Bar */}
      {grading && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="px-4 py-3 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 flex items-center gap-3"
        >
          <Loader2 className="w-4 h-4 animate-spin text-sky-600 dark:text-sky-400 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-sky-900 dark:text-sky-200">
              {GRADING_STEPS[gradingStepIdx]}
            </p>
          </div>
          <span className="font-mono-tabular text-[11px] text-sky-700 dark:text-sky-300 shrink-0">
            Step {gradingStepIdx + 1} / {GRADING_STEPS.length}
          </span>
        </motion.div>
      )}

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={onClearInput}
          disabled={!hasContent && !studentName && !rollNumber}
          className="h-10 px-3.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg transition-colors disabled:opacity-40 disabled:pointer-events-none"
        >
          Clear
        </button>

        <button
          type="button"
          onClick={onGradeNow}
          disabled={!canGrade || !hasContent || grading}
          className="h-11 px-6 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 rounded-lg studio-btn-3d inline-flex items-center gap-2 disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap shrink-0"
        >
          {grading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Evaluating...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              {examMode === "booklet" ? "Grade Booklet" : "Grade Answer"}
            </>
          )}
        </button>
      </div>
    </section>
  );
}
