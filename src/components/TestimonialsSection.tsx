import React from 'react';
import { MessageSquareQuote, Star } from 'lucide-react';
import type { PublicAppReview, SiteLanguage } from '../types';
import { getUiText } from '../utils/i18n';

interface TestimonialsSectionProps {
  reviews: readonly PublicAppReview[];
  language: SiteLanguage;
}

export const TestimonialsSection: React.FC<TestimonialsSectionProps> = ({
  reviews,
  language,
}) => {
  const ui = getUiText(language);

  const showcaseReviews = reviews.filter((r) => r.comment && r.comment.trim().length > 0).slice(0, 6);
  if (showcaseReviews.length === 0) {
    return null;
  }

  return (
    <section
      id="testimonials"
      aria-labelledby="testimonials-heading"
      className="py-16 sm:py-20 border-t border-slate-200/80 dark:border-[#18203c]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-10">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-cyan-700 dark:text-cyan-300">
            {ui.testimonials.eyebrow}
          </p>
          <h2
            id="testimonials-heading"
            className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
          >
            {ui.testimonials.heading}
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {ui.testimonials.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {showcaseReviews.map((review) => {
            const ratingValue = typeof review.rating === 'number' && review.rating > 0 ? review.rating : 5;
            const dateStr = (() => {
              try {
                return new Date(review.createdAt).toLocaleDateString('en-US', {
                  month: 'short',
                  year: 'numeric',
                });
              } catch {
                return '';
              }
            })();

            const isShop = review.appId.startsWith('shop:');
            const targetLabel = review.appName || (isShop ? 'ZenthioniX Shop' : 'Android Release');

            return (
              <article
                key={review.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-[#1e2644] bg-white dark:bg-[#0e1326] p-6 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div
                      className="flex items-center gap-0.5 text-amber-500 dark:text-amber-400"
                      aria-label={`${ratingValue} out of 5 stars`}
                    >
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-3.5 h-3.5 ${
                            star <= ratingValue
                              ? 'fill-current'
                              : 'text-slate-300 dark:text-slate-700'
                          }`}
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                    <MessageSquareQuote
                      className="w-4 h-4 text-slate-300 dark:text-slate-700"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    “{review.comment}”
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-[#1a223e]">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {review.authorName || 'Verified User'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {[targetLabel, review.appVersion ? `v${review.appVersion}` : '', dateStr]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
