import { useState } from "react";
import { apiFetch, clearApiKey, setApiKey } from "../utils/apiKey.ts";

export function ApiKeyGate() {
  const [value, setValue] = useState("");
  const [status, setStatus] = useState<"idle" | "checking" | "error">("idle");
  const [message, setMessage] = useState("");

  async function start() {
    const key = value.trim();
    if (!key) {
      setStatus("error");
      setMessage("Paste your Gemini API key first.");
      return;
    }
    setStatus("checking");
    setMessage("");
    setApiKey(key); // temporarily, so apiFetch can send it for the check
    try {
      const res = await apiFetch("/api/check", { method: "POST" });
      let data: { error?: string } = {};
      try {
        data = await res.json();
      } catch {
        // ignore non-JSON replies
      }
      if (!res.ok) {
        throw new Error(data.error || "That key was not accepted.");
      }
      setValue(""); // the gate unmounts now that a key is set
    } catch (err) {
      clearApiKey();
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Could not check the key.");
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
        <h1 className="font-display text-2xl font-bold tracking-tight">
          MarkFlow Grader
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          To start, add your own free Gemini API key. The AI grading runs on
          your key, so usage never counts against anyone else.
        </p>

        <ol className="mt-5 space-y-2 text-sm list-decimal list-inside text-slate-700 dark:text-slate-300">
          <li>
            Open{" "}
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-sky-700 dark:text-sky-400 underline"
            >
              Google AI Studio
            </a>{" "}
            and sign in with a Google account.
          </li>
          <li>
            Click <b>Create API key</b> and copy it.
          </li>
          <li>Paste it below and press Start.</li>
        </ol>

        <label htmlFor="gemini-key" className="sr-only">
          Gemini API key
        </label>
        <input
          id="gemini-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") start();
          }}
          placeholder="Paste your Gemini API key"
          className="mt-5 w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-sky-600"
        />

        <button
          type="button"
          onClick={start}
          disabled={status === "checking"}
          className="mt-3 h-11 px-5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2"
        >
          {status === "checking" ? "Checking key..." : "Start"}
        </button>

        {status === "error" && (
          <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
            {message}
          </p>
        )}

        <p className="mt-5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Your key stays in this browser tab's memory only. It is sent with each
          request to be used once, and it is never saved on the server or in
          your browser, so you will need to paste it again after refreshing the
          page. The free tier has daily limits, and Google may use free-tier
          data to improve its products, so avoid real student names.
        </p>
      </div>
    </div>
  );
}
