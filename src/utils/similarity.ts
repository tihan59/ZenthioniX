/**
 * Pure vector math helpers for cosine similarity ranking with gemini-embedding-2.
 */

export function dotProduct(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

export function vectorNorm(v: readonly number[]): number {
  let sumSq = 0;
  for (let i = 0; i < v.length; i++) {
    sumSq += v[i] * v[i];
  }
  return Math.sqrt(sumSq);
}

/**
 * Computes normalized cosine similarity in [-1, 1] (returns 0 on zero-norm or empty vectors).
 */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  const normA = vectorNorm(a);
  const normB = vectorNorm(b);
  if (normA === 0 || normB === 0) return 0;
  const raw = dotProduct(a, b) / (normA * normB);
  if (!Number.isFinite(raw)) return 0;
  return Math.max(-1, Math.min(1, raw));
}

export interface ScoredCandidate<T> {
  item: T;
  score: number;
}

/**
 * Ranks items by descending cosine similarity to the query embedding.
 */
export function rankBySimilarity<T>(
  queryVector: readonly number[],
  candidates: ReadonlyArray<{ item: T; vector: readonly number[] }>,
  options: { limit?: number; minScore?: number } = {},
): ScoredCandidate<T>[] {
  const minScore = options.minScore ?? -1;
  const scored = candidates
    .map(({ item, vector }) => ({
      item,
      score: cosineSimilarity(queryVector, vector),
    }))
    .filter((entry) => entry.score >= minScore)
    .sort((a, b) => b.score - a.score);

  if (options.limit && options.limit > 0) {
    return scored.slice(0, options.limit);
  }
  return scored;
}

/**
 * Builds the canonical rich text representation of an app release for embedding indexing.
 */
export function buildAppEmbeddingText(app: {
  name: string;
  category: string;
  version: string;
  description: string;
  releaseNotes: string;
  packageId: string;
  minAndroid: string;
}): string {
  return [
    `Android App: ${app.name} (${app.version})`,
    `Category: ${app.category}`,
    `Package: ${app.packageId} · Requires ${app.minAndroid}`,
    `Description: ${app.description}`,
    app.releaseNotes ? `Release Notes: ${app.releaseNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
