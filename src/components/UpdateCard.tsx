import { formatShortTimestamp } from "../api";
import type { FestUpdate } from "../types";

interface UpdateCardProps {
  update: FestUpdate;
  canManage: boolean;
  onDelete?: (update: FestUpdate) => void;
}

export function UpdateCard({ update, canManage, onDelete }: UpdateCardProps) {
  const isResult = update.kind === "result";
  const dateLabel = formatShortTimestamp(update.created_at);

  return (
    <article className="rounded-xl border border-[#232A3B] bg-[#10141D] px-5 py-4 transition-colors hover:border-[#3A4661]">
      <div className="flex items-center gap-3">
        <span
          className={`font-mono text-[10px] font-bold tracking-[0.14em] uppercase ${
            isResult ? "text-[#10B981]" : "text-[#F59E0B]"
          }`}
        >
          {isResult ? "Competition result" : "Announcement"}
        </span>
        <time className="ml-auto font-mono text-[11px] tabular-nums text-[#64748B]">
          {dateLabel}
        </time>
        {canManage && onDelete && (
          <button
            type="button"
            onClick={() => onDelete(update)}
            className="ml-2 text-[11px] font-semibold text-[#F87171] hover:underline whitespace-nowrap shrink-0"
          >
            Remove
          </button>
        )}
      </div>
      <h3 className="mt-2 mb-1 font-display text-base font-bold leading-snug text-white">
        {update.title}
      </h3>
      <p className="m-0 whitespace-pre-wrap text-xs leading-[1.65] text-[#94A3B8]">
        {update.body}
      </p>
      {update.event_name && (
        <span className="mt-2.5 inline-block text-[11px] font-semibold text-[#F59E0B]">
          Related event · {update.event_name}
        </span>
      )}
    </article>
  );
}
