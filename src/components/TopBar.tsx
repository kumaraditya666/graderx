import type { AppView } from "../types.ts";

interface TopBarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onNewExam: () => void;
  onRemoveKey: () => void;
  queueCount: number;
  gradebookCount: number;
}

export function TopBar({
  activeView,
  onSelectView,
  onNewExam,
  onRemoveKey,
  queueCount,
  gradebookCount,
}: TopBarProps) {
  const navItems: Array<{ id: AppView; label: string }> = [
    { id: "landing", label: "Overview" },
    { id: "workbench", label: "Workbench" },
    {
      id: "queue",
      label: queueCount > 0 ? `Batch Queue (${queueCount})` : "Batch Queue",
    },
    {
      id: "gradebook",
      label:
        gradebookCount > 0 ? `Gradebook (${gradebookCount})` : "Gradebook",
    },
    { id: "rubrics", label: "Saved Rubrics" },
  ];

  return (
    <header className="no-print sticky top-0 z-30 bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-6 sm:gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectView("landing")}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 rounded"
        >
          MarkFlow Grader
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 rounded ${
                  isActive
                    ? "text-slate-900 dark:text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[17px] h-0.5 bg-sky-600 dark:bg-sky-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="shrink-0 flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onRemoveKey}
            className="h-9 sm:h-10 px-2.5 sm:px-3 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 rounded-lg"
          >
            Remove key
          </button>
          <button
            type="button"
            onClick={onNewExam}
            className="h-9 sm:h-10 px-3.5 sm:px-4 text-xs sm:text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 rounded-lg studio-btn-3d whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2"
          >
            New Exam
          </button>
        </div>
      </div>

      {/* Mobile navigation strip */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center gap-3 px-4 py-1.5 overflow-x-auto border-t border-slate-100 dark:border-slate-800"
      >
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 px-2 py-1 rounded transition-colors ${
                isActive
                  ? "text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
