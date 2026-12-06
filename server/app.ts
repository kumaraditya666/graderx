import express from "express";
import dotenv from "dotenv";
import {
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
    raw.includes("GEMINI_API_KEY is not configured") ||
    raw.includes("Please provide student answer") ||
    raw.includes("Please define at least one") ||
    raw.includes("Unsupported attachment format") ||
    raw.includes("maximum of 16 pages") ||
    raw.includes("Paste the question paper") ||
    raw.includes("Each question in the booklet")
  ) {
    return { status: 400, message: raw };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      message:
        "Gemini API key is invalid or unauthorized. Check GEMINI_API_KEY in your environment variables.",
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

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: "40mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/rubric/generate", async (req, res) => {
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
        question,
        totalMarks: Number(totalMarks) || 10,
        modelAnswer,
        attachment,
      });
      res.json(result);
    } catch (err) {
      const { status, message } = extractStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/rubric/generate-booklet", async (req, res) => {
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

      const result = await generateBookletFromInput({ paperText, attachment });
      res.json(result);
    } catch (err) {
      const { status, message } = extractStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/grade", async (req, res) => {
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
      const { status, message } = extractStatusAndMessage(err);
      res.status(status).json({ error: message });
    }
  });

  return app;
}
