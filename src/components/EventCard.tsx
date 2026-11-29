import { Calendar, MapPin, Ticket, Trophy, Users } from "lucide-react";
import { formatDate } from "../api";
import type { AuthUser, FestEvent, TicketRecord } from "../types";

interface EventCardProps {
  event: FestEvent;
  user: AuthUser;
  busyEventId: number | null;
  onRegister: (event: FestEvent) => void;
  onUnregister: (event: FestEvent) => void;
  onViewTicket: (ticket: TicketRecord) => void;
  onEdit: (event: FestEvent) => void;
  onDelete: (event: FestEvent) => void;
  onAssignVolunteer: (event: FestEvent) => void;
}

export function EventCard({
  event,
  user,
  busyEventId,
  onRegister,
  onUnregister,
  onViewTicket,
  onEdit,
  onDelete,
  onAssignVolunteer,
}: EventCardProps) {
  const canManage =
    user.role === "admin" || (user.role === "organizer" && event.created_by === user.id);
  const isFull = event.registration_count >= event.capacity;
  const isBusy = busyEventId === event.id;
  const fillPct = event.capacity
    ? Math.min(100, Math.round((event.registration_count / event.capacity) * 100))
    : 0;

  return (
    <article className="group flex min-h-[285px] flex-col rounded-xl border border-[#232A3B] bg-[#10141D] p-5 transition-colors hover:border-[#3A4661]">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-mono font-bold tracking-[0.1em] text-[#F59E0B] uppercase">
          {event.category}
        </span>
        <span className="font-mono text-[11px] tabular-nums text-[#94A3B8]">
          {event.registration_count} / {event.capacity} spots
        </span>
      </div>

      {/* Precision capacity bar */}
      <div className="mt-2.5 h-[2px] w-full overflow-hidden rounded-full bg-[#1C2333]">
        <div
          className="h-full rounded-full bg-[#F59E0B] transition-all duration-300"
          style={{ width: `${fillPct}%` }}
        />
      </div>

      <h3 className="mt-4 mb-1.5 font-display text-[19px] font-bold leading-[1.25] tracking-[-0.015em] text-white">
        {event.name}
      </h3>

      <p className="line-clamp-2 m-0 text-xs leading-[1.6] text-[#94A3B8]">
        {event.description}
      </p>

      <div className="my-4 grid gap-1.5 text-[11px] text-[#CBD5E1]">
        <div className="flex items-center gap-2 tabular-nums">
          <Calendar className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
          <span>
            {formatDate(event.date)} ·{" "}
            <span className="font-mono text-[11px]">
              {event.start_time}–{event.end_time}
            </span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <MapPin className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
          <span>{event.venue}</span>
        </div>
        <div className="flex items-center gap-3 pt-0.5 text-[11px] text-[#94A3B8]">
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3 w-3 text-[#64748B]" aria-hidden="true" />
            {event.format}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5 text-[#E2E8F0]">
            <Trophy className="h-3 w-3 text-[#F59E0B]" aria-hidden="true" />
            {event.prize}
          </span>
        </div>
        {canManage && (
          <p className="mt-1 mb-0 text-[11px] text-[#94A3B8]">
            Volunteers:{" "}
            {event.assigned_volunteers.length > 0 ? (
              <span className="font-medium text-[#E2E8F0]">
                {event.assigned_volunteers.map((v) => v.name).join(", ")}
              </span>
            ) : (
              <span className="text-[#64748B]">None assigned</span>
            )}
          </p>
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-[#1C2333] pt-3.5">
        {user.role === "participant" && (
          <>
            {event.my_status === "registered" ? (
              <>
                {event.my_ticket && (
                  <button
                    type="button"
                    onClick={() => onViewTicket(event.my_ticket!)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-[11px] font-bold text-[#041A12] transition hover:bg-[#059669] whitespace-nowrap shrink-0"
                  >
                    <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                    View Ticket
                  </button>
                )}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onUnregister(event)}
                  className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[#2A3347] bg-[#171C28] px-3 py-1.5 text-[11px] font-semibold text-[#CBD5E1] transition hover:border-[#EF4444]/60 hover:text-[#F87171] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isFull || isBusy}
                onClick={() => onRegister(event)}
                className="inline-flex min-h-[34px] items-center justify-center rounded-lg bg-[#F59E0B] px-4 py-1.5 text-[11px] font-bold text-[#080A0F] transition hover:bg-[#D97706] disabled:cursor-not-allowed disabled:bg-[#232A3B] disabled:text-[#64748B] whitespace-nowrap shrink-0"
              >
                {isFull ? "Full" : isBusy ? "Issuing pass..." : "Register & get ticket"}
              </button>
            )}
          </>
        )}

        {canManage && (
          <>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onEdit(event)}
              className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[#2A3347] bg-[#171C28] px-3 py-1.5 text-[11px] font-semibold text-[#E2E8F0] transition hover:border-[#F59E0B] hover:text-[#F59E0B] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Edit
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onAssignVolunteer(event)}
              className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[#2A3347] bg-[#171C28] px-3 py-1.5 text-[11px] font-semibold text-[#E2E8F0] transition hover:border-[#F59E0B] hover:text-[#F59E0B] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Assign volunteers
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onDelete(event)}
              className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[#3F2226] bg-transparent px-3 py-1.5 text-[11px] font-semibold text-[#F87171] transition hover:bg-[#2A1518] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Delete
            </button>
          </>
        )}

        {user.role === "volunteer" && (
          <span
            className={`text-[11px] font-bold ${
              event.volunteer_assigned ? "text-[#10B981]" : "text-[#64748B]"
            }`}
          >
            {event.volunteer_assigned ? "Assigned to help" : "Not assigned"}
          </span>
        )}

        {!canManage && user.role !== "participant" && user.role !== "volunteer" && (
          <span className="text-[11px] text-[#64748B]">Managed by another organizer</span>
        )}
      </div>
    </article>
  );
}
