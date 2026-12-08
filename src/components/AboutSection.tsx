import { useState } from 'react';

const PROFILE_PHOTO_SRC = '/assets/founder-avatar.jpg';

export function AboutSection() {
  const [imageError, setImageError] = useState(false);

  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="scroll-mt-16 border-t border-slate-200 bg-[#f8fafc] transition-colors duration-200 [content-visibility:auto] [contain-intrinsic-size:auto_360px] dark:border-slate-400/12 dark:bg-[#070913]"
    >
      <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8 sm:py-20">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:items-center lg:gap-10">
          <div className="lg:col-span-4">
            <h2
              id="about-heading"
              className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50"
            >
              About Me
            </h2>
          </div>

          <div className="lg:col-span-8">
            <article className="flex flex-col items-center gap-6 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs sm:flex-row sm:items-center sm:gap-8 sm:p-8 sm:text-left dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none">
              <div className="h-36 w-36 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 sm:h-44 sm:w-44 dark:border-slate-400/20 dark:bg-[#11162a]">
                {imageError ? (
                  <div
                    role="img"
                    aria-label="Horram Jawad Tihan"
                    className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-100 via-sky-100 to-slate-200 font-display text-3xl font-bold tracking-tight text-cyan-800 dark:from-[#161f3d] dark:via-[#10172e] dark:to-[#0a0f20] dark:text-cyan-300"
                  >
                    HJT
                  </div>
                ) : (
                  <img
                    src={PROFILE_PHOTO_SRC}
                    alt="Horram Jawad Tihan"
                    width={440}
                    height={440}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setImageError(true)}
                    className="h-full w-full object-cover object-top"
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-[1.85rem] dark:text-slate-50">
                  Horram Jawad Tihan
                </h3>

                <ul className="mt-4 divide-y divide-slate-200 border-t border-slate-200 text-sm text-slate-600 sm:text-[15px] dark:divide-slate-400/12 dark:border-slate-400/12 dark:text-slate-300">
                  <li className="py-2.5">Student</li>
                  <li className="py-2.5">
                    Owner of{' '}
                    <span className="font-semibold text-slate-900 dark:font-medium dark:text-slate-100">
                      ZenthioniX
                    </span>
                  </li>
                  <li className="pt-2.5 pb-0.5">
                    Developer of{' '}
                    <span className="font-semibold text-slate-900 dark:font-medium dark:text-slate-100">
                      FaizoWorld
                    </span>
                  </li>
                </ul>
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}
