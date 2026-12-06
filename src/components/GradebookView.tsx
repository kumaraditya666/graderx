import { useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  Eye,
  Printer,
  Search,
  Trash2,
} from "lucide-react";
import type { GradedSubmission, SimilarityMatch } from "../types.ts";
import { exportSubmissionsToCsv } from "../utils/fileHelpers.ts";

interface GradebookViewProps {
  activeExamId: string;
  submissions: GradedSubmission[];
  similarityMap: Record<string, SimilarityMatch[]>;
  onInspectSubmission: (submissionId: string) => void;
  onDeleteSubmission: (submissionId: string) => void;
  onToggleStatus: (submissionId: string) => void;
  onGoToWorkbench: () => void;
}

export function GradebookView({
  activeExamId,
  submissions,
  similarityMap,
  onInspectSubmission,
  onDeleteSubmission,
  onToggleStatus,
  onGoToWorkbench,
}: GradebookViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "approved" | "needs_review" | "flagged_copy"
  >("all");
  const [examScope, setExamScope] = useState<"active" | "all">("all");
  const [showInsights, setShowInsights] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const scoped = useMemo(() => {
    return submissions.filter((s) => {
      if (examScope === "active" && s.examId !== activeExamId) return false;
      if (statusFilter === "approved" && s.status !== "approved") return false;
      if (statusFilter === "needs_review" && s.status !== "needs_review")
        return false;
      if (statusFilter === "flagged_copy") {
        const matches = similarityMap[s.id] || [];
        if (matches.length === 0 || s.dismissedSimilarityWarning) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${s.studentName} ${s.rollNumber} ${s.questionSnapshot}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [submissions, examScope, activeExamId, statusFilter, search, similarityMap]);

  const metrics = useMemo(() => {
    if (scoped.length === 0) {
      return { count: 0, avgPct: 0, highestPct: 0, reviewCount: 0 };
    }
    const pcts = scoped.map((s) =>
      s.totalMarks > 0 ? (s.totalAwarded / s.totalMarks) * 100 : 0
    );
    const avgPct =
      Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10;
    const highestPct = Math.round(Math.max(...pcts) * 10) / 10;
    const reviewCount = scoped.filter((s) => s.status === "needs_review").length;
    return { count: scoped.length, avgPct, highestPct, reviewCount };
  }, [scoped]);

  // Score Distribution Histogram buckets
  const distribution = useMemo(() => {
    const bands = [
      {
        label: "0 – 49%",
        sublabel: "Needs support",
        count: 0,
        barColor: "bg-red-500 dark:bg-red-400",
        textColor: "text-red-700 dark:text-red-400",
      },
      {
        label: "50 – 69%",
        sublabel: "Developing",
        count: 0,
        barColor: "bg-amber-500 dark:bg-amber-400",
        textColor: "text-amber-700 dark:text-amber-400",
      },
      {
        label: "70 – 89%",
        sublabel: "Proficient",
        count: 0,
        barColor: "bg-sky-600 dark:bg-sky-400",
        textColor: "text-sky-700 dark:text-sky-400",
      },
      {
        label: "90 – 100%",
        sublabel: "Distinction",
        count: 0,
        barColor: "bg-emerald-600 dark:bg-emerald-400",
        textColor: "text-emerald-700 dark:text-emerald-400",
      },
    ];

    for (const sub of scoped) {
      const pct =
        sub.totalMarks > 0 ? (sub.totalAwarded / sub.totalMarks) * 100 : 0;
      if (pct < 50) bands[0].count += 1;
      else if (pct < 70) bands[1].count += 1;
      else if (pct < 90) bands[2].count += 1;
      else bands[3].count += 1;
    }

    const maxCount = Math.max(1, ...bands.map((b) => b.count));
    return bands.map((b) => ({
      ...b,
      sharePct:
        scoped.length > 0 ? Math.round((b.count / scoped.length) * 100) : 0,
      heightPct: b.count > 0 ? Math.max(12, Math.round((b.count / maxCount) * 100)) : 4,
    }));
  }, [scoped]);

  // Per-criterion class insights across scoped submissions
  const criterionInsights = useMemo(() => {
    if (scoped.length === 0) return [];
    const buckets = new Map<
      string,
      { label: string; totalAwarded: number; totalMax: number; lowCount: number; count: number }
    >();

    for (const sub of scoped) {
      for (const b of sub.breakdown) {
        if (b.maxMarks <= 0) continue;
        const key = b.questionLabel
          ? `${b.questionLabel}: ${b.criterionTitle}`
          : b.criterionTitle;
        const entry = buckets.get(key) || {
          label: key,
          totalAwarded: 0,
          totalMax: 0,
          lowCount: 0,
          count: 0,
        };
        entry.totalAwarded += b.awardedMarks;
        entry.totalMax += b.maxMarks;
        if (b.awardedMarks / b.maxMarks < 0.5) {
          entry.lowCount += 1;
        }
        entry.count += 1;
        buckets.set(key, entry);
      }
    }

    return Array.from(buckets.values())
      .map((item) => {
        const avgPct =
          item.totalMax > 0
            ? Math.round((item.totalAwarded / item.totalMax) * 1000) / 10
            : 0;
        return {
          ...item,
          avgPct,
        };
      })
      .sort((a, b) => a.avgPct - b.avgPct);
  }, [scoped]);

  return (
    <div className="space-y-6">
      {/* Header & Export Toolbar */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 studio-card-3d">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Gradebook
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Persistent ledger of evaluated scripts, score distribution, class weak-spot insights, and similarity checks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={scoped.length === 0}
            className="h-10 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg inline-flex items-center gap-2 disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors"
          >
            <Printer className="w-4 h-4" />
            Print Marksheet
          </button>

          <button
            type="button"
            onClick={() => exportSubmissionsToCsv(scoped)}
            disabled={scoped.length === 0}
            className="h-10 px-5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg inline-flex items-center gap-2 disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Print Title */}
      <div className="hidden print-only mb-4">
        <h1 className="text-2xl font-bold">MarkFlow Grader — Class Marksheet</h1>
        <p className="text-sm text-slate-600">
          Generated {new Date().toLocaleDateString()} · {scoped.length} students
        </p>
      </div>

      {/* Summary Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Graded Papers
          </p>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {metrics.count}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Class Average
          </p>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {metrics.avgPct}%
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Highest Score
          </p>
          <p className="font-mono-tabular text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
            {metrics.highestPct}%
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Needs Review
          </p>
          <p className="font-mono-tabular text-2xl font-bold text-amber-700 dark:text-amber-400 mt-1">
            {metrics.reviewCount}
          </p>
        </div>
      </div>

      {/* Class Analytics: Distribution Histogram + Criterion Insights */}
      {scoped.length > 0 && (
        <section
          aria-label="Class analytics and score distribution"
          className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 studio-card-3d"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Class Performance &amp; Score Distribution
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                · {scoped.length} script{scoped.length === 1 ? "" : "s"} in scope
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowInsights((v) => !v)}
              className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              {showInsights ? "Hide" : "Show"}
            </button>
          </div>

          {showInsights && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-1">
              {/* Score Distribution Histogram */}
              <div className="lg:col-span-5 flex flex-col justify-between bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 rounded-lg p-4 space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Score Bands
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Student count per band
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-3 items-end h-28 pt-2">
                  {distribution.map((band) => (
                    <div
                      key={band.label}
                      className="h-full flex flex-col items-center justify-end gap-1.5"
                    >
                      <span
                        className={`font-mono-tabular text-xs font-bold ${band.textColor}`}
                      >
                        {band.count}
                      </span>
                      <div className="w-full flex-1 flex items-end bg-slate-200/60 dark:bg-slate-800/70 rounded-md overflow-hidden p-0.5">
                        <div
                          className={`w-full rounded-sm transition-[height] duration-300 ${band.barColor}`}
                          style={{ height: `${band.heightPct}%` }}
                          title={`${band.label}: ${band.count} student(s) (${band.sharePct}%)`}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-3 text-center border-t border-slate-200/70 dark:border-slate-800 pt-2">
                  {distribution.map((band) => (
                    <div key={band.label}>
                      <div className="font-mono-tabular text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                        {band.label}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {band.sublabel}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Per-Criterion Insights */}
              {criterionInsights.length > 0 && (
                <div className="lg:col-span-7 space-y-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      By Rubric Criterion
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Lowest scoring first — spots topics to reteach
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
                    {criterionInsights.map((item) => {
                      const barColor =
                        item.avgPct >= 75
                          ? "bg-emerald-600 dark:bg-emerald-400"
                          : item.avgPct >= 50
                          ? "bg-amber-500 dark:bg-amber-400"
                          : "bg-red-600 dark:bg-red-400";
                      const textColor =
                        item.avgPct >= 75
                          ? "text-emerald-700 dark:text-emerald-400"
                          : item.avgPct >= 50
                          ? "text-amber-700 dark:text-amber-400"
                          : "text-red-700 dark:text-red-400";
                      return (
                        <div key={item.label} className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {item.label}
                            </span>
                            <span className="font-mono-tabular shrink-0 text-slate-600 dark:text-slate-400">
                              <span className={`font-semibold ${textColor}`}>
                                {item.avgPct}% avg
                              </span>
                              <span
                                className="text-slate-300 dark:text-slate-700 mx-1.5"
                                aria-hidden="true"
                              >
                                ·
                              </span>
                              <span>
                                {item.lowCount}/{item.count} &lt;50%
                              </span>
                            </span>
                          </div>
                          <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{
                                width: `${Math.min(100, Math.max(2, item.avgPct))}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Filter Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, roll no, or question..."
            className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
            {(
              [
                { id: "all", label: "All Exams" },
                { id: "active", label: "Current Exam" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setExamScope(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  examScope === tab.id
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="inline-flex p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
            {(
              [
                { id: "all", label: "All Status" },
                { id: "approved", label: "Approved" },
                { id: "needs_review", label: "Needs Review" },
                { id: "flagged_copy", label: "Copy Match" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === tab.id
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table or Empty State */}
      {scoped.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-14 px-6 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No graded papers match this filter
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Grade an answer in the Workbench or upload a batch of scripts to populate your gradebook.
          </p>
          <button
            type="button"
            onClick={onGoToWorkbench}
            className="h-10 px-5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors"
          >
            Open Workbench
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden studio-card-3d">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Roll No.</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Question / Exam</th>
                  <th className="py-3 px-4 text-right">Marks</th>
                  <th className="py-3 px-4 text-right">%</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="no-print py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {scoped.map((sub) => {
                  const pct =
                    sub.totalMarks > 0
                      ? Math.round((sub.totalAwarded / sub.totalMarks) * 1000) /
                        10
                      : 0;
                  const matches =
                    !sub.dismissedSimilarityWarning
                      ? similarityMap[sub.id] || []
                      : [];
                  return (
                    <tr
                      key={sub.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono-tabular text-xs font-medium text-slate-700 dark:text-slate-300">
                        {sub.rollNumber || "—"}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {sub.studentName || "Unnamed Student"}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-[260px] truncate">
                        {sub.questionSnapshot}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                        {sub.totalAwarded} / {sub.totalMarks}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-xs font-medium text-slate-700 dark:text-slate-300">
                        {pct}%
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-0.5">
                          <button
                            type="button"
                            onClick={() => onToggleStatus(sub.id)}
                            className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
                              sub.status === "approved"
                                ? "text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300"
                                : "text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300"
                            }`}
                          >
                            {sub.status === "approved" ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Approved
                              </>
                            ) : (
                              <>
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Needs review
                              </>
                            )}
                          </button>
                          {matches.length > 0 && (
                            <div className="flex items-center gap-1 text-[11px] font-medium text-red-700 dark:text-red-400">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>
                                {matches[0].similarityPct}% match (
                                {matches[0].otherRollNumber !== "—"
                                  ? matches[0].otherRollNumber
                                  : matches[0].otherStudentName}
                                )
                              </span>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="no-print py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspectSubmission(sub.id)}
                            className="h-8 px-2.5 text-xs font-medium text-sky-700 dark:text-sky-300 hover:text-sky-800 dark:hover:text-sky-200 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/70 rounded inline-flex items-center gap-1 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Inspect
                          </button>

                          {confirmDeleteId === sub.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteSubmission(sub.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="h-8 px-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-8 px-2 text-xs text-slate-600 dark:text-slate-400"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label="Delete grade entry"
                              onClick={() => setConfirmDeleteId(sub.id)}
                              className="h-8 w-8 inline-flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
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
