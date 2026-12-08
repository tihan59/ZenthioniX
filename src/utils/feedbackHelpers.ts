export const FEEDBACK_MIN_CHARS = 3;
export const FEEDBACK_MAX_CHARS = 500;
export const FEEDBACK_MAX_NAME = 60;
export const FEEDBACK_MAX_EMAIL = 120;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface RawFeedbackInput {
  comment?: unknown;
  name?: unknown;
  email?: unknown;
  rating?: unknown;
}

export interface ValidatedFeedback {
  comment: string;
  name: string;
  email: string;
  rating?: number;
}

export type FeedbackValidationResult =
  | { ok: true; value: ValidatedFeedback }
  | { ok: false; error: string };

export function validateAppFeedback(input: RawFeedbackInput): FeedbackValidationResult {
  const comment = typeof input.comment === 'string' ? input.comment.trim() : '';
  const rawName = typeof input.name === 'string' ? input.name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim() : '';

  if (comment.length < FEEDBACK_MIN_CHARS) {
    return {
      ok: false,
      error: `Please write at least ${FEEDBACK_MIN_CHARS} characters of feedback.`,
    };
  }
  if (comment.length > FEEDBACK_MAX_CHARS) {
    return {
      ok: false,
      error: `Feedback must be ${FEEDBACK_MAX_CHARS} characters or fewer.`,
    };
  }
  if (rawName.length > FEEDBACK_MAX_NAME) {
    return {
      ok: false,
      error: `Name must be ${FEEDBACK_MAX_NAME} characters or fewer.`,
    };
  }
  if (email.length > FEEDBACK_MAX_EMAIL) {
    return {
      ok: false,
      error: `Email must be ${FEEDBACK_MAX_EMAIL} characters or fewer.`,
    };
  }
  if (email.length > 0 && !EMAIL_RE.test(email)) {
    return {
      ok: false,
      error: 'Please enter a valid email address or leave it blank.',
    };
  }

  let rating: number | undefined;
  if (input.rating !== undefined && input.rating !== null && input.rating !== '') {
    const num = Number(input.rating);
    if (!Number.isInteger(num) || num < 1 || num > 5) {
      return {
        ok: false,
        error: 'Rating must be between 1 and 5 stars.',
      };
    }
    rating = num;
  }

  return {
    ok: true,
    value: {
      comment,
      name: rawName || 'Anonymous User',
      email,
      ...(rating !== undefined ? { rating } : {}),
    },
  };
}
