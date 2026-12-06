import type {
  AttachmentFile,
  ExamRubric,
  GradedSubmission,
} from "../types.ts";
import { normalizeExam } from "./storage.ts";

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function compressImageDataUrl(
  dataUrl: string,
  maxDimension = 2000,
  quality = 0.88
): Promise<{ mimeType: string; data: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const ratio = Math.min(maxDimension / width, maxDimension / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas context unavailable"));
        return;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const compressedUrl = canvas.toDataURL("image/jpeg", quality);
      const base64 = compressedUrl.split(",")[1] || "";
      resolve({
        mimeType: "image/jpeg",
        data: base64,
        previewUrl: compressedUrl,
      });
    };
    img.onerror = () => reject(new Error("Could not decode image in browser"));
    img.src = dataUrl;
  });
}

export async function processUploadedFile(file: File): Promise<AttachmentFile> {
  const dataUrl = await readAsDataUrl(file);
  const id = `file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const lowerName = file.name.toLowerCase();

  if (file.type === "application/pdf" || lowerName.endsWith(".pdf")) {
    const base64 = dataUrl.split(",")[1] || "";
    if (!base64) throw new Error(`PDF file ${file.name} appears to be empty.`);
    return {
      id,
      name: file.name,
      mimeType: "application/pdf",
      data: base64,
    };
  }

  const isHeic =
    file.type === "image/heic" ||
    file.type === "image/heif" ||
    lowerName.endsWith(".heic") ||
    lowerName.endsWith(".heif");

  if (file.type.startsWith("image/") || isHeic) {
    try {
      const compressed = await compressImageDataUrl(dataUrl);
      return {
        id,
        name: file.name,
        mimeType: compressed.mimeType,
        data: compressed.data,
        previewUrl: compressed.previewUrl,
      };
    } catch {
      const base64 = dataUrl.split(",")[1] || "";
      if (isHeic && base64) {
        return {
          id,
          name: file.name,
          mimeType: file.type || "image/heic",
          data: base64,
        };
      }
      throw new Error(
        `Could not process image "${file.name}". Please convert it to JPG, PNG, or PDF.`
      );
    }
  }

  throw new Error(
    `Unsupported file type (${file.type || file.name}). Upload PNG, JPG, WEBP, HEIC, or PDF.`
  );
}

/**
 * Generates a realistic ruled-paper handwritten-style sample PNG via canvas
 * so teachers can test multimodal OCR + grading in one click without external assets.
 */
export function createSampleAnswerSheetAttachment(): AttachmentFile {
  const canvas = document.createElement("canvas");
  canvas.width = 1100;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#fcfbf7";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#d9e4f5";
    ctx.lineWidth = 1.5;
    for (let y = 150; y < 1280; y += 46) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(1060, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "#f2b8b5";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(125, 40);
    ctx.lineTo(125, 1300);
    ctx.stroke();

    ctx.fillStyle = "#1e293b";
    ctx.font = "italic 600 28px Georgia, serif";
    ctx.fillText("Name: Aarav Sharma       Roll No: CS-204", 150, 88);
    ctx.font = "italic 500 24px Georgia, serif";
    ctx.fillStyle = "#1d4ed8";

    const lines = [
      "Ans: Photosynthesis is the process by which green plants",
      "prepare glucose using sunlight, CO2, and water.",
      "",
      "Overall Equation:",
      "   6 CO2 + 6 H2O  --(sunlight / chlorophyll)-->  C6H12O6 + 6 O2",
      "",
      "Two main stages:",
      "1. Light-dependent reactions (Thylakoid membrane):",
      "   Chlorophyll absorbs light energy and splits water",
      "   molecules (photolysis), releasing O2 gas and producing",
      "   ATP and NADPH as energy carriers.",
      "",
      "2. Calvin Cycle / Light-independent stage (Stroma):",
      "   Uses ATP and NADPH to fix atmospheric CO2 into",
      "   3-carbon sugars which combine to form glucose.",
      "",
      "Importance: Produces oxygen needed for respiration and",
      "forms the base of almost all food chains on Earth.",
    ];

    let y = 188;
    for (const line of lines) {
      ctx.fillText(line, 150, y);
      y += 46;
    }
  }

  const previewUrl = canvas.toDataURL("image/jpeg", 0.9);
  const data = previewUrl.split(",")[1] || "";

  return {
    id: `sample-${Date.now()}`,
    name: "sample_handwritten_answer.jpg",
    mimeType: "image/jpeg",
    data,
    previewUrl,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSubmissionsToCsv(
  submissions: GradedSubmission[],
  filename = "markflow_gradebook.csv"
) {
  if (submissions.length === 0) return;

  const criterionColumns: string[] = [];
  for (const sub of submissions) {
    for (const b of sub.breakdown) {
      const colLabel = b.questionLabel
        ? `${b.questionLabel}: ${b.criterionTitle}`
        : b.criterionTitle;
      if (!criterionColumns.includes(colLabel)) {
        criterionColumns.push(colLabel);
      }
    }
  }

  const headers = [
    "Roll Number",
    "Student Name",
    "Exam / Question",
    "Total Awarded",
    "Out Of",
    "Percentage",
    "Status",
    "Confidence",
    "Manually Adjusted",
    ...criterionColumns.map((t) => `${t} (Marks)`),
    "Overall Feedback",
    "Graded At",
  ];

  const rows = submissions.map((s) => {
    const pct =
      s.totalMarks > 0
        ? Math.round((s.totalAwarded / s.totalMarks) * 1000) / 10
        : 0;
    const critCells = criterionColumns.map((colLabel) => {
      const found = s.breakdown.find((b) => {
        const label = b.questionLabel
          ? `${b.questionLabel}: ${b.criterionTitle}`
          : b.criterionTitle;
        return label === colLabel;
      });
      return found ? `${found.awardedMarks} / ${found.maxMarks}` : "";
    });

    return [
      s.rollNumber || "-",
      s.studentName || "Unnamed",
      s.questionSnapshot,
      s.totalAwarded,
      s.totalMarks,
      `${pct}%`,
      s.status === "approved" ? "Approved" : "Needs Review",
      s.confidence,
      s.manuallyAdjusted ? "Yes" : "No",
      ...critCells,
      s.overallFeedback,
      new Date(s.gradedAt).toLocaleString(),
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  const csvContent = [headers.map(escapeCsvCell).join(","), ...rows].join(
    "\r\n"
  );
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface MarkFlowBackupPack {
  version: 1;
  exportedAt: number;
  exams: ExamRubric[];
  submissions: GradedSubmission[];
}

export function exportBackupJson(
  exams: ExamRubric[],
  submissions: GradedSubmission[],
  includeImages = false
) {
  const sanitizedSubmissions = submissions.map((s) => ({
    ...s,
    attachments: includeImages
      ? s.attachments
      : s.attachments.map((a) => ({
          id: a.id,
          name: a.name,
          mimeType: a.mimeType,
          data: "",
        })),
  }));

  const payload: MarkFlowBackupPack = {
    version: 1,
    exportedAt: Date.now(),
    exams,
    submissions: sanitizedSubmissions,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const dateStr = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `markflow_backup_${dateStr}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseBackupJson(rawText: string): MarkFlowBackupPack {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("Invalid JSON file.");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Backup file is empty or malformed.");
  }

  const obj = parsed as Partial<MarkFlowBackupPack>;
  if (!Array.isArray(obj.exams) && !Array.isArray(obj.submissions)) {
    throw new Error(
      "This JSON file does not contain MarkFlow exams or submissions."
    );
  }

  const exams = (obj.exams || []).map((e) => normalizeExam(e));
  const submissions = (obj.submissions || []).filter(
    (s): s is GradedSubmission =>
      Boolean(s && typeof s === "object" && s.id && s.examId)
  );

  return {
    version: 1,
    exportedAt: Number(obj.exportedAt) || Date.now(),
    exams,
    submissions,
  };
}

export function formatStudentReportText(sub: GradedSubmission): string {
  const pct =
    sub.totalMarks > 0
      ? Math.round((sub.totalAwarded / sub.totalMarks) * 1000) / 10
      : 0;
  const lines = [
    `Student: ${sub.studentName || "Unnamed Student"}${sub.rollNumber ? ` (${sub.rollNumber})` : ""}`,
    `Exam / Question: ${sub.questionSnapshot}`,
    `Total Score: ${sub.totalAwarded} / ${sub.totalMarks} (${pct}%)`,
    "",
    "Marks Breakdown:",
  ];

  if (sub.questionResults && sub.questionResults.length > 0) {
    for (const qr of sub.questionResults) {
      const note = !qr.attempted
        ? " [Not attempted]"
        : !qr.countedInTotal
        ? " [Not counted in best-of total]"
        : "";
      lines.push(
        `• ${qr.questionLabel}: ${qr.awardedMarks} / ${qr.maxMarks}${note}`
      );
      for (const b of qr.breakdown) {
        lines.push(
          `   - ${b.criterionTitle}: ${b.awardedMarks} / ${b.maxMarks} — ${b.rationale}`
        );
      }
    }
  } else {
    for (const b of sub.breakdown) {
      lines.push(
        `• ${b.criterionTitle}: ${b.awardedMarks} / ${b.maxMarks} — ${b.rationale}`
      );
    }
  }

  if (sub.overallFeedback) {
    lines.push("", `Feedback: ${sub.overallFeedback}`);
  }

  return lines.join("\n");
}

export function getPublicShareUrl(): string {
  if (typeof window === "undefined") return "";
  const { origin, hostname } = window.location;
  if (hostname.startsWith("ais-dev-")) {
    return origin.replace("https://ais-dev-", "https://ais-pre-");
  }
  return origin;
}

export function encodeRubricShareUrl(exam: ExamRubric): string {
  const payload = {
    v: 1,
    exam: {
      ...exam,
      updatedAt: Date.now(),
    },
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${getPublicShareUrl()}/#rubric=${b64}`;
}

export function decodeRubricFromHash(hash: string): ExamRubric | null {
  if (!hash || !hash.startsWith("#rubric=")) return null;
  try {
    let b64 = hash.slice("#rubric=".length).trim();
    if (!b64 || b64.length > 64000) return null;
    b64 = b64.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4 !== 0) b64 += "=";
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as { v?: number; exam?: Partial<ExamRubric> };
    if (!parsed || typeof parsed !== "object" || !parsed.exam) return null;
    const normalized = normalizeExam(parsed.exam);
    return {
      ...normalized,
      id: `exam-shared-${Date.now()}`,
      updatedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

