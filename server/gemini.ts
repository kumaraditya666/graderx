import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

export interface RubricCriterionInput {
  id: string;
  title: string;
  description: string;
  maxMarks: number;
}

export interface ExamQuestionInput {
  id: string;
  label: string;
  question: string;
  totalMarks: number;
  modelAnswer?: string;
  criteria: RubricCriterionInput[];
}

export interface AttachmentInput {
  mimeType: string;
  data: string; // base64 without data URL prefix
  name?: string;
}

export type GradingStrictness = "lenient" | "balanced" | "strict";

function getClient(apiKey: string): GoogleGenAI {
  // The key arrives with each request and is never stored or logged.
  if (!apiKey || apiKey.trim().length < 20) {
    throw new Error("API_KEY_MISSING: Please enter your Gemini API key first.");
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Cheap call used to confirm a pasted key works.
export async function checkApiKey(apiKey: string): Promise<void> {
  const ai = getClient(apiKey);
  const pager = await ai.models.list();
  for await (const _m of pager) {
    break;
  }
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes("429") ||
        msg.includes("503") ||
        msg.includes("500") ||
        msg.includes("UNAVAILABLE");
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

export function normalizeMarks(value: number): number {
  return Math.round(value * 4) / 4;
}

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "application/pdf",
]);

function validateAttachments(attachments?: AttachmentInput[]) {
  if (!attachments) return;
  if (attachments.length > 16) {
    throw new Error("A maximum of 16 pages can be graded in a single submission.");
  }
  for (const file of attachments) {
    if (!file.data) continue;
    const mime = (file.mimeType || "").toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      throw new Error(
        `Unsupported attachment format "${file.mimeType}". Use JPG, PNG, WEBP, HEIC, or PDF.`
      );
    }
  }
}

function parseJsonResponse<T>(rawText: string | undefined, context: string): T {
  const trimmed = (rawText ?? "").trim();
  if (!trimmed) {
    throw new Error(
      `AI returned an empty response while ${context}. Please retry or check image clarity.`
    );
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(
      `AI returned an unreadable format while ${context}. Please try again.`
    );
  }
}

function reconcileCriteriaSum(
  rawCriteria: RubricCriterionInput[],
  targetMarks: number
): RubricCriterionInput[] {
  const currentSum = rawCriteria.reduce((acc, c) => acc + c.maxMarks, 0);
  if (rawCriteria.length > 0 && Math.abs(currentSum - targetMarks) > 0.01 && currentSum > 0) {
    const scale = targetMarks / currentSum;
    let running = 0;
    return rawCriteria.map((c, i) => {
      if (i === rawCriteria.length - 1) {
        return {
          ...c,
          maxMarks: Math.max(0.25, normalizeMarks(targetMarks - running)),
        };
      }
      const scaled = Math.max(0.25, normalizeMarks(c.maxMarks * scale));
      running += scaled;
      return { ...c, maxMarks: scaled };
    });
  }
  return rawCriteria;
}

export async function generateRubricFromInput(params: {
  apiKey: string;
  question?: string;
  totalMarks: number;
  modelAnswer?: string;
  attachment?: AttachmentInput;
}) {
  const ai = getClient(params.apiKey);
  const totalMarks = Math.max(1, Number(params.totalMarks) || 10);
  if (params.attachment) {
    validateAttachments([params.attachment]);
  }

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (params.attachment?.data && params.attachment?.mimeType) {
    parts.push({
      inlineData: {
        mimeType: params.attachment.mimeType,
        data: params.attachment.data,
      },
    });
  }

  const promptLines = [
    `Create a clear, objective grading rubric for a subjective exam question.`,
    `Target total marks: ${totalMarks}.`,
    params.question?.trim()
      ? `Question text: ${params.question.trim()}`
      : `Extract the main question (and marks if shown) directly from the attached question image/document.`,
    params.modelAnswer?.trim()
      ? `Teacher's reference/model answer notes: ${params.modelAnswer.trim()}`
      : `Also generate a concise model answer outline that teachers can optionally tweak.`,
    `Break the question down into 3 to 6 distinct, gradable rubric criteria.`,
    `IMPORTANT: The sum of maxMarks across all criteria MUST equal ${totalMarks} (or the extracted question's total marks if no manual value was intended, preferring ${totalMarks} if specified). Use clean numbers (integers or .5 increments).`,
  ];

  parts.push({ text: promptLines.join("\n") });

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: { parts },
      config: {
        systemInstruction:
          "You are an experienced academic examiner designing clear, fair, actionable marking schemes for subjective answers. Keep criterion titles crisp and descriptions concrete so another grader can award partial credit consistently.",
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            extractedQuestion: {
              type: Type.STRING,
              description: "The clean, complete exam question text.",
            },
            suggestedTotalMarks: {
              type: Type.NUMBER,
              description: "Total marks for this question.",
            },
            modelAnswerOutline: {
              type: Type.STRING,
              description:
                "Concise bullet-point or paragraph reference answer covering all expected concepts.",
            },
            criteria: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: {
                    type: Type.STRING,
                    description: "Short criterion label (3-7 words).",
                  },
                  description: {
                    type: Type.STRING,
                    description:
                      "What must be present in the student answer to earn full marks for this point.",
                  },
                  maxMarks: {
                    type: Type.NUMBER,
                    description: "Marks allocated to this criterion.",
                  },
                },
                required: ["title", "description", "maxMarks"],
              },
            },
          },
          required: [
            "extractedQuestion",
            "suggestedTotalMarks",
            "modelAnswerOutline",
            "criteria",
          ],
        },
      },
    })
  );

  const parsed = parseJsonResponse<{
    extractedQuestion: string;
    suggestedTotalMarks: number;
    modelAnswerOutline: string;
    criteria: Array<{ title: string; description: string; maxMarks: number }>;
  }>(response.text, "generating the rubric");

  const target = params.question?.trim()
    ? totalMarks
    : Math.max(1, Number(parsed.suggestedTotalMarks) || totalMarks);

  const rawCriteria = (parsed.criteria || []).map((c, idx) => ({
    id: `crit-${Date.now()}-${idx}`,
    title: String(c.title || `Key Point ${idx + 1}`).trim(),
    description: String(c.description || "").trim(),
    maxMarks: Math.max(0.5, normalizeMarks(Number(c.maxMarks) || 1)),
  }));

  return {
    extractedQuestion: parsed.extractedQuestion || params.question || "",
    totalMarks: target,
    modelAnswerOutline: parsed.modelAnswerOutline || "",
    criteria: reconcileCriteriaSum(rawCriteria, target),
  };
}

export async function generateBookletFromInput(params: {
  apiKey: string;
  paperText?: string;
  attachment?: AttachmentInput;
}) {
  const ai = getClient(params.apiKey);
  if (params.attachment) {
    validateAttachments([params.attachment]);
  }
  if (!params.paperText?.trim() && !params.attachment?.data) {
    throw new Error(
      "Paste the question paper text or upload a question paper image/PDF."
    );
  }

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (params.attachment?.data && params.attachment?.mimeType) {
    parts.push({
      inlineData: {
        mimeType: params.attachment.mimeType,
        data: params.attachment.data,
      },
    });
  }

  parts.push({
    text: [
      `Extract all subjective exam questions and design a structured marking scheme for each question.`,
      params.paperText?.trim()
        ? `Question Paper Text:\n${params.paperText.trim()}`
        : `Read the attached question paper carefully.`,
      `Instructions:`,
      `1. Extract an overall exam title if visible (or synthesize a short 3-6 word exam title).`,
      `2. If the paper states an attempt rule such as "Attempt any 3 out of 5 questions", set attemptLimit to that number (e.g. 3); otherwise set attemptLimit to 0.`,
      `3. For each question (Q1, Q2, ...), extract its question text, marks (default 5 if unspecified), a concise modelAnswer, and 2-5 gradable criteria whose maxMarks sum exactly to that question's marks.`,
    ].join("\n"),
  });

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: { parts },
      config: {
        systemInstruction:
          "You are an experienced academic examiner parsing multi-question exam papers into clean, itemized grading rubrics.",
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            attemptLimit: {
              type: Type.INTEGER,
              description: "Number of questions students must attempt if choice exists, else 0.",
            },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  question: { type: Type.STRING },
                  totalMarks: { type: Type.NUMBER },
                  modelAnswer: { type: Type.STRING },
                  criteria: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        description: { type: Type.STRING },
                        maxMarks: { type: Type.NUMBER },
                      },
                      required: ["title", "description", "maxMarks"],
                    },
                  },
                },
                required: [
                  "label",
                  "question",
                  "totalMarks",
                  "modelAnswer",
                  "criteria",
                ],
              },
            },
          },
          required: ["title", "attemptLimit", "questions"],
        },
      },
    })
  );

  const parsed = parseJsonResponse<{
    title: string;
    attemptLimit: number;
    questions: Array<{
      label: string;
      question: string;
      totalMarks: number;
      modelAnswer: string;
      criteria: Array<{ title: string; description: string; maxMarks: number }>;
    }>;
  }>(response.text, "extracting the exam booklet");

  const now = Date.now();
  const questions: ExamQuestionInput[] = (parsed.questions || []).map(
    (q, qIdx) => {
      const qMarks = Math.max(1, normalizeMarks(Number(q.totalMarks) || 5));
      const rawCrit = (q.criteria || []).map((c, cIdx) => ({
        id: `crit-${now}-${qIdx}-${cIdx}`,
        title: String(c.title || `Key Point ${cIdx + 1}`).trim(),
        description: String(c.description || "").trim(),
        maxMarks: Math.max(0.25, normalizeMarks(Number(c.maxMarks) || 1)),
      }));
      return {
        id: `q-${now}-${qIdx}`,
        label: String(q.label || `Q${qIdx + 1}`).trim(),
        question: String(q.question || "").trim(),
        totalMarks: qMarks,
        modelAnswer: String(q.modelAnswer || "").trim(),
        criteria: reconcileCriteriaSum(rawCrit, qMarks),
      };
    }
  );

  if (questions.length === 0) {
    throw new Error("Could not detect any questions from the provided input.");
  }

  const limit =
    parsed.attemptLimit > 0 && parsed.attemptLimit < questions.length
      ? parsed.attemptLimit
      : null;

  return {
    title: parsed.title || "Extracted Exam Booklet",
    attemptLimit: limit,
    questions,
  };
}

export async function gradeStudentSubmission(params: {
  apiKey: string;
  mode?: "single" | "booklet";
  question: string;
  totalMarks: number;
  modelAnswer?: string;
  strictness: GradingStrictness;
  criteria: RubricCriterionInput[];
  questions?: ExamQuestionInput[];
  attemptLimit?: number | null;
  studentName?: string;
  rollNumber?: string;
  answerText?: string;
  attachments?: AttachmentInput[];
}) {
  const ai = getClient(params.apiKey);

  if (
    !params.answerText?.trim() &&
    (!params.attachments || params.attachments.length === 0)
  ) {
    throw new Error(
      "Please provide student answer text or upload an answer sheet."
    );
  }

  validateAttachments(params.attachments);

  const strictnessGuidance: Record<GradingStrictness, string> = {
    lenient:
      "Be encouraging and generous with partial credit when the student demonstrates conceptual understanding even if terminology or phrasing is informal or slightly incomplete.",
    balanced:
      "Grade fairly according to standard academic expectations: award full marks for complete accuracy, proportional partial credit for partially correct steps/concepts, and zero for missing or incorrect points.",
    strict:
      "Grade strictly: require precise terminology, complete derivations/explanations, and exact reasoning to earn full marks; penalize vague statements or missing key steps.",
  };

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (params.attachments && params.attachments.length > 0) {
    for (const file of params.attachments) {
      if (file.data && file.mimeType) {
        parts.push({
          inlineData: {
            mimeType: file.mimeType,
            data: file.data,
          },
        });
      }
    }
  }

  // Multi-question booklet mode
  if (
    params.mode === "booklet" &&
    params.questions &&
    params.questions.length > 0
  ) {
    const validQuestions = params.questions
      .map((q) => ({
        ...q,
        criteria: (q.criteria || []).filter((c) => c.title?.trim()),
      }))
      .filter((q) => q.question?.trim() && q.criteria.length > 0);

    if (validQuestions.length === 0) {
      throw new Error(
        "Each question in the booklet needs question text and at least one rubric criterion."
      );
    }

    const bookletSpec = validQuestions
      .map((q) => {
        const qSum =
          Math.round(
            q.criteria.reduce((s, c) => s + (Number(c.maxMarks) || 0), 0) * 100
          ) / 100;
        const critLines = q.criteria
          .map(
            (c, i) =>
              `   ${i + 1}. [criterionId: "${c.id}"] ${c.title} (Max: ${c.maxMarks} marks) — ${c.description || c.title}`
          )
          .join("\n");
        return [
          `QUESTION ${q.label} [questionId: "${q.id}"] (Max: ${qSum} marks): ${q.question}`,
          q.modelAnswer?.trim()
            ? `   Reference Answer: ${q.modelAnswer.trim()}`
            : "",
          critLines,
        ]
          .filter(Boolean)
          .join("\n");
      })
      .join("\n\n");

    const prompt = [
      `Evaluate the student's multi-question answer booklet against the rubric below.`,
      `NOTE: Students often answer questions out of order (e.g., Q3 before Q1) or skip optional questions. Map each section of the student's script to the matching questionId regardless of page order.`,
      params.attemptLimit
        ? `EXAM RULE: Attempt any ${params.attemptLimit} out of ${validQuestions.length} questions. Grade EVERY question the student attempted; the system will count the highest-scoring ${params.attemptLimit}.`
        : "",
      `GRADING POLICY (${params.strictness.toUpperCase()}): ${strictnessGuidance[params.strictness]}`,
      ``,
      `QUESTIONS & RUBRIC:`,
      bookletSpec,
      ``,
      params.answerText?.trim()
        ? `STUDENT ANSWER TEXT:\n${params.answerText.trim()}`
        : `The student's answer booklet is in the attached image(s)/PDF(s). Read all pages carefully.`,
      ``,
      `INSTRUCTIONS:`,
      `1. Extract detectedStudentName and detectedRollNumber if visible on the answer script and not supplied.`,
      `2. Return a questionResults entry for EVERY question listed above (matching its exact questionId).`,
      `3. If the student did not attempt a question, set attempted=false, transcription="", and 0 marks for its criteria.`,
      `4. For attempted questions, transcribe the student's answer for that question and score EVERY criterion accurately in 0.25 or 0.5 steps with rationale and evidenceQuote.`,
      `5. Also provide a full combined transcription and concise overallFeedback.`,
    ]
      .filter(Boolean)
      .join("\n");

    parts.push({ text: prompt });

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: { parts },
        config: {
          systemInstruction:
            "You are an expert academic examiner grading multi-page answer booklets. Match answers to the right question numbers accurately even when answered out of sequence, transcribe handwriting faithfully, and score every rubric point objectively.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedStudentName: { type: Type.STRING },
              detectedRollNumber: { type: Type.STRING },
              transcription: { type: Type.STRING },
              overallFeedback: { type: Type.STRING },
              confidence: { type: Type.STRING },
              illegibleNote: { type: Type.STRING },
              questionResults: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionId: { type: Type.STRING },
                    attempted: { type: Type.BOOLEAN },
                    transcription: { type: Type.STRING },
                    breakdown: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          criterionId: { type: Type.STRING },
                          awardedMarks: { type: Type.NUMBER },
                          rationale: { type: Type.STRING },
                          evidenceQuote: { type: Type.STRING },
                        },
                        required: [
                          "criterionId",
                          "awardedMarks",
                          "rationale",
                          "evidenceQuote",
                        ],
                      },
                    },
                  },
                  required: [
                    "questionId",
                    "attempted",
                    "transcription",
                    "breakdown",
                  ],
                },
              },
            },
            required: [
              "detectedStudentName",
              "detectedRollNumber",
              "transcription",
              "overallFeedback",
              "confidence",
              "illegibleNote",
              "questionResults",
            ],
          },
        },
      })
    );

    const parsed = parseJsonResponse<{
      detectedStudentName: string;
      detectedRollNumber: string;
      transcription: string;
      overallFeedback: string;
      confidence: string;
      illegibleNote: string;
      questionResults: Array<{
        questionId: string;
        attempted: boolean;
        transcription: string;
        breakdown: Array<{
          criterionId: string;
          awardedMarks: number;
          rationale: string;
          evidenceQuote: string;
        }>;
      }>;
    }>(response.text, "grading the exam booklet");

    const qrMap = new Map(
      (parsed.questionResults || []).map((qr) => [qr.questionId, qr])
    );

    const normalizedQuestions = validQuestions.map((q, qIdx) => {
      const matchQ =
        qrMap.get(q.id) || (parsed.questionResults || [])[qIdx] || null;
      const attempted = matchQ ? Boolean(matchQ.attempted) : false;
      const bMap = new Map(
        (matchQ?.breakdown || []).map((b) => [b.criterionId, b])
      );

      const normalizedCrit = q.criteria.map((c, cIdx) => {
        const matchC =
          bMap.get(c.id) || (matchQ?.breakdown || [])[cIdx] || null;
        const rawScore = attempted && matchC ? Number(matchC.awardedMarks) || 0 : 0;
        const clamped = Math.min(
          c.maxMarks,
          Math.max(0, normalizeMarks(rawScore))
        );
        return {
          criterionId: c.id,
          criterionTitle: c.title,
          questionLabel: q.label,
          maxMarks: c.maxMarks,
          awardedMarks: clamped,
          rationale: attempted
            ? matchC?.rationale || "No matching evidence found."
            : "Question not attempted.",
          evidenceQuote: attempted ? matchC?.evidenceQuote || "" : "",
        };
      });

      const qMax =
        Math.round(
          q.criteria.reduce((s, c) => s + (Number(c.maxMarks) || 0), 0) * 100
        ) / 100;
      const qAwarded =
        Math.round(
          normalizedCrit.reduce((s, b) => s + b.awardedMarks, 0) * 100
        ) / 100;

      return {
        questionId: q.id,
        questionLabel: q.label,
        questionText: q.question,
        maxMarks: qMax,
        awardedMarks: qAwarded,
        attempted,
        countedInTotal: true,
        transcription: matchQ?.transcription || "",
        breakdown: normalizedCrit,
      };
    });

    // Apply best-K attemptLimit if configured
    const limit =
      params.attemptLimit &&
      params.attemptLimit > 0 &&
      params.attemptLimit < normalizedQuestions.length
        ? params.attemptLimit
        : null;

    if (limit) {
      const ranked = normalizedQuestions
        .map((q, idx) => ({ idx, score: q.awardedMarks, attempted: q.attempted }))
        .sort((a, b) => {
          if (a.attempted !== b.attempted) return a.attempted ? -1 : 1;
          return b.score - a.score;
        });
      const countedIndices = new Set(
        ranked.slice(0, limit).map((r) => r.idx)
      );
      normalizedQuestions.forEach((q, idx) => {
        q.countedInTotal = countedIndices.has(idx);
      });
    }

    const totalAwarded =
      Math.round(
        normalizedQuestions
          .filter((q) => q.countedInTotal)
          .reduce((s, q) => s + q.awardedMarks, 0) * 100
      ) / 100;

    const totalMarks = limit
      ? Math.round(
          normalizedQuestions
            .map((q) => q.maxMarks)
            .sort((a, b) => b - a)
            .slice(0, limit)
            .reduce((a, b) => a + b, 0) * 100
        ) / 100
      : Math.round(
          normalizedQuestions.reduce((s, q) => s + q.maxMarks, 0) * 100
        ) / 100;

    const confidence: "high" | "medium" | "low" =
      parsed.confidence === "low" || parsed.confidence === "medium"
        ? parsed.confidence
        : "high";

    return {
      studentName:
        params.studentName?.trim() || parsed.detectedStudentName?.trim() || "",
      rollNumber:
        params.rollNumber?.trim() || parsed.detectedRollNumber?.trim() || "",
      transcription:
        parsed.transcription ||
        normalizedQuestions
          .filter((q) => q.attempted && q.transcription)
          .map((q) => `${q.questionLabel}: ${q.transcription}`)
          .join("\n\n") ||
        params.answerText ||
        "",
      overallFeedback: parsed.overallFeedback || "",
      confidence,
      illegibleNote: parsed.illegibleNote || "",
      breakdown: normalizedQuestions.flatMap((q) => q.breakdown),
      questionResults: normalizedQuestions,
      totalAwarded,
      totalMarks,
    };
  }

  // Single-question mode
  const validCriteria = (params.criteria || []).filter((c) => c.title?.trim());
  if (validCriteria.length === 0) {
    throw new Error(
      "Please define at least one grading criterion with a title."
    );
  }

  const criteriaSum =
    Math.round(
      validCriteria.reduce((sum, c) => sum + (Number(c.maxMarks) || 0), 0) * 100
    ) / 100;
  const effectiveTotalMarks = criteriaSum > 0 ? criteriaSum : params.totalMarks;

  const rubricText = validCriteria
    .map(
      (c, i) =>
        `${i + 1}. [id: "${c.id}"] ${c.title} (Max: ${c.maxMarks} marks)\n   Expectation: ${c.description || c.title}`
    )
    .join("\n");

  const prompt = [
    `Evaluate the student's subjective answer against the rubric below.`,
    ``,
    `EXAM QUESTION: ${params.question}`,
    `TOTAL MARKS: ${effectiveTotalMarks}`,
    params.modelAnswer?.trim()
      ? `REFERENCE / MODEL ANSWER NOTES: ${params.modelAnswer.trim()}`
      : "",
    `GRADING POLICY (${params.strictness.toUpperCase()}): ${strictnessGuidance[params.strictness]}`,
    ``,
    `RUBRIC CRITERIA:`,
    rubricText,
    ``,
    params.answerText?.trim()
      ? `STUDENT WRITTEN / PASTED ANSWER:\n${params.answerText.trim()}`
      : `The student's answer is contained in the attached image(s)/document(s). Read all handwriting, diagrams, equations, and crossed-out sections carefully.`,
    ``,
    `INSTRUCTIONS:`,
    `1. If student name or roll/ID number is visible at the top of the attached script and not already supplied, extract it into detectedStudentName / detectedRollNumber.`,
    `2. Produce a faithful transcription of the student's answer (describing any labeled diagrams or equations clearly).`,
    `3. Score EVERY criterion listed above (matching its exact criterionId) in 0.25 or 0.5 mark steps between 0 and maxMarks.`,
    `4. For each criterion, give a brief, specific rationale AND quote or reference the exact phrase/step from the student's answer as evidenceQuote.`,
    `5. Set confidence to "low" if handwriting is significantly illegible or pages appear cut off, "medium" if minor portions are unclear, and "high" otherwise.`,
  ]
    .filter(Boolean)
    .join("\n");

  parts.push({ text: prompt });

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: { parts },
      config: {
        systemInstruction:
          "You are an expert, impartial academic grader. You evaluate handwritten and typed student answer scripts accurately against a rubric, transcribe handwriting faithfully without inventing content the student did not write, and give constructive, evidence-backed feedback.",
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedStudentName: { type: Type.STRING },
            detectedRollNumber: { type: Type.STRING },
            transcription: { type: Type.STRING },
            overallFeedback: { type: Type.STRING },
            confidence: { type: Type.STRING },
            illegibleNote: { type: Type.STRING },
            breakdown: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  criterionId: { type: Type.STRING },
                  awardedMarks: { type: Type.NUMBER },
                  rationale: { type: Type.STRING },
                  evidenceQuote: { type: Type.STRING },
                },
                required: [
                  "criterionId",
                  "awardedMarks",
                  "rationale",
                  "evidenceQuote",
                ],
              },
            },
          },
          required: [
            "detectedStudentName",
            "detectedRollNumber",
            "transcription",
            "overallFeedback",
            "confidence",
            "illegibleNote",
            "breakdown",
          ],
        },
      },
    })
  );

  const parsed = parseJsonResponse<{
    detectedStudentName: string;
    detectedRollNumber: string;
    transcription: string;
    overallFeedback: string;
    confidence: string;
    illegibleNote: string;
    breakdown: Array<{
      criterionId: string;
      awardedMarks: number;
      rationale: string;
      evidenceQuote: string;
    }>;
  }>(response.text, "grading the answer");

  const breakdownMap = new Map(
    (parsed.breakdown || []).map((b) => [b.criterionId, b])
  );

  const normalizedBreakdown = validCriteria.map((c, idx) => {
    const match =
      breakdownMap.get(c.id) || (parsed.breakdown || [])[idx] || null;
    const rawScore = match ? Number(match.awardedMarks) || 0 : 0;
    const clamped = Math.min(c.maxMarks, Math.max(0, normalizeMarks(rawScore)));
    return {
      criterionId: c.id,
      criterionTitle: c.title,
      maxMarks: c.maxMarks,
      awardedMarks: clamped,
      rationale: match?.rationale || "No matching evidence found in answer.",
      evidenceQuote: match?.evidenceQuote || "",
    };
  });

  const totalAwarded =
    Math.round(
      normalizedBreakdown.reduce((sum, b) => sum + b.awardedMarks, 0) * 100
    ) / 100;

  const confidence: "high" | "medium" | "low" =
    parsed.confidence === "low" || parsed.confidence === "medium"
      ? parsed.confidence
      : "high";

  return {
    studentName:
      params.studentName?.trim() || parsed.detectedStudentName?.trim() || "",
    rollNumber:
      params.rollNumber?.trim() || parsed.detectedRollNumber?.trim() || "",
    transcription: parsed.transcription || params.answerText || "",
    overallFeedback: parsed.overallFeedback || "",
    confidence,
    illegibleNote: parsed.illegibleNote || "",
    breakdown: normalizedBreakdown,
    totalAwarded,
    totalMarks: effectiveTotalMarks,
  };
}
