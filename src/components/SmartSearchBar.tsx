import { useEffect, useRef, useState } from 'react';
import { Heart, ImagePlus, Loader2, Network, Search, X } from 'lucide-react';
import { APP_CATEGORIES, type SiteLanguage } from '../types';
import { getUiText } from '../utils/i18n';

export type SearchMode = 'keyword' | 'semantic';
export type SortOption = 'featured' | 'newest' | 'downloads' | 'size';

interface SmartSearchBarProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  searchMode: SearchMode;
  onSearchModeChange: (mode: SearchMode) => void;
  query: string;
  onQueryChange: (q: string) => void;
  category: string;
  onCategoryChange: (cat: string) => void;
  sortBy: SortOption;
  onSortByChange: (sort: SortOption) => void;
  imageFile: File | null;
  onImageFileChange: (file: File | null) => void;
  onSubmitSemantic: () => void;
  semanticLoading: boolean;
  semanticError: string | null;
  semanticActive: boolean;
  semanticResultMode: 'text' | 'image' | 'multimodal' | null;
  onClearAll: () => void;
  resultCount: number;
  totalCount: number;
  savedCount?: number;
  language?: SiteLanguage;
}

const EXAMPLE_PROMPTS = [
  'keep my passwords safe offline',
  'focus timer for studying',
  'make music beats on Android',
  'fast offline arcade game',
];

export function SmartSearchBar({
  inputRef,
  searchMode,
  onSearchModeChange,
  query,
  onQueryChange,
  category,
  onCategoryChange,
  sortBy,
  onSortByChange,
  imageFile,
  onImageFileChange,
  onSubmitSemantic,
  semanticLoading,
  semanticError,
  semanticActive,
  semanticResultMode,
  onClearAll,
  resultCount,
  totalCount,
  savedCount = 0,
  language = 'en',
}: SmartSearchBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const t = getUiText(language).catalog;

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchMode === 'semantic') {
      onSubmitSemantic();
    }
  };

  const handlePickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) return;
    if (searchMode !== 'semantic') {
      onSearchModeChange('semantic');
    }
    onImageFileChange(file);
  };

  const categories = ['All', 'Saved', ...APP_CATEGORIES];
  const hasFilters = Boolean(query.trim() || category !== 'All' || imageFile || semanticActive);

  return (
    <div className="space-y-4">
      {/* Main Search Row */}
      <form
        onSubmit={handleFormSubmit}
        className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs sm:flex-row sm:items-center dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
      >
        {/* Mode segmented toggle */}
        <div
          role="group"
          aria-label="Search mode"
          className="flex shrink-0 items-center rounded-lg bg-slate-100 p-1 border border-slate-200 dark:bg-[#070913] dark:border-slate-400/12"
        >
          <button
            type="button"
            onClick={() => onSearchModeChange('keyword')}
            className={`min-h-[36px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              searchMode === 'keyword'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#171f3b] dark:text-white dark:shadow-none'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Filter
          </button>
          <button
            type="button"
            onClick={() => onSearchModeChange('semantic')}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              searchMode === 'semantic'
                ? 'bg-violet-100 text-violet-800 border border-violet-300 dark:bg-violet-500/22 dark:text-violet-200 dark:border-violet-400/35'
                : 'text-slate-600 hover:text-slate-900 border border-transparent dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Network className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Smart Match</span>
          </button>
        </div>

        {/* Text input */}
        <div className="relative flex min-w-0 flex-1 items-center">
          <Search
            className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400 dark:text-slate-500"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            aria-label={
              searchMode === 'semantic'
                ? 'Describe what kind of Android app you need'
                : 'Search apps by name, category, or description'
            }
            placeholder={
              searchMode === 'semantic'
                ? 'Describe what you need (e.g. “offline password vault”) or upload an image…'
                : t.searchPlaceholder
            }
            className="min-h-[42px] w-full rounded-lg bg-slate-50 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 border border-slate-200 focus:border-cyan-500 focus:bg-white focus:outline-none dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:border-slate-400/12 dark:focus:border-cyan-400/50 dark:focus:bg-[#090d1c]"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              aria-label="Clear search text"
              className="absolute right-2.5 inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:text-slate-900 cursor-pointer dark:text-slate-400 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Multimodal visual match upload + submit or Sort */}
        <div className="flex shrink-0 items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handlePickImage}
            className="hidden"
            aria-label="Upload screenshot or icon to match similar apps"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Match by reference image or icon"
            aria-label="Match by reference image"
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              imageFile
                ? 'border-violet-400 bg-violet-50 text-violet-800 dark:border-violet-400/50 dark:bg-violet-500/16 dark:text-violet-200'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950 dark:border-slate-400/16 dark:bg-[#131932] dark:text-slate-300 dark:hover:border-slate-300/30 dark:hover:text-white'
            }`}
          >
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden xl:inline">{imageFile ? 'Image set' : 'By Image'}</span>
          </button>

          {searchMode === 'semantic' ? (
            <button
              type="submit"
              disabled={semanticLoading || (!query.trim() && !imageFile)}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer dark:bg-violet-500 dark:hover:bg-violet-400"
            >
              {semanticLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Ranking…</span>
                </>
              ) : (
                <span>Match Apps</span>
              )}
            </button>
          ) : (
            <label className="flex items-center">
              <span className="sr-only">Sort apps by</span>
              <select
                value={sortBy}
                onChange={(e) => onSortByChange(e.target.value as SortOption)}
                className="min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 focus:border-cyan-500 focus:outline-none cursor-pointer dark:border-slate-400/16 dark:bg-[#131932] dark:text-slate-200 dark:focus:border-cyan-400/50"
              >
                <option value="featured">Sort: Featured</option>
                <option value="newest">Sort: Newest</option>
                <option value="downloads">Sort: Most Installed</option>
                <option value="size">Sort: Smallest APK</option>
              </select>
            </label>
          )}
        </div>
      </form>

      {/* Multimodal attached image preview + quick semantic query suggestions */}
      {searchMode === 'semantic' && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Try:</span>
            {EXAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => onQueryChange(sample)}
                className="text-slate-700 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-violet-700 hover:decoration-violet-500 cursor-pointer dark:text-slate-300 dark:decoration-slate-600 dark:hover:text-violet-300 dark:hover:decoration-violet-400"
              >
                {sample}
              </button>
            ))}
          </div>

          {imageFile && imagePreview && (
            <div className="flex items-center gap-2.5 rounded-lg border border-violet-300 bg-violet-50 px-2.5 py-1.5 dark:border-violet-400/30 dark:bg-[#121730]">
              <img
                src={imagePreview}
                alt="Selected visual search reference"
                className="h-7 w-7 rounded object-cover"
              />
              <span className="max-w-[160px] truncate text-xs text-slate-800 dark:text-slate-200">
                {imageFile.name}
              </span>
              <button
                type="button"
                onClick={() => onImageFileChange(null)}
                aria-label="Remove reference image"
                className="text-slate-500 hover:text-slate-900 cursor-pointer dark:text-slate-400 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Semantic error or status feedback */}
      {semanticError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-orange-300 bg-orange-50 px-4 py-3 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
        >
          <span>{semanticError}</span>
          <button
            type="button"
            onClick={onClearAll}
            className="shrink-0 font-medium text-orange-900 underline hover:text-orange-950 cursor-pointer dark:text-orange-100 dark:hover:text-white"
          >
            Reset
          </button>
        </div>
      )}

      {/* Category Filter Tabs + Result Count */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0"
          role="group"
          aria-label="Filter by category"
        >
          {categories.map((cat) => {
            const active = category === cat;
            const isSavedTab = cat === 'Saved';
            return (
              <button
                key={cat}
                type="button"
                data-testid={`cat-tab-${cat.toLowerCase()}`}
                onClick={() => onCategoryChange(cat)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-[#070913]'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#11162a] dark:hover:text-slate-100'
                }`}
              >
                {isSavedTab && (
                  <Heart
                    className={`h-3 w-3 ${active ? 'fill-current' : 'text-rose-500'}`}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {cat === 'All'
                    ? t.allCategories
                    : isSavedTab
                      ? `${t.savedFilter} (${savedCount})`
                      : cat}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            {semanticActive
              ? `${resultCount} ranked (${semanticResultMode || 'semantic'} similarity)`
              : `Showing ${resultCount} of ${totalCount}`}
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={onClearAll}
              className="font-medium text-cyan-700 hover:text-cyan-800 hover:underline whitespace-nowrap cursor-pointer dark:text-cyan-300 dark:hover:text-cyan-200"
            >
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
