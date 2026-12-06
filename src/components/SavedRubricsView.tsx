import { useRef, useState } from "react";
import { Copy, Download, FolderOpen, Link2, Trash2, Upload } from "lucide-react";
import type { ExamRubric, GradedSubmission } from "../types.ts";
import {
  encodeRubricShareUrl,
  exportBackupJson,
  parseBackupJson,
} from "../utils/fileHelpers.ts";

interface SavedRubricsViewProps {
  exams: ExamRubric[];
  activeExamId: string;
  submissions: GradedSubmission[];
  onLoadExam: (examId: string) => void;
  onDuplicateExam: (examId: string) => void;
  onDeleteExam: (examId: string) => void;
  onImportBackup: (
    importedExams: ExamRubric[],
    importedSubmissions: GradedSubmission[]
  ) => void;
  onNotify: (type: "success" | "error", message: string) => void;
}

export function SavedRubricsView({
  exams,
  activeExamId,
  submissions,
  onLoadExam,
  onDuplicateExam,
  onDeleteExam,
  onImportBackup,
  onNotify,
}: SavedRubricsViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [includeImages, setIncludeImages] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  async function handleImportFile(file: File) {
    try {
      const text = await file.text();
      const pack = parseBackupJson(text);
      onImportBackup(pack.exams, pack.submissions);
    } catch (err) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Could not import backup."
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 studio-card-3d">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Saved Exam Rubrics &amp; Backup
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Reuse marking schemes across classes, or export/import a `.json` backup to share with co-teachers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={includeImages}
              onChange={(e) => setIncludeImages(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 text-sky-600 focus:ring-sky-600"
            />
            Include scanned images
          </label>

          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportFile(f);
              e.target.value = "";
            }}
          />

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="h-10 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <Upload className="w-4 h-4" />
            Import Backup
          </button>

          <button
            type="button"
            onClick={() => exportBackupJson(exams, submissions, includeImages)}
            disabled={exams.length === 0 && submissions.length === 0}
            className="h-10 px-4 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg inline-flex items-center gap-2 disabled:opacity-45 whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-4 h-4" />
            Export Backup (.json)
          </button>
        </div>
      </div>

      {exams.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-14 px-6 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No saved rubrics yet. Create one in the Workbench or import a `.json` backup above.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 studio-card-3d">
          {exams.map((exam) => {
            const count = submissions.filter((s) => s.examId === exam.id).length;
            const isCurrent = exam.id === activeExamId;
            return (
              <div
                key={exam.id}
                className="p-5 flex flex-wrap items-start justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex-1 min-w-[240px] space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {exam.mode === "booklet"
                        ? `Booklet (${exam.questions.length} Qs)`
                        : "Single Question"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                      {exam.totalMarks} marks
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{exam.criteria.length} criteria</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{exam.strictness}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{count} graded</span>
                    {isCurrent && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-sky-700 dark:text-sky-400">
                          Active in Workbench
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {exam.title?.trim() || exam.question || "Untitled question"}
                  </h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoadExam(exam.id)}
                    className="h-9 px-3.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg inline-flex items-center gap-1.5 transition-colors"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const url = encodeRubricShareUrl(exam);
                      try {
                        await navigator.clipboard.writeText(url);
                        onNotify(
                          "success",
                          "Rubric share link copied! Anyone opening it gets this marking scheme."
                        );
                      } catch {
                        onNotify(
                          "error",
                          "Clipboard blocked by browser. Use Export Backup instead."
                        );
                      }
                    }}
                    aria-label="Share rubric link"
                    className="h-9 px-3 text-xs font-medium text-sky-700 dark:text-sky-300 hover:text-sky-900 dark:hover:text-white bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 hover:border-sky-300 dark:hover:border-sky-700 rounded-lg inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Share Link
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateExam(exam.id)}
                    aria-label="Duplicate rubric"
                    className="h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Duplicate
                  </button>
                  {confirmDeleteId === exam.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteExam(exam.id);
                          setConfirmDeleteId(null);
                        }}
                        className="h-9 px-2.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-9 px-2 text-xs text-slate-600 dark:text-slate-400"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label="Delete rubric"
                      onClick={() => setConfirmDeleteId(exam.id)}
                      className="h-9 w-9 inline-flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
