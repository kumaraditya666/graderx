import { type ReactNode, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowRight,
  Check,
  FileCheck2,
  Layers,
  Minus,
  Play,
  ScanText,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import type { AppView } from "../types.ts";
import { Hero3DStage } from "./Hero3DStage.tsx";

interface TiltCard3DProps {
  children: ReactNode;
  className?: string;
}

function TiltCard3D({ children, className = "" }: TiltCard3DProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  function handleMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Math.round(-y * 5 * 10) / 10,
      ry: Math.round(x * 5 * 10) / 10,
    });
  }

  return (
    <div className={`perspective-stage ${className}`}>
      <div
        ref={cardRef}
        onPointerMove={handleMove}
        onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          transformStyle: "preserve-3d",
        }}
        className="h-full transition-transform duration-200 ease-out will-change-transform"
      >
        {children}
      </div>
    </div>
  );
}

interface LandingViewProps {
  theme: "light" | "dark";
  onStartWorkbench: () => void;
  onTrySampleExam: () => void;
  onNavigate: (view: AppView) => void;
}

const PROOF_METRICS = [
  {
    value: "0.25-mark",
    label: "Step Override Precision",
    detail: "Fine-tune any criterion with +0.5 / -0.5 nudges or exact decimals.",
  },
  {
    value: "Best K of N",
    label: "Booklet Attempt Rules",
    detail: "Automatically ranks and totals optional questions in any page order.",
  },
  {
    value: "Pairwise Check",
    label: "Copy-Similarity Detection",
    detail: "Flags overlapping student scripts locally via trigram + cosine matching.",
  },
  {
    value: "Zero Lock-In",
    label: "CSV, Print Slip & JSON",
    detail: "Export class marksheets, print student slips, or share rubric packs.",
  },
];

const COMPARISON_ROWS = [
  {
    capability: "Handwritten scripts, diagrams & equations (OCR)",
    others: "Fails on messy handwriting or skips drawn diagrams",
    markflow: "Multimodal vision reads cursive, arrows, formulas & tables directly",
  },
  {
    capability: "Out-of-order multi-question booklets",
    others: "Requires splitting into 1 question per upload",
    markflow: "Maps shuffled Q3, Q1, Q4 pages automatically to each rubric question",
  },
  {
    capability: "Optional exam rules (e.g. Attempt any 2 of 3)",
    others: "Manual total recalculation required",
    markflow: "Ranks attempted questions and updates Best-K totals live on override",
  },
  {
    capability: "Evidence-backed partial credit",
    others: "Opaque single score with generic prose",
    markflow: "Quotes student lines per criterion with scan-clarity confidence flags",
  },
  {
    capability: "Batch stack grading with pause & resume",
    others: "One paper at a time or locked batch runs",
    markflow: "Drop a folder of papers, auto-detect Roll No., pause/stop anytime",
  },
  {
    capability: "Cross-script copy similarity alerts",
    others: "Not included",
    markflow: "Instant local trigram + cosine overlap check with side-by-side compare",
  },
  {
    capability: "Privacy & offline persistence",
    others: "Data trapped in external account silos",
    markflow: "Stored locally in browser IndexedDB with portable .json backup",
  },
];

export function LandingView({
  theme,
  onStartWorkbench,
  onTrySampleExam,
  onNavigate,
}: LandingViewProps) {
  return (
    <div className="space-y-16 sm:space-y-20 pb-8">
      {/* 1. HERO SPLIT */}
      <section aria-label="Introduction" className="pt-2 sm:pt-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left Narrative */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col justify-center space-y-6"
          >
            <div className="space-y-4">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400 tracking-wide">
                Subjective Exam Studio · Built for Teachers &amp; Departments
              </p>

              <h1
                className="font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08]"
                style={{ fontSize: "clamp(2.25rem, 3.9vw, 3.45rem)" }}
              >
                Grade handwritten answer booklets in seconds, with rubric proof.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Scan your question paper, drop single scripts or full multi-question booklets in any order, enforce Best-K-of-N rules, catch copied answers, and export marksheets without manual data entry.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={onStartWorkbench}
                className="h-12 px-6 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 rounded-xl studio-btn-3d inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                Open Grading Workbench
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onTrySampleExam}
                className="h-12 px-5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-xl studio-btn-neutral-3d inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                Try Live Sample Exam
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-1">
              <span>PNG, JPG, HEIC &amp; multi-page PDF</span>
              <span aria-hidden="true">·</span>
              <span>Camera capture</span>
              <span aria-hidden="true">·</span>
              <span>Global Ctrl+V screenshot paste</span>
              <span aria-hidden="true">·</span>
              <span>No student account needed</span>
            </div>
          </motion.div>

          {/* Right Interactive 3D WebGL Stage */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 lg:h-full"
          >
            <Hero3DStage theme={theme} />
          </motion.div>
        </div>

        {/* 2. FULL-WIDTH 4-COLUMN PROOF STRIP */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PROOF_METRICS.map((item) => (
            <div
              key={item.label}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 studio-card-3d studio-card-3d-interactive"
            >
              <div className="font-mono-tabular text-lg font-bold text-sky-700 dark:text-sky-400">
                {item.value}
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                {item.label}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. ASYMMETRIC 3D BENTO CAPABILITIES */}
      <section aria-label="Capabilities built for teachers" className="space-y-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-medium text-sky-700 dark:text-sky-400">
            Capabilities Other Graders Miss
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Built around how teachers actually mark real answer sheets.
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Generic AI tools give you a paragraph and a single guess. MarkFlow mirrors your real marking scheme down to partial credit, optional questions, and class reteach insights.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 01 — Wide Feature */}
          <TiltCard3D className="lg:col-span-7">
            <div className="h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 studio-card-3d flex flex-col justify-between gap-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                    01. Multi-Question Booklets
                  </span>
                  <Layers className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Out-of-order scripts &amp; &ldquo;Attempt any K of N&rdquo; rules handled automatically
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  When a student writes Question 3 on page 1 and Question 1 on page 3, MarkFlow maps each answer back to its question, grades every attempted part, and counts only the highest-scoring K questions in the grand total.
                </p>
              </div>

              {/* 3D Layered Preview Strip */}
              <div className="grid grid-cols-3 gap-2.5 pt-2">
                {[
                  { q: "Q1 · Cell Structure", marks: "4.5 / 5", note: "Counted" },
                  { q: "Q2 · Osmosis Lab", marks: "2.0 / 5", note: "Excluded (Best 2/3)" },
                  { q: "Q3 · Calvin Cycle", marks: "5.0 / 5", note: "Counted" },
                ].map((row, idx) => (
                  <div
                    key={row.q}
                    className={`rounded-xl border p-3 text-xs transition-colors ${
                      idx === 1
                        ? "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/70"
                        : "bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {row.q}
                    </div>
                    <div className="font-mono-tabular font-bold text-sm text-slate-900 dark:text-white mt-1">
                      {row.marks}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        idx === 1
                          ? "text-amber-700 dark:text-amber-400 font-medium"
                          : "text-emerald-700 dark:text-emerald-400 font-medium"
                      }`}
                    >
                      {row.note}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </TiltCard3D>

          {/* 02 — Side Feature */}
          <TiltCard3D className="lg:col-span-5">
            <div className="h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 studio-card-3d flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                    02. Criterion Verification
                  </span>
                  <SlidersHorizontal className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Exact evidence quotes &amp; 0.25-mark teacher overrides
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Inspect the scanned sheet beside every rubric criterion, see the exact line quoted as proof, adjust marks by 0.25 or 0.5, or re-grade in one click if you tighten your rubric.
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Balanced Photosynthesis Equation
                  </span>
                  <span className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                    2.0 / 2.0
                  </span>
                </div>
                <p className="text-[11px] italic text-slate-600 dark:text-slate-400">
                  Evidence: &ldquo;6CO2 + 6H2O + sunlight -&gt; C6H12O6 + 6O2&rdquo;
                </p>
                <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full w-full bg-emerald-500 dark:bg-emerald-400 rounded-full" />
                </div>
              </div>
            </div>
          </TiltCard3D>

          {/* 03 — Side Feature */}
          <TiltCard3D className="lg:col-span-5">
            <div className="h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 studio-card-3d flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                    03. Paper-to-Rubric OCR
                  </span>
                  <ScanText className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Snap your printed question paper to build the marking scheme
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Don&apos;t type criteria from scratch. Upload a photo or PDF of your exam paper and MarkFlow extracts questions, marks, and balanced criterion weights in seconds.
                </p>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3 flex items-center justify-between">
                <span>Lenient · Balanced · Strict modes</span>
                <button
                  type="button"
                  onClick={onStartWorkbench}
                  className="font-semibold text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                >
                  Build rubric
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </TiltCard3D>

          {/* 04 — Wide Feature */}
          <TiltCard3D className="lg:col-span-7">
            <div className="h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 studio-card-3d flex flex-col justify-between gap-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                    04. Academic Integrity &amp; Batch Control
                  </span>
                  <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Pairwise copy-similarity detection + unstoppable batch queue
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Drop an entire stack of scanned sheets into the Batch Queue—student names and roll numbers are auto-detected right off the page. Every graded paper is cross-checked locally for high trigram + cosine similarity against peers.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/70 px-4 py-3 text-xs">
                <span className="font-medium text-amber-900 dark:text-amber-200">
                  Example alert: 89% answer overlap flagged between Roll CS-108 &amp; CS-114
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate("queue")}
                  className="font-semibold text-amber-900 dark:text-amber-200 underline underline-offset-2 whitespace-nowrap shrink-0"
                >
                  Open Batch Queue
                </button>
              </div>
            </div>
          </TiltCard3D>

          {/* 05 & 06 — Bottom Split Pair */}
          <TiltCard3D className="lg:col-span-6">
            <div className="h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 studio-card-3d space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                  05. Gradebook Analytics
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate("gradebook")}
                  className="font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  View Gradebook →
                </button>
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Score-band histograms &amp; weak-spot topic ranking
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Immediately spot which rubric criteria had the highest failure rate so you know exactly what concept to reteach in your next lecture.
              </p>
            </div>
          </TiltCard3D>

          <TiltCard3D className="lg:col-span-6">
            <div className="h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 studio-card-3d space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                  06. Portable Department Sharing
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate("rubrics")}
                  className="font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  Saved Rubrics →
                </button>
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Print student report slips, export CSV &amp; share .json rubrics
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Keep student scripts private in browser IndexedDB while sharing reusable exam rubrics across teaching assistants with one `.json` file.
              </p>
            </div>
          </TiltCard3D>
        </div>
      </section>

      {/* 4. SIDE-BY-SIDE COMPARISON MATRIX */}
      <section aria-label="Comparison with generic graders" className="space-y-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-medium text-sky-700 dark:text-sky-400">
            Why MarkFlow Wins
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Designed for real classroom friction, not toy demos.
          </h2>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden studio-card-3d">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <th className="py-3.5 px-5 w-[28%]">Classroom Requirement</th>
                  <th className="py-3.5 px-5 w-[34%]">Typical AI Graders</th>
                  <th className="py-3.5 px-5 w-[38%] text-sky-700 dark:text-sky-400">
                    MarkFlow Grader
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {COMPARISON_ROWS.map((row) => (
                  <tr
                    key={row.capability}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors"
                  >
                    <td className="py-3.5 px-5 font-semibold text-slate-900 dark:text-slate-100">
                      {row.capability}
                    </td>
                    <td className="py-3.5 px-5 text-xs text-slate-600 dark:text-slate-400">
                      <span className="inline-flex items-start gap-2">
                        <Minus className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                        <span>{row.others}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-xs font-medium text-slate-900 dark:text-slate-100">
                      <span className="inline-flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{row.markflow}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 5. 3-STEP WORKFLOW + CONVERSION BLOCK */}
      <section aria-label="How it works" className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 studio-card-3d space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: "01.",
                title: "Set or scan your rubric",
                desc: "Type a question, paste a marking guide, or snap a photo of your printed paper to auto-split questions and marks.",
              },
              {
                step: "02.",
                title: "Drop scripts or run a batch",
                desc: "Upload single photos, multi-page booklets, PDFs, camera snaps, or Ctrl+V screenshots — names and roll numbers are read automatically.",
              },
              {
                step: "03.",
                title: "Verify, nudge & export",
                desc: "Review evidence quotes side-by-side with the script, nudge partial credit by 0.25 marks, print slips, or download CSV.",
              },
            ].map((item) => (
              <div key={item.step} className="space-y-2">
                <div className="font-mono-tabular text-xs font-bold text-sky-700 dark:text-sky-400">
                  {item.step}
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>

          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                Ready to clear your grading stack in minutes?
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Start with a blank rubric, or launch our pre-loaded sample handwritten script right away.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate("queue")}
                className="h-11 px-4 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 rounded-xl studio-btn-neutral-3d inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <FileCheck2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                Open Batch Queue
              </button>
              <button
                type="button"
                onClick={onStartWorkbench}
                className="h-11 px-5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 rounded-xl studio-btn-3d inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                Start Grading Now
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 6. QUIET FOOTER */}
      <footer className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <span className="font-display font-bold text-slate-900 dark:text-slate-100">
            MarkFlow Grader
          </span>
          <span aria-hidden="true">·</span>
          <span>Exam rubrics &amp; graded scripts are persisted locally in your browser.</span>
        </div>

        <div className="flex flex-wrap items-center gap-5">
          {(
            [
              { view: "workbench", label: "Workbench" },
              { view: "queue", label: "Batch Queue" },
              { view: "gradebook", label: "Gradebook" },
              { view: "rubrics", label: "Saved Rubrics" },
            ] as const
          ).map((link) => (
            <button
              key={link.view}
              type="button"
              onClick={() => onNavigate(link.view)}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {link.label}
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
}
