import { useState, type FormEvent } from "react";
import { Calendar, Clock, MapPin, Ticket, Trophy, Users, X } from "lucide-react";
import { formatDate } from "../api";
import type { AuthUser, FestEvent, TicketRecord, VolunteerSummary } from "../types";

interface ConfirmDeleteModalProps {
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDeleteModal({
  title,
  description,
  confirmLabel = "Delete",
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDeleteModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-[420px] rounded-2xl border border-[#232A3B] bg-[#10141D] p-6 text-[#F1F5F9] shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <h3
            id="confirm-modal-title"
            className="m-0 font-display text-lg font-bold text-white"
          >
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="rounded-md p-1 text-[#94A3B8] transition hover:bg-[#171C28] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2.5 mb-6 text-xs leading-relaxed text-[#94A3B8]">{description}</p>
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[38px] rounded-lg border border-[#2A3347] bg-[#171C28] px-4 py-2 text-xs font-semibold text-[#E2E8F0] transition hover:border-[#475569]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="min-h-[38px] rounded-lg bg-[#EF4444] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#DC2626] disabled:opacity-60"
          >
            {busy ? "Removing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface VolunteerModalProps {
  event: FestEvent;
  volunteers: VolunteerSummary[];
  busy: boolean;
  onAssign: (username: string) => Promise<void>;
  onRemove: (volunteerId: number) => Promise<void>;
  onClose: () => void;
}

export function VolunteerModal({
  event,
  volunteers,
  busy,
  onAssign,
  onRemove,
  onClose,
}: VolunteerModalProps) {
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");

  const availableVolunteers = volunteers.filter(
    (v) => !event.assigned_volunteers.some((assigned) => assigned.id === v.id)
  );

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const target = username.trim();
    if (!target) {
      setError("Enter or select a volunteer username.");
      return;
    }
    try {
      await onAssign(target);
      setUsername("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign volunteer.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="volunteer-modal-title"
    >
      <div className="w-full max-w-[480px] rounded-2xl border border-[#232A3B] bg-[#10141D] p-6 text-[#F1F5F9] shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="mb-1 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
              Volunteer Roster
            </p>
            <h3
              id="volunteer-modal-title"
              className="m-0 font-display text-lg font-bold text-white"
            >
              {event.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md p-1 text-[#94A3B8] transition hover:bg-[#171C28] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5">
          <label
            htmlFor="volunteer-username-input"
            className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
          >
            Assign by username
          </label>
          <div className="flex gap-2">
            <input
              id="volunteer-username-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. priya_vol"
              className="min-h-[42px] flex-1 rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
            />
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#080A0F] transition hover:bg-[#D97706] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              Assign
            </button>
          </div>
          {error && <p className="mt-2 text-xs font-medium text-[#F87171]">{error}</p>}
        </form>

        {availableVolunteers.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-[11px] font-semibold text-[#94A3B8]">
              Available campus volunteers (1-click assign)
            </p>
            <div className="flex flex-wrap gap-2">
              {availableVolunteers.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  disabled={busy}
                  onClick={() => onAssign(v.username).catch((err) => setError(err.message))}
                  className="rounded-lg border border-[#2A3347] bg-[#171C28] px-3 py-1.5 text-[11px] font-semibold text-[#E2E8F0] transition hover:border-[#F59E0B] hover:text-[#F59E0B]"
                >
                  + {v.name} (@{v.username})
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 border-t border-[#1E2636] pt-4">
          <p className="mb-2 text-[11px] font-semibold text-[#94A3B8]">
            Assigned to this event ({event.assigned_volunteers.length})
          </p>
          {event.assigned_volunteers.length === 0 ? (
            <p className="text-xs text-[#64748B]">No volunteers assigned yet.</p>
          ) : (
            <ul className="m-0 grid list-none gap-2 p-0">
              {event.assigned_volunteers.map((v) => (
                <li
                  key={v.id}
                  className="flex items-center justify-between rounded-lg border border-[#1E2636] bg-[#0B0E16] px-3 py-2 text-xs"
                >
                  <div>
                    <strong className="font-semibold text-white">{v.name}</strong>
                    <span className="ml-2 font-mono text-[11px] text-[#94A3B8]">
                      @{v.username}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRemove(v.id)}
                    className="text-[11px] font-semibold text-[#F87171] hover:underline"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

interface EventDetailModalProps {
  event: FestEvent;
  user: AuthUser;
  busy: boolean;
  onRegister: (event: FestEvent) => void;
  onUnregister: (event: FestEvent) => void;
  onViewTicket: (ticket: TicketRecord) => void;
  onEdit: (event: FestEvent) => void;
  onDelete: (event: FestEvent) => void;
  onAssignVolunteer: (event: FestEvent) => void;
  onClose: () => void;
}

export function EventDetailModal({
  event,
  user,
  busy,
  onRegister,
  onUnregister,
  onViewTicket,
  onEdit,
  onDelete,
  onAssignVolunteer,
  onClose,
}: EventDetailModalProps) {
  const canManage =
    user.role === "admin" || (user.role === "organizer" && event.created_by === user.id);
  const isFull = event.registration_count >= event.capacity;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-title"
    >
      <div className="w-full max-w-[500px] rounded-2xl border border-[#232A3B] bg-[#10141D] p-6 text-[#F1F5F9] shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="mb-1 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
              {event.category}
            </p>
            <h3
              id="event-detail-title"
              className="m-0 font-display text-xl font-bold tracking-tight text-white"
            >
              {event.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md p-1 text-[#94A3B8] transition hover:bg-[#171C28] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 mb-4 text-xs leading-[1.65] text-[#94A3B8]">{event.description}</p>

        <div className="grid gap-2.5 rounded-xl border border-[#1E2636] bg-[#0B0E16] p-4 text-xs text-[#CBD5E1]">
          <div className="flex items-center gap-2.5">
            <Calendar className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
            <span className="tabular-nums font-medium">{formatDate(event.date)}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Clock className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
            <span className="font-mono text-[11px] tabular-nums">
              {event.start_time}–{event.end_time}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <MapPin className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
            <span>{event.venue}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Users className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
            <span className="font-mono text-[11px] tabular-nums">
              {event.registration_count} / {event.capacity} registered · {event.format}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <Trophy className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
            <span>{event.prize}</span>
          </div>
        </div>

        {canManage && event.assigned_volunteers.length > 0 && (
          <p className="mt-3 mb-0 text-[11px] text-[#94A3B8]">
            Volunteers:{" "}
            <span className="font-medium text-white">
              {event.assigned_volunteers.map((v) => v.name).join(", ")}
            </span>
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#1E2636] pt-4">
          {user.role === "participant" && (
            <>
              {event.my_status === "registered" ? (
                <>
                  {event.my_ticket && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onViewTicket(event.my_ticket!);
                      }}
                      className="mr-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-bold text-[#041A12] transition hover:bg-[#059669]"
                    >
                      <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                      View Ticket
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUnregister(event)}
                    className="min-h-[38px] rounded-lg border border-[#2A3347] bg-[#171C28] px-4 py-2 text-xs font-semibold text-[#CBD5E1] transition hover:border-[#EF4444]/60 hover:text-[#F87171] disabled:opacity-50"
                  >
                    Cancel registration
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={isFull || busy}
                  onClick={() => onRegister(event)}
                  className="min-h-[38px] rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#080A0F] transition hover:bg-[#D97706] disabled:cursor-not-allowed disabled:bg-[#232A3B] disabled:text-[#64748B]"
                >
                  {isFull ? "Full" : "Register & get ticket"}
                </button>
              )}
            </>
          )}

          {canManage && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  onClose();
                  onEdit(event);
                }}
                className="min-h-[38px] rounded-lg border border-[#2A3347] bg-[#171C28] px-3.5 py-2 text-xs font-semibold text-[#E2E8F0] transition hover:border-[#F59E0B] hover:text-[#F59E0B]"
              >
                Edit
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  onClose();
                  onAssignVolunteer(event);
                }}
                className="min-h-[38px] rounded-lg border border-[#2A3347] bg-[#171C28] px-3.5 py-2 text-xs font-semibold text-[#E2E8F0] transition hover:border-[#F59E0B] hover:text-[#F59E0B]"
              >
                Assign volunteers
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  onClose();
                  onDelete(event);
                }}
                className="min-h-[38px] rounded-lg border border-[#3F2226] bg-transparent px-3.5 py-2 text-xs font-semibold text-[#F87171] transition hover:bg-[#2A1518]"
              >
                Delete
              </button>
            </>
          )}

          {user.role === "volunteer" && (
            <span
              className={`mr-auto text-xs font-bold ${
                event.volunteer_assigned ? "text-[#10B981]" : "text-[#64748B]"
              }`}
            >
              {event.volunteer_assigned ? "Assigned to help" : "Not assigned"}
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg border border-[#2A3347] bg-[#171C28] px-4 py-2 text-xs font-semibold text-[#CBD5E1] transition hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
