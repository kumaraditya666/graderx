import { useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  BatchQueueItem,
  ExamRubric,
  GradedSubmission,
} from "../types.ts";
import { processUploadedFile } from "../utils/fileHelpers.ts";
import { isExamValidForGrading } from "../utils/storage.ts";

interface BatchQueueViewProps {
  exam: ExamRubric;
  queue: BatchQueueItem[];
  submissions: GradedSubmission[];
  isRunningBatch: boolean;
  onAddQueueItems: (items: BatchQueueItem[]) => void;
  onUpdateQueueItem: (id: string, patch: Partial<BatchQueueItem>) => void;
  onRemoveQueueItem: (id: string) => void;
  onClearCompleted: () => void;
  onRunBatch: () => void;
  onStopBatch: () => void;
  onInspectSubmission: (submissionId: string) => void;
  onGoToWorkbench: () => void;
  onNotify: (type: "success" | "error", message: string) => void;
}

export function BatchQueueView({
  exam,
  queue,
  submissions,
  isRunningBatch,
  onAddQueueItems,
  onUpdateQueueItem,
  onRemoveQueueItem,
  onClearCompleted,
  onRunBatch,
  onStopBatch,
  onInspectSubmission,
  onGoToWorkbench,
  onNotify,
}: BatchQueueViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [showTextComposer, setShowTextComposer] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftRoll, setDraftRoll] = useState("");
  const [draftText, setDraftText] = useState("");
  const examReady = isExamValidForGrading(exam);

  const pendingCount = queue.filter(
    (q) => q.state === "pending" || q.state === "error"
  ).length;
  const doneCount = queue.filter((q) => q.state === "done").length;
  const progressPct =
    queue.length > 0 ? Math.round((doneCount / queue.length) * 100) : 0;

  async function handleFiles(files: FileList | File[]) {
    const arr = Array.from(files);
    if (arr.length === 0) return;

    try {
      const processed = await Promise.all(arr.map((f) => processUploadedFile(f)));
      const newItems: BatchQueueItem[] = processed.map((file) => ({
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studentName: "",
        rollNumber: "",
        answerText: "",
        attachments: [file],
        state: "pending",
      }));
      onAddQueueItems(newItems);
      onNotify("success", `Added ${newItems.length} answer sheet(s) to queue.`);
    } catch (err) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Failed to process files."
      );
    }
  }

  function handleAddTypedItem() {
    if (!draftText.trim()) return;
    const item: BatchQueueItem = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      studentName: draftName.trim(),
      rollNumber: draftRoll.trim(),
      answerText: draftText.trim(),
      attachments: [],
      state: "pending",
    };
    onAddQueueItems([item]);
    setDraftName("");
    setDraftRoll("");
    setDraftText("");
    setShowTextComposer(false);
    onNotify("success", "Typed answer added to queue.");
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4 studio-card-3d">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Batch Answer Grading Queue
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5 truncate max-w-2xl">
              {exam.question.trim() || exam.title?.trim()
                ? `Active rubric: ${exam.title?.trim() || exam.question}`
                : "No active question set. Set up a rubric in the Workbench first."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,application/pdf,.heic,.heif"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handleFiles(e.target.files);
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
                if (e.target.files?.length) handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <Upload className="w-4 h-4" />
              Add Papers
            </button>

            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="h-10 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Camera className="w-4 h-4" />
              Take Photo
            </button>

            <button
              type="button"
              onClick={() => setShowTextComposer((v) => !v)}
              className="h-10 px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Typed Answer
            </button>

            {doneCount > 0 && (
              <button
                type="button"
                onClick={onClearCompleted}
                disabled={isRunningBatch}
                className="h-10 px-3.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                Clear Completed
              </button>
            )}

            {isRunningBatch ? (
              <button
                type="button"
                onClick={onStopBatch}
                className="h-10 px-5 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop Batch
              </button>
            ) : (
              <button
                type="button"
                onClick={onRunBatch}
                disabled={pendingCount === 0 || !examReady}
                className="h-10 px-5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg inline-flex items-center gap-2 disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap shrink-0 transition-colors"
              >
                <Play className="w-4 h-4" />
                Grade All Pending ({pendingCount})
              </button>
            )}
          </div>
        </div>

        {queue.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>
                {isRunningBatch
                  ? "Evaluating queued answer sheets..."
                  : "Queue progress"}
              </span>
              <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                {doneCount} / {queue.length} graded ({progressPct}%)
              </span>
            </div>
            <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-600 dark:bg-sky-400 rounded-full transition-[width] duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Inline Typed Answer Composer */}
      {showTextComposer && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Student Name (optional)"
              className="h-10 px-3 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
            />
            <input
              type="text"
              value={draftRoll}
              onChange={(e) => setDraftRoll(e.target.value)}
              placeholder="Roll Number (optional)"
              className="h-10 px-3 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
            />
          </div>
          <textarea
            rows={3}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder="Paste student's answer text..."
            className="w-full px-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowTextComposer(false)}
              className="h-9 px-3 text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!draftText.trim()}
              onClick={handleAddTypedItem}
              className="h-9 px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg disabled:opacity-45"
            >
              Add to Queue
            </button>
          </div>
        </div>
      )}

      {/* Rubric missing notice */}
      {!examReady && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900 dark:text-amber-200">
          <span>
            Please configure a question and at least one rubric criterion before running batch grading.
          </span>
          <button
            type="button"
            onClick={onGoToWorkbench}
            className="h-9 px-3 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-lg hover:bg-amber-100/60 dark:hover:bg-amber-900/40"
          >
            Go to Workbench
          </button>
        </div>
      )}

      {/* Queue List */}
      {queue.length === 0 ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
          }}
          className="bg-white dark:bg-slate-900 bg-dot-grid border border-dashed border-slate-300 dark:border-slate-700 rounded-xl py-16 px-6 text-center space-y-3"
        >
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Drop a stack of student answer sheets here
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Upload multiple photos or PDFs at once. Each file becomes a student submission that gets transcribed, scored against your rubric, and added to the Gradebook.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-10 px-5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg inline-flex items-center gap-2 transition-colors"
          >
            <Upload className="w-4 h-4" />
            Select Answer Sheets
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden studio-card-3d">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Paper</th>
                  <th className="py-3 px-4">Student Name (Optional)</th>
                  <th className="py-3 px-4">Roll No. (Optional)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {queue.map((item) => {
                  const firstFile = item.attachments[0];
                  const linkedSub = item.submissionId
                    ? submissions.find((s) => s.id === item.submissionId)
                    : undefined;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {firstFile?.previewUrl ? (
                            <img
                              src={firstFile.previewUrl}
                              alt={firstFile.name}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 object-cover rounded border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                            </div>
                          )}
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate max-w-[160px]">
                            {firstFile?.name ||
                              item.answerText.slice(0, 32) ||
                              "Typed entry"}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <input
                          type="text"
                          disabled={item.state === "grading" || item.state === "done"}
                          value={
                            linkedSub
                              ? linkedSub.studentName
                              : item.studentName
                          }
                          onChange={(e) =>
                            onUpdateQueueItem(item.id, {
                              studentName: e.target.value,
                            })
                          }
                          placeholder="Auto-detect"
                          className="w-40 h-9 px-2.5 text-sm text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white dark:focus:bg-slate-900 disabled:bg-transparent disabled:border-transparent"
                        />
                      </td>

                      <td className="py-3 px-4">
                        <input
                          type="text"
                          disabled={item.state === "grading" || item.state === "done"}
                          value={
                            linkedSub ? linkedSub.rollNumber : item.rollNumber
                          }
                          onChange={(e) =>
                            onUpdateQueueItem(item.id, {
                              rollNumber: e.target.value,
                            })
                          }
                          placeholder="Auto-detect"
                          className="w-28 h-9 px-2.5 text-sm font-mono-tabular text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:ring-2 focus:ring-sky-600 focus:bg-white dark:focus:bg-slate-900 disabled:bg-transparent disabled:border-transparent"
                        />
                      </td>

                      <td className="py-3 px-4">
                        {item.state === "pending" && (
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                            Queued
                          </span>
                        )}
                        {item.state === "grading" && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-400">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Grading...
                          </span>
                        )}
                        {item.state === "done" && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Graded
                          </span>
                        )}
                        {item.state === "error" && (
                          <span
                            title={item.errorMessage}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400"
                          >
                            <AlertCircle className="w-3.5 h-3.5" />
                            {item.errorMessage || "Failed"}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                        {linkedSub
                          ? `${linkedSub.totalAwarded} / ${linkedSub.totalMarks}`
                          : "—"}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {linkedSub && (
                            <button
                              type="button"
                              onClick={() => onInspectSubmission(linkedSub.id)}
                              className="h-8 px-2.5 text-xs font-medium text-sky-700 dark:text-sky-300 hover:text-sky-800 dark:hover:text-sky-200 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/70 rounded inline-flex items-center gap-1 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Review
                            </button>
                          )}
                          {item.state === "error" && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQueueItem(item.id, {
                                  state: "pending",
                                  errorMessage: undefined,
                                })
                              }
                              aria-label="Reset failed item"
                              className="h-8 w-8 inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={item.state === "grading"}
                            onClick={() => onRemoveQueueItem(item.id)}
                            aria-label="Remove from queue"
                            className="h-8 w-8 inline-flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded disabled:opacity-35 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
