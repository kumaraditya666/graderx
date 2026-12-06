import type { GradedSubmission, SimilarityMatch } from "../types.ts";

const STOP_WORDS = new Set([
  "the", "and", "that", "have", "for", "not", "with", "you", "this", "but",
  "his", "from", "they", "say", "her", "she", "will", "one", "all", "would",
  "there", "their", "what", "out", "about", "who", "get", "which", "when",
  "make", "can", "like", "time", "just", "him", "know", "take", "into",
  "your", "good", "some", "could", "them", "see", "other", "than", "then",
  "now", "look", "only", "come", "its", "over", "think", "also", "back",
  "after", "use", "two", "how", "our", "work", "first", "well", "way",
  "even", "new", "want", "because", "any", "these", "give", "most", "are",
  "was", "were", "been", "being", "has", "had", "does", "did", "doing",
  "into", "such", "through", "where", "each", "more", "very", "here",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function buildTrigrams(tokens: string[]): Set<string> {
  const grams = new Set<string>();
  for (let i = 0; i <= tokens.length - 3; i++) {
    grams.add(`${tokens[i]}_${tokens[i + 1]}_${tokens[i + 2]}`);
  }
  return grams;
}

function buildTokenFreq(tokens: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of tokens) {
    map.set(t, (map.get(t) || 0) + 1);
  }
  return map;
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [, v] of a) normA += v * v;
  for (const [, v] of b) normB += v * v;
  if (normA === 0 || normB === 0) return 0;
  for (const [k, v] of a) {
    const bv = b.get(k);
    if (bv) dot += v * bv;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const g of a) {
    if (b.has(g)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Computes pairwise text similarity within each exam to flag potential copying.
 * Ignores very short answers (< 12 meaningful tokens) to avoid false positives.
 */
export function computeSimilarityMap(
  submissions: GradedSubmission[],
  thresholdPct = 72
): Record<string, SimilarityMatch[]> {
  const result: Record<string, SimilarityMatch[]> = {};

  // Group by examId
  const byExam = new Map<string, GradedSubmission[]>();
  for (const sub of submissions) {
    const arr = byExam.get(sub.examId) || [];
    arr.push(sub);
    byExam.set(sub.examId, arr);
  }

  for (const [, group] of byExam) {
    if (group.length < 2) continue;

    const prepared = group.map((s) => {
      const tokens = tokenize(s.transcription || s.answerText || "");
      return {
        sub: s,
        tokens,
        freq: buildTokenFreq(tokens),
        trigrams: buildTrigrams(tokens),
      };
    });

    for (let i = 0; i < prepared.length; i++) {
      const a = prepared[i];
      if (a.tokens.length < 12) continue;

      for (let j = i + 1; j < prepared.length; j++) {
        const b = prepared[j];
        if (b.tokens.length < 12) continue;

        const cos = cosineSimilarity(a.freq, b.freq);
        const jac = jaccardSimilarity(a.trigrams, b.trigrams);
        // Weighted blend emphasizing both shared vocabulary and shared phrasing order
        const score = Math.round((cos * 0.45 + jac * 0.55) * 100);

        if (score >= thresholdPct) {
          result[a.sub.id] = result[a.sub.id] || [];
          result[a.sub.id].push({
            otherSubmissionId: b.sub.id,
            otherStudentName: b.sub.studentName || "Unnamed Student",
            otherRollNumber: b.sub.rollNumber || "—",
            similarityPct: score,
          });

          result[b.sub.id] = result[b.sub.id] || [];
          result[b.sub.id].push({
            otherSubmissionId: a.sub.id,
            otherStudentName: a.sub.studentName || "Unnamed Student",
            otherRollNumber: a.sub.rollNumber || "—",
            similarityPct: score,
          });
        }
      }
    }
  }

  for (const id of Object.keys(result)) {
    result[id].sort((x, y) => y.similarityPct - x.similarityPct);
  }

  return result;
}
