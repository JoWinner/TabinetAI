const { createHash } = require('node:crypto');

function normalizeReview(review) {
  const text = (value, limit) => typeof value === 'string' && value.trim() && value.length <= limit;
  if (!review || !text(review.title, 240) || !text(review.summary, 4000)
      || !Array.isArray(review.checks) || !review.checks.length || review.checks.length > 30
      || !review.checks.every((check) => text(check, 500))) {
    throw new Error('The candidate is missing its review summary or verification results.');
  }
  return { title: review.title, summary: review.summary, checks: [...review.checks] };
}

function reviewDigest(review) {
  return createHash('sha256').update(JSON.stringify(normalizeReview(review))).digest('hex');
}

module.exports = { normalizeReview, reviewDigest };
