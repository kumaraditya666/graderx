import express from "express";
import dotenv from "dotenv";
import {
  checkApiKey,
  generateBookletFromInput,
  generateRubricFromInput,
  gradeStudentSubmission,
  type AttachmentInput,
  type ExamQuestionInput,
  type GradingStrictness,
  type RubricCriterionInput,
} from "./gemini.ts";

dotenv.config();

export function extractStatusAndMessage(err: unknown): {
  status: number;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err);
  if (
    raw.includes("API_KEY_MISSING") ||
    raw.includes("Please provide student answer") ||
    raw.includes("Please define at least one") ||
    raw.includes("Unsupported attachment format") ||
    raw.includes("maximum of 16 pages") ||
    raw.includes("Paste the question paper") ||
    raw.includes("Each question in the booklet")
  ) {
    return { status: 400, message: raw };
  }
  if (
    raw.includes("API_KEY_INVALID") ||
    raw.includes("API key not valid") ||
    raw.includes("PERMISSION_DENIED")
  ) {
    return {
      status: 403,
      message:
        "Your Gemini API key was not accepted. Check that you copied it correctly, or create a new one in Google AI Studio.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message:
        "Rate limit reached on Gemini API. Please wait a moment and try again.",
    };
  }
  if (raw.includes("NOT_FOUND") || raw.includes("404")) {
    return {
      status: 404,
      message: "Requested AI model was not found or is unavailable.",
    };
  }
  return { status: 500, message: raw || "Unexpected grading error." };
}

const KEY_HEADER = "x-gemini-key";

// PRIVACY: the user's key arrives in a header, is used for this one request
// and is then discarded. Never log, print or save it.
function readKey(req: express.Request): string {
  const raw = req.headers[KEY_HEADER];
  const key = (Array.isArray(raw) ? raw[0] : raw) || "";
  return key.trim();
}

function sendError(res: express.Response, err: unknown, key: string) {
  const { status, message } = extractStatusAndMessage(err);
  // make sure the key can never leak through an error message
  const cleaned = message.replace("API_KEY_MISSING: ", "");
  const safe = key ? cleaned.split(key).join("[key hidden]") : cleaned;
  res.status(status).json({ error: safe });
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: "40mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/check", async (req, res) => {
    const apiKey = readKey(req);
    try {
      await checkApiKey(apiKey);
      res.json({ ok: true });
    } catch (err) {
      sendError(res, err, apiKey);
    }
  });

  app.post("/api/rubric/generate", async (req, res) => {
    const apiKey = readKey(req);
    try {
      const { question, totalMarks, modelAnswer, attachment } = req.body as {
        question?: string;
        totalMarks?: number;
        modelAnswer?: string;
        attachment?: AttachmentInput;
      };

      if (!question?.trim() && !attachment?.data) {
        res.status(400).json({
          error: "Enter a question or upload a question paper image/PDF.",
        });
        return;
      }

      const result = await generateRubricFromInput({
        apiKey,
        question,
        totalMarks: Number(totalMarks) || 10,
        modelAnswer,
        attachment,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err, apiKey);
    }
  });

  app.post("/api/rubric/generate-booklet", async (req, res) => {
    const apiKey = readKey(req);
    try {
      const { paperText, attachment } = req.body as {
        paperText?: string;
        attachment?: AttachmentInput;
      };

      if (!paperText?.trim() && !attachment?.data) {
        res.status(400).json({
          error:
            "Paste the question paper text or upload a question paper image/PDF.",
        });
        return;
      }

      const result = await generateBookletFromInput({
        apiKey,
        paperText,
        attachment,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err, apiKey);
    }
  });

  app.post("/api/grade", async (req, res) => {
    const apiKey = readKey(req);
    try {
      const {
        mode,
        question,
        totalMarks,
        modelAnswer,
        strictness,
        criteria,
        questions,
        attemptLimit,
        studentName,
        rollNumber,
        answerText,
        attachments,
      } = req.body as {
        mode?: "single" | "booklet";
        question: string;
        totalMarks: number;
        modelAnswer?: string;
        strictness?: GradingStrictness;
        criteria: RubricCriterionInput[];
        questions?: ExamQuestionInput[];
        attemptLimit?: number | null;
        studentName?: string;
        rollNumber?: string;
        answerText?: string;
        attachments?: AttachmentInput[];
      };

      if (mode !== "booklet" && !question?.trim()) {
        res.status(400).json({ error: "Question text is required." });
        return;
      }

      const result = await gradeStudentSubmission({
        apiKey,
        mode: mode || "single",
        question: question || "",
        totalMarks: Number(totalMarks) || 10,
        modelAnswer,
        strictness: strictness || "balanced",
        criteria: criteria || [],
        questions,
        attemptLimit,
        studentName,
        rollNumber,
        answerText,
        attachments,
      });

      res.json(result);
    } catch (err) {
      sendError(res, err, apiKey);
    }
  });

  return app;
}
