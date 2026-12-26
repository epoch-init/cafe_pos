import { useTranslation } from 'react-i18next';
import {
  Sparkles, CheckCheck, Tag, ShieldCheck, Wrench, Zap, Check, Star, ArrowLeft
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import useChangelogStore from '../store/changelogStore';

export default function Changelog() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    releases,
    latestVersion,
    isNewChange,
    markAsViewed,
    markAllAsViewed,
    hasUnread
  } = useChangelogStore();

  const handleMarkAll = () => {
    markAllAsViewed();
    toast.success(t('all_viewed') || 'All updates marked as viewed!');
  };

  const getTypeBadge = (type) => {
    switch (type) {
      case 'feature':
        return {
          label: t('type_feature') || 'Feature',
          icon: Zap,
          cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
        };
      case 'fix':
        return {
          label: t('type_fix') || 'Fix',
          icon: Wrench,
          cls: 'bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300 border-sky-300 dark:border-sky-800'
        };
      case 'security':
        return {
          label: t('type_security') || 'Security',
          icon: ShieldCheck,
          cls: 'bg-purple-100 text-purple-700 dark:bg-purple-950/80 dark:text-purple-300 border-purple-300 dark:border-purple-800'
        };
      case 'performance':
        return {
          label: t('type_performance') || 'Speed',
          icon: Tag,
          cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300 border-amber-300 dark:border-amber-800'
        };
      default:
        return {
          label: type,
          icon: Tag,
          cls: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300 border-border-light'
        };
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-bg-main overflow-y-auto">

      {/* Header Bar */}
      <header className="px-4 sm:px-8 py-5 shrink-0 border-b border-border-light bg-surface flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="p-2 sm:p-2.5 rounded-2xl bg-bg-main border border-border-light text-text-muted hover:text-text-main hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors shadow-sm"
            title="Go Back"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-text-main flex items-center gap-2">
              <Sparkles className="text-brand-orange" size={24} />
              {t('changelog') || 'Release Notes & Changelog'}
            </h1>
            <p className="text-xs text-text-muted mt-0.5">
              {t('changelog_desc') || 'Track newly deployed features, security updates, and bug fixes'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-start">
          <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-brand-orange-light text-brand-orange border border-brand-orange/30">
            v{latestVersion}
          </span>

          {hasUnread() && (
            <button
              onClick={handleMarkAll}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 active:scale-95 transition-all"
            >
              <CheckCheck size={14} />
              <span>{t('mark_all_read') || 'Mark All as Viewed'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Timeline Releases Container */}
      <div className="p-4 sm:p-8 max-w-4xl w-full mx-auto space-y-8 pb-16">
        {releases.map((release) => {
          const hasUnseenInRelease = release.changes.some((c) => isNewChange(c.id));

          return (
            <div key={release.version} className="space-y-3">
              {/* Version Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border-light">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-base sm:text-lg font-black text-text-main">
                    v{release.version}
                  </span>
                  <span className="text-xs text-text-muted font-mono">
                    ({new Date(release.release_date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })})
                  </span>
                  <span className="text-sm font-bold text-brand-orange hidden sm:inline">
                    • {release.title}
                  </span>
                </div>

                {hasUnseenInRelease && (
                  <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-amber-500/15 text-brand-orange border border-amber-500/30 animate-pulse">
                    <Star size={11} /> Unreviewed
                  </span>
                )}
              </div>

              {/* Changes List */}
              <div className="space-y-3">
                {release.changes.map((change) => {
                  const isNew = isNewChange(change.id);
                  const badge = getTypeBadge(change.type);
                  const Icon = badge.icon;

                  return (
                    <div
                      key={change.id}
                      onClick={() => isNew && markAsViewed(change.id)}
                      className={`p-4 rounded-2xl border transition-all relative ${isNew
                          ? 'bg-amber-500/[0.06] dark:bg-amber-500/[0.09] border-brand-orange/60 shadow-md ring-1 ring-brand-orange/30 cursor-pointer'
                          : 'bg-surface border-border-light'
                        }`}
                    >
                      <div className="flex items-start justify-between gap-3 mb-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase border ${badge.cls}`}>
                            <Icon size={11} />
                            {badge.label}
                          </span>

                          <h3 className="font-bold text-sm text-text-main">
                            {change.title}
                          </h3>

                          {isNew && (
                            <span className="px-2 py-0.2 rounded-full text-[9px] font-black uppercase tracking-wider bg-brand-orange text-white shadow-sm animate-pulse">
                              {t('new_badge') || 'NEW'}
                            </span>
                          )}
                        </div>

                        {isNew && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              markAsViewed(change.id);
                            }}
                            className="text-[11px] font-bold text-brand-orange hover:underline shrink-0 flex items-center gap-1"
                            title="Mark this update as reviewed"
                          >
                            <Check size={13} />
                            <span className="hidden sm:inline">Got it</span>
                          </button>
                        )}
                      </div>

                      <p className="text-xs text-text-muted leading-relaxed font-sans">
                        {change.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

    </div>
  );
}