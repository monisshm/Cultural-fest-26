import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Fuse from "fuse.js";
import { Download, ScanLine, Search, Ticket, X } from "lucide-react";
import { motion } from "motion/react";
import { api, formatDate, getStoredToken } from "./api";
import { AuthScreen } from "./components/AuthScreen";
import { EventCard } from "./components/EventCard";
import { ConfirmDeleteModal, EventDetailModal, VolunteerModal } from "./components/Modals";
import { QrScannerModal } from "./components/QrScannerModal";
import { ScheduleCalendar } from "./components/ScheduleCalendar";
import { TicketModal, TicketPassCard } from "./components/TicketPass";
import { UpdateCard } from "./components/UpdateCard";
import type {
  AuthUser,
  EventReportRow,
  FestEvent,
  FestUpdate,
  TicketRecord,
  UserRole,
  ViewName,
  VolunteerSummary,
} from "./types";

const ROLE_NAMES: Record<UserRole, string> = {
  admin: "Admin",
  organizer: "Organizer",
  participant: "Participant",
  volunteer: "Volunteer",
};

const VIEW_TITLES: Record<ViewName, string> = {
  dashboard: "Overview",
  events: "Events",
  tickets: "Ticket Passes",
  schedule: "Schedule",
  announcements: "Updates & results",
  reports: "Reports",
};

interface EventFormState {
  id: number | null;
  name: string;
  category: string;
  date: string;
  venue: string;
  start_time: string;
  end_time: string;
  capacity: string;
  format: string;
  prize: string;
  description: string;
}

const EMPTY_EVENT_FORM: EventFormState = {
  id: null,
  name: "",
  category: "",
  date: "",
  venue: "",
  start_time: "",
  end_time: "",
  capacity: "",
  format: "Team (2–4)",
  prize: "₹25,000",
  description: "",
};

function useCountdown(targetIso: string) {
  const compute = useCallback(() => {
    const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const mins = Math.floor((diff / (1000 * 60)) % 60);
    const secs = Math.floor((diff / 1000) % 60);
    return {
      days: String(days).padStart(2, "0"),
      hours: String(hours).padStart(2, "0"),
      mins: String(mins).padStart(2, "0"),
      secs: String(secs).padStart(2, "0"),
    };
  }, [targetIso]);

  const [timeLeft, setTimeLeft] = useState(compute);

  useEffect(() => {
    const id = window.setInterval(() => setTimeLeft(compute()), 1000);
    return () => window.clearInterval(id);
  }, [compute]);

  return timeLeft;
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [activeView, setActiveView] = useState<ViewName>("dashboard");

  const [events, setEvents] = useState<FestEvent[]>([]);
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [updates, setUpdates] = useState<FestUpdate[]>([]);
  const [reports, setReports] = useState<EventReportRow[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerSummary[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  // Filters
  const [eventSearch, setEventSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [volunteerOnlyFilter, setVolunteerOnlyFilter] = useState(false);
  const [updateFilter, setUpdateFilter] = useState<"all" | "announcement" | "result">("all");
  const [scheduleMode, setScheduleMode] = useState<"calendar" | "table">("calendar");

  // Event Form
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventForm, setEventForm] = useState<EventFormState>(EMPTY_EVENT_FORM);
  const [eventFormError, setEventFormError] = useState("");
  const [savingEvent, setSavingEvent] = useState(false);
  const eventFormRef = useRef<HTMLFormElement | null>(null);

  // Update Form
  const [updateKind, setUpdateKind] = useState<"announcement" | "result">("announcement");
  const [updateEventId, setUpdateEventId] = useState("");
  const [updateTitle, setUpdateTitle] = useState("");
  const [updateBody, setUpdateBody] = useState("");
  const [updateFormError, setUpdateFormError] = useState("");
  const [savingUpdate, setSavingUpdate] = useState(false);

  // Action busy & modals
  const [busyEventId, setBusyEventId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { type: "event"; event: FestEvent }
    | { type: "update"; update: FestUpdate }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [volunteerModalEventId, setVolunteerModalEventId] = useState<number | null>(null);
  const [volunteerBusy, setVolunteerBusy] = useState(false);
  const [selectedCalendarEventId, setSelectedCalendarEventId] = useState<number | null>(null);
  const [activeTicketModal, setActiveTicketModal] = useState<TicketRecord | null>(null);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [checkingInTicketCode, setCheckingInTicketCode] = useState<string | null>(null);

  // Toast
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const countdown = useCountdown("2026-12-04T09:30:00");

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  const isManager = Boolean(user && (user.role === "admin" || user.role === "organizer"));
  const canScanTickets = Boolean(
    user && (user.role === "admin" || user.role === "organizer" || user.role === "volunteer")
  );

  const refreshData = useCallback(
    async (currentUser: AuthUser) => {
      setDataLoading(true);
      try {
        const manager = currentUser.role === "admin" || currentUser.role === "organizer";
        const [eventData, updateData, ticketData] = await Promise.all([
          api.getEvents(),
          api.getUpdates(),
          api.getTickets(),
        ]);
        setEvents(eventData.events);
        setUpdates(updateData.updates);
        setTickets(ticketData.tickets);

        if (manager) {
          const [reportData, volunteerData] = await Promise.all([
            api.getReports(),
            api.getVolunteers(),
          ]);
          setReports(reportData.reports);
          setVolunteers(volunteerData.volunteers);
        } else {
          setReports([]);
          setVolunteers([]);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Failed to load fest data.", true);
      } finally {
        setDataLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      if (!getStoredToken()) {
        if (active) setInitializing(false);
        return;
      }
      try {
        const { user: me } = await api.getMe();
        if (!active) return;
        setUser(me);
        await refreshData(me);
      } catch {
        // Session invalid or expired
      } finally {
        if (active) setInitializing(false);
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, [refreshData]);

  async function handleAuthenticated(authenticatedUser: AuthUser) {
    setUser(authenticatedUser);
    setActiveView("dashboard");
    setShowEventForm(false);
    setEventForm(EMPTY_EVENT_FORM);
    setVolunteerOnlyFilter(false);
    await refreshData(authenticatedUser);
  }

  async function handleLogout() {
    try {
      await api.logout();
      setUser(null);
      setEvents([]);
      setTickets([]);
      setUpdates([]);
      setReports([]);
      setVolunteers([]);
      setActiveView("dashboard");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Sign out failed.", true);
    }
  }

  // Derived data
  const categories = useMemo(() => {
    const unique = Array.from(new Set(events.map((e) => e.category.trim()).filter(Boolean)));
    return ["All", ...unique];
  }, [events]);

  const sortedEvents = useMemo(
    () =>
      [...events].sort((a, b) =>
        `${a.date}${a.start_time}`.localeCompare(`${b.date}${b.start_time}`)
      ),
    [events]
  );

  const categoryFilteredEvents = useMemo(() => {
    return events.filter((event) => {
      const matchesCat =
        selectedCategory === "All" ||
        event.category.toLowerCase() === selectedCategory.toLowerCase();
      const matchesVolunteer = !volunteerOnlyFilter || event.volunteer_assigned;
      return matchesCat && matchesVolunteer;
    });
  }, [events, selectedCategory, volunteerOnlyFilter]);

  const eventFuse = useMemo(
    () =>
      new Fuse(categoryFilteredEvents, {
        keys: [
          { name: "name", weight: 0.5 },
          { name: "venue", weight: 0.3 },
          { name: "description", weight: 0.2 },
        ],
        threshold: 0.4,
        ignoreLocation: true,
        minMatchCharLength: 1,
      }),
    [categoryFilteredEvents]
  );

  const filteredEvents = useMemo(() => {
    const query = eventSearch.trim();
    if (!query) return categoryFilteredEvents;
    return eventFuse.search(query).map((result) => result.item);
  }, [categoryFilteredEvents, eventFuse, eventSearch]);

  const filteredUpdates = useMemo(() => {
    if (updateFilter === "all") return updates;
    return updates.filter((u) => u.kind === updateFilter);
  }, [updates, updateFilter]);

  const volunteerModalEvent = useMemo(
    () => events.find((e) => e.id === volunteerModalEventId) || null,
    [events, volunteerModalEventId]
  );

  // Handlers
  async function handleRegister(event: FestEvent) {
    if (!user) return;
    setBusyEventId(event.id);
    try {
      const { ticket } = await api.registerForEvent(event.id);
      showToast(`Registered for ${event.name}. Pass ${ticket.ticketCode} issued.`);
      await refreshData(user);
      setActiveTicketModal(ticket);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not register.", true);
    } finally {
      setBusyEventId(null);
    }
  }

  async function handleUnregister(event: FestEvent) {
    if (!user) return;
    setBusyEventId(event.id);
    try {
      await api.cancelRegistration(event.id);
      showToast("Registration and ticket cancelled.");
      await refreshData(user);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not cancel registration.", true);
    } finally {
      setBusyEventId(null);
    }
  }

  async function handleCancelTicket(ticket: TicketRecord) {
    if (!user) return;
    setBusyEventId(ticket.eventId);
    try {
      await api.cancelRegistration(ticket.eventId);
      showToast(`Pass ${ticket.ticketCode} cancelled.`);
      await refreshData(user);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not cancel pass.", true);
    } finally {
      setBusyEventId(null);
    }
  }

  async function handleDirectCheckIn(ticket: TicketRecord) {
    if (!user) return;
    setCheckingInTicketCode(ticket.ticketCode);
    try {
      const res = await api.validateTicket(ticket.ticketCode, "check_in");
      showToast(res.message);
      await refreshData(user);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not check in ticket.", true);
    } finally {
      setCheckingInTicketCode(null);
    }
  }

  function handleStartCreateEvent() {
    setEventForm(EMPTY_EVENT_FORM);
    setEventFormError("");
    setShowEventForm(true);
    setActiveView("events");
    window.setTimeout(() => {
      eventFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  }

  function handleStartEditEvent(event: FestEvent) {
    setEventForm({
      id: event.id,
      name: event.name,
      category: event.category,
      date: event.date,
      venue: event.venue,
      start_time: event.start_time,
      end_time: event.end_time,
      capacity: String(event.capacity),
      format: event.format || "Open Entry",
      prize: event.prize || "Certificate",
      description: event.description,
    });
    setEventFormError("");
    setShowEventForm(true);
    setActiveView("events");
    window.setTimeout(() => {
      eventFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  }

  async function handleEventSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;
    setEventFormError("");
    setSavingEvent(true);

    const payload = {
      name: eventForm.name.trim(),
      category: eventForm.category.trim(),
      date: eventForm.date,
      venue: eventForm.venue.trim(),
      start_time: eventForm.start_time,
      end_time: eventForm.end_time,
      capacity: Number(eventForm.capacity),
      format: eventForm.format.trim() || "Open Entry",
      prize: eventForm.prize.trim() || "Certificate",
      description: eventForm.description.trim(),
    };

    try {
      if (eventForm.id !== null) {
        await api.updateEvent(eventForm.id, payload);
        showToast("Event updated.");
      } else {
        await api.createEvent(payload);
        showToast("Event created.");
      }
      setEventForm(EMPTY_EVENT_FORM);
      setShowEventForm(false);
      await refreshData(user);
    } catch (err) {
      setEventFormError(err instanceof Error ? err.message : "Could not save event.");
    } finally {
      setSavingEvent(false);
    }
  }

  async function handleConfirmDelete() {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === "event") {
        await api.deleteEvent(deleteTarget.event.id);
        showToast("Event deleted.");
      } else {
        await api.deleteUpdate(deleteTarget.update.id);
        showToast("Update removed.");
      }
      setDeleteTarget(null);
      await refreshData(user);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed.", true);
    } finally {
      setDeleting(false);
    }
  }

  async function handleAssignVolunteer(username: string) {
    if (!user || !volunteerModalEvent) return;
    setVolunteerBusy(true);
    try {
      await api.assignVolunteer(volunteerModalEvent.id, username);
      showToast("Volunteer assigned.");
      await refreshData(user);
    } finally {
      setVolunteerBusy(false);
    }
  }

  async function handleRemoveVolunteer(volunteerId: number) {
    if (!user || !volunteerModalEvent) return;
    setVolunteerBusy(true);
    try {
      await api.removeVolunteer(volunteerModalEvent.id, volunteerId);
      showToast("Volunteer removed from event.");
      await refreshData(user);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not remove volunteer.", true);
    } finally {
      setVolunteerBusy(false);
    }
  }

  async function handleUpdateSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;
    setUpdateFormError("");
    setSavingUpdate(true);
    try {
      await api.createUpdate({
        kind: updateKind,
        event_id: updateEventId ? Number(updateEventId) : null,
        title: updateTitle.trim(),
        body: updateBody.trim(),
      });
      setUpdateTitle("");
      setUpdateBody("");
      setUpdateEventId("");
      setUpdateKind("announcement");
      showToast("Update published.");
      await refreshData(user);
    } catch (err) {
      setUpdateFormError(err instanceof Error ? err.message : "Could not publish update.");
    } finally {
      setSavingUpdate(false);
    }
  }

  function handleExportCsv() {
    const header = [
      "Event",
      "Category",
      "Date",
      "Venue",
      "Registrations",
      "Capacity",
      "Fill Rate",
      "Volunteers Assigned",
    ];
    const rows = reports.map((r) => {
      const rate = r.capacity ? Math.round((r.registration_count / r.capacity) * 100) : 0;
      return [
        `"${r.name.replace(/"/g, '""')}"`,
        `"${r.category.replace(/"/g, '""')}"`,
        r.date,
        `"${r.venue.replace(/"/g, '""')}"`,
        String(r.registration_count),
        String(r.capacity),
        `${rate}%`,
        String(r.volunteer_count),
      ].join(",");
    });
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cultural-fest-26-reports.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Registration report exported.");
  }

  if (initializing) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#080A0F] font-mono text-xs tracking-wider text-[#94A3B8] uppercase">
        Loading Cultural Fest 26...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const totalRegistrations = events.reduce((sum, ev) => sum + ev.registration_count, 0);
  const myRegistrations = events.reduce(
    (sum, ev) => sum + (ev.my_status === "registered" ? 1 : 0),
    0
  );
  const myVolunteerAssignments = events.reduce(
    (sum, ev) => sum + (ev.volunteer_assigned ? 1 : 0),
    0
  );
  const uniqueVenueCount = new Set(events.map((e) => e.venue.trim()).filter(Boolean)).size;

  const dashboardStats: Array<{ label: string; count: number; caption: string }> =
    user.role === "participant"
      ? [
          {
            label: "Festival Events",
            count: events.length,
            caption: `Across ${uniqueVenueCount || 1} campus arenas`,
          },
          {
            label: "Your Ticket Passes",
            count: myRegistrations,
            caption: "Confirmed QR entry passes",
          },
          {
            label: "Fest Updates",
            count: updates.length,
            caption: "Announcements & results",
          },
        ]
      : user.role === "volunteer"
        ? [
            {
              label: "Festival Events",
              count: events.length,
              caption: `Across ${uniqueVenueCount || 1} campus arenas`,
            },
            {
              label: "Assigned Duties",
              count: myVolunteerAssignments,
              caption: "Active stage assignments",
            },
            {
              label: "Fest Updates",
              count: updates.length,
              caption: "Briefings & results",
            },
          ]
        : [
            {
              label: "Festival Events",
              count: events.length,
              caption: `Across ${uniqueVenueCount || 1} campus arenas`,
            },
            {
              label: "Total Registrations",
              count: totalRegistrations,
              caption: `${tickets.length} live ticket passes issued`,
            },
            {
              label: "Fest Updates",
              count: updates.length,
              caption: "Published dispatches",
            },
          ];

  const reportTotalRegistrations = reports.reduce((sum, r) => sum + r.registration_count, 0);
  const reportTotalCapacity = reports.reduce((sum, r) => sum + r.capacity, 0);
  const overallFillRate = reportTotalCapacity
    ? Math.round((reportTotalRegistrations / reportTotalCapacity) * 100)
    : 0;

  const checkedInTicketCount = tickets.reduce(
    (sum, t) => sum + (t.status === "checked_in" ? 1 : 0),
    0
  );

  const navItems: Array<{
    id: ViewName;
    code: string;
    label: string;
    managerOnly?: boolean;
  }> = [
    { id: "dashboard", code: "01", label: "Overview" },
    { id: "events", code: "02", label: "Events" },
    {
      id: "tickets",
      code: "03",
      label: isManager
        ? "Issued Passes"
        : user.role === "volunteer"
          ? "Gate Check-In"
          : "My Tickets",
    },
    { id: "schedule", code: "04", label: "Schedule" },
    { id: "announcements", code: "05", label: "Updates & results" },
    { id: "reports", code: "06", label: "Reports", managerOnly: true },
  ];

  const firstName = user.name.trim().split(/\s+/)[0] || user.name;
  const avatarInitial = user.name.trim().charAt(0).toUpperCase() || "U";

  return (
    <div className="orbital-grid-bg min-h-screen bg-[#080A0F] text-[#F1F5F9]">
      {/* Titanium Obsidian Sidebar */}
      <aside className="z-20 flex flex-col border-b border-[#232A3B] bg-[#0D1018] px-4 pt-3.5 pb-0 md:fixed md:top-0 md:bottom-0 md:left-0 md:w-[258px] md:border-r md:border-b-0 md:px-5 md:pt-7 md:pb-6">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            setActiveView("dashboard");
          }}
          className="inline-flex items-center gap-3 px-2 pb-3 text-white md:pb-0 whitespace-nowrap shrink-0"
        >
          <span
            className="grid h-9 w-9 place-items-center rounded-lg border border-[#F59E0B]/40 bg-[#171C28] font-display text-xs font-extrabold tracking-tight text-[#F59E0B]"
            aria-hidden="true"
          >
            CF
          </span>
          <span className="font-display text-base font-bold tracking-tight">Cultural Fest 26</span>
        </a>

        <div className="my-8 hidden flex-col gap-1 rounded-xl border border-[#232A3B] bg-[#131824] px-4 py-4 md:flex">
          <span className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
            Culture &amp; Tech Fest
          </span>
          <strong className="font-display text-base font-bold text-white">Cultural Fest 26</strong>
          <span className="font-mono text-[11px] text-[#94A3B8]">Dec 04–06 · 12 Events</span>
        </div>

        <nav className="flex gap-1 overflow-x-auto md:grid md:gap-1" aria-label="Main navigation">
          {navItems
            .filter((item) => !item.managerOnly || isManager)
            .map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`flex min-h-[43px] items-center gap-3 rounded-lg px-3 text-left text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-[#192030] text-white"
                      : "text-[#94A3B8] hover:bg-[#131824] hover:text-white"
                  }`}
                >
                  <span
                    className={`hidden font-mono text-[10px] font-bold tabular-nums md:inline ${
                      active ? "text-[#F59E0B]" : "text-[#475569]"
                    }`}
                    aria-hidden="true"
                  >
                    {item.code}
                  </span>
                  <span>{item.label}</span>
                  {item.id === "tickets" && tickets.length > 0 && (
                    <span className="ml-auto font-mono text-[10px] tabular-nums text-[#F59E0B]">
                      {tickets.length}
                    </span>
                  )}
                </button>
              );
            })}
        </nav>

        <div className="mt-auto hidden border-t border-[#1E2433] pt-5 md:block">
          <p className="mb-3.5 text-[11px] leading-relaxed text-[#64748B]">
            12 events, live schedules, and instant passes.
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[40px] w-full items-center justify-center rounded-lg border border-[#263044] bg-[#131824] px-4 py-2 text-xs font-semibold text-[#CBD5E1] transition hover:border-[#F59E0B]/60 hover:text-white"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-h-screen flex-col md:ml-[258px]">
        <header className="sticky top-0 z-10 flex min-h-[76px] items-center justify-between gap-6 border-b border-[#232A3B] bg-[#080A0F]/90 px-5 py-3 backdrop-blur-md md:min-h-[84px] md:px-[clamp(24px,5vw,64px)]">
          <div className="min-w-0">
            <p className="mb-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase whitespace-nowrap">
              Cultural Fest 26
            </p>
            <h1 className="m-0 truncate font-display text-xl font-bold tracking-[-0.02em] text-white md:text-2xl">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="flex items-center gap-3">
              <span
                className="grid h-9 w-9 place-items-center rounded-full border border-[#F59E0B]/35 bg-[#171C28] font-display text-xs font-bold text-[#F59E0B]"
                aria-hidden="true"
              >
                {avatarInitial}
              </span>
              <div className="hidden flex-col gap-0.5 sm:flex">
                <strong className="text-xs font-semibold text-white whitespace-nowrap">
                  {user.name}
                </strong>
                <span className="text-[11px] text-[#94A3B8] whitespace-nowrap">
                  {ROLE_NAMES[user.role]}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-[#263044] bg-[#10141D] px-3 py-1.5 text-[11px] font-semibold text-[#CBD5E1] transition hover:border-[#F59E0B] hover:text-white md:hidden whitespace-nowrap shrink-0"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-6 md:px-[clamp(24px,5vw,64px)] md:pt-8 md:pb-8">
          <motion.div
            key={activeView}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* OVERVIEW */}
            {activeView === "dashboard" && (
              <section>
                <div className="relative overflow-hidden rounded-2xl border border-[#232A3B] bg-[#10141D]">
                  <img
                    src="/src/assets/images/hero_titanium_stage_1795930715539.jpg"
                    alt="Cultural Fest 26 illuminated main arena"
                    referrerPolicy="no-referrer"
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-45"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080A0F]/95 via-[#080A0F]/80 to-[#080A0F]/45" />

                  <div className="relative z-10 flex flex-col justify-between gap-6 px-6 py-7 lg:flex-row lg:items-center lg:px-10 lg:py-9">
                    <div>
                      <p className="mb-2 font-mono text-[10px] font-bold tracking-[0.18em] text-[#F59E0B] uppercase">
                        Dec 04–06, 2026 · Campus Arena
                      </p>
                      <h2 className="m-0 mb-2 font-display text-[26px] font-extrabold tracking-tight text-white md:text-[32px]">
                        Welcome, {firstName}
                      </h2>
                      <p className="m-0 max-w-[490px] text-xs leading-[1.7] text-[#CBD5E1]">
                        {user.role === "participant"
                          ? "Explore 12 challenges and cultural showcases, register in one click, and download your QR entry tickets."
                          : user.role === "volunteer"
                            ? "Review your assigned arena shifts, event timelines, and volunteer briefings."
                            : "Manage all 12 festival events, issue attendee passes, publish dispatches, and assign campus volunteers."}
                      </p>

                      <div className="mt-5 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setActiveView("events")}
                          className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#F59E0B] px-5 py-2 text-xs font-bold text-[#080A0F] transition hover:bg-[#D97706] whitespace-nowrap"
                        >
                          Explore events
                        </button>
                        {canScanTickets && (
                          <button
                            type="button"
                            onClick={() => setShowScannerModal(true)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#F59E0B]/50 bg-[#171C28]/90 px-4 py-2 text-xs font-semibold text-[#F59E0B] transition hover:border-[#F59E0B] hover:bg-[#F59E0B]/15 whitespace-nowrap"
                          >
                            <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                            Scan ticket QR
                          </button>
                        )}
                        {user.role === "participant" ? (
                          <button
                            type="button"
                            onClick={() => setActiveView("tickets")}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#334155] bg-[#10141D]/80 px-4 py-2 text-xs font-semibold text-white transition hover:border-[#F59E0B] whitespace-nowrap"
                          >
                            <Ticket className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                            My Tickets ({myRegistrations})
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveView("schedule")}
                            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[#334155] bg-[#10141D]/80 px-4 py-2 text-xs font-semibold text-white transition hover:border-[#F59E0B] whitespace-nowrap"
                          >
                            View schedule
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Live Festival Launch Countdown */}
                    <div className="rounded-xl border border-[#263044] bg-[#080A0F]/85 px-5 py-4 backdrop-blur-sm shrink-0">
                      <span className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-[#94A3B8] uppercase">
                        Countdown to Launch
                      </span>
                      <div className="mt-2 flex items-center gap-3 font-mono text-2xl font-bold tabular-nums text-white">
                        <div className="text-center">
                          <span className="block">{countdown.days}</span>
                          <span className="block text-[9px] font-medium text-[#94A3B8] uppercase">
                            Days
                          </span>
                        </div>
                        <span className="text-[#475569]">:</span>
                        <div className="text-center">
                          <span className="block">{countdown.hours}</span>
                          <span className="block text-[9px] font-medium text-[#94A3B8] uppercase">
                            Hrs
                          </span>
                        </div>
                        <span className="text-[#475569]">:</span>
                        <div className="text-center">
                          <span className="block">{countdown.mins}</span>
                          <span className="block text-[9px] font-medium text-[#94A3B8] uppercase">
                            Mins
                          </span>
                        </div>
                        <span className="text-[#475569]">:</span>
                        <div className="text-center text-[#F59E0B]">
                          <span className="block">{countdown.secs}</span>
                          <span className="block text-[9px] font-medium text-[#94A3B8] uppercase">
                            Secs
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-6 mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
                  {dashboardStats.map((stat) => (
                    <article
                      key={stat.label}
                      className="rounded-xl border border-[#232A3B] bg-[#10141D] px-5 py-5"
                    >
                      <span className="block text-[11px] font-semibold tracking-[0.08em] text-[#94A3B8] uppercase">
                        {stat.label}
                      </span>
                      <strong className="mt-2 block font-display text-3xl font-extrabold tabular-nums text-white">
                        {stat.count}
                      </strong>
                      <span className="mt-1 block text-[11px] text-[#64748B]">{stat.caption}</span>
                    </article>
                  ))}
                </div>

                {canScanTickets && (
                  <div className="mb-9 flex flex-col justify-between gap-4 rounded-xl border border-[#263044] bg-[#10141D] px-5 py-4 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-lg border border-[#F59E0B]/30 bg-[#171C28] text-[#F59E0B] shrink-0">
                        <ScanLine className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="m-0 font-display text-sm font-bold text-white">
                          Gate QR Pass Verification
                        </p>
                        <p className="mt-0.5 mb-0 text-xs text-[#94A3B8] tabular-nums">
                          {checkedInTicketCount} of {tickets.length} visible passes checked in · Scan
                          participant QR passes with your camera or enter a code manually.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowScannerModal(true)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#080A0F] transition hover:bg-[#D97706] whitespace-nowrap"
                      >
                        <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                        Open QR scanner
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveView("tickets")}
                        className="inline-flex min-h-[38px] items-center rounded-lg border border-[#263044] bg-[#171C28] px-3.5 py-2 text-xs font-semibold text-[#E2E8F0] transition hover:border-[#F59E0B] hover:text-white whitespace-nowrap"
                      >
                        View passes
                      </button>
                    </div>
                  </div>
                )}

                <div className="mb-4 flex items-end justify-between gap-4 border-b border-[#1E2433] pb-3">
                  <div>
                    <p className="mb-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
                      Featured Lineup
                    </p>
                    <h2 className="m-0 font-display text-xl font-bold tracking-tight text-white">
                      Upcoming events
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView("events")}
                    className="text-xs font-semibold text-[#F59E0B] hover:underline whitespace-nowrap shrink-0"
                  >
                    View all {events.length} events
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {dataLoading && events.length === 0 ? (
                    <div className="col-span-full rounded-xl border border-dashed border-[#2A3347] bg-[#10141D] px-5 py-9 text-center text-xs text-[#94A3B8]">
                      Loading upcoming events...
                    </div>
                  ) : sortedEvents.length > 0 ? (
                    sortedEvents
                      .slice(0, 6)
                      .map((event) => (
                        <EventCard
                          key={event.id}
                          event={event}
                          user={user}
                          busyEventId={busyEventId}
                          onRegister={handleRegister}
                          onUnregister={handleUnregister}
                          onViewTicket={(ticket) => setActiveTicketModal(ticket)}
                          onEdit={handleStartEditEvent}
                          onDelete={(ev) => setDeleteTarget({ type: "event", event: ev })}
                          onAssignVolunteer={(ev) => setVolunteerModalEventId(ev.id)}
                        />
                      ))
                  ) : (
                    <div className="col-span-full rounded-xl border border-dashed border-[#2A3347] bg-[#10141D] px-5 py-9 text-center text-xs text-[#94A3B8]">
                      No events have been added yet.
                    </div>
                  )}
                </div>

                <div className="mt-10 mb-4 flex items-end justify-between gap-4 border-b border-[#1E2433] pb-3">
                  <div>
                    <p className="mb-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
                      From the Organizers
                    </p>
                    <h2 className="m-0 font-display text-xl font-bold tracking-tight text-white">
                      Latest updates
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView("announcements")}
                    className="text-xs font-semibold text-[#F59E0B] hover:underline whitespace-nowrap shrink-0"
                  >
                    All updates
                  </button>
                </div>

                <div className="grid gap-3">
                  {updates.length > 0 ? (
                    updates
                      .slice(0, 3)
                      .map((update) => (
                        <UpdateCard
                          key={update.id}
                          update={update}
                          canManage={isManager}
                          onDelete={(u) => setDeleteTarget({ type: "update", update: u })}
                        />
                      ))
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#2A3347] bg-[#10141D] px-5 py-9 text-center text-xs text-[#94A3B8]">
                      There are no updates yet.
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* EVENTS */}
            {activeView === "events" && (
              <section>
                <div className="mt-1 mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2433] pb-4">
                  <div>
                    <p className="mb-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
                      Discover and Participate
                    </p>
                    <h2 className="m-0 font-display text-xl font-bold tracking-tight text-white">
                      All festival events ({events.length})
                    </h2>
                    <p className="mt-1 mb-0 text-xs text-[#94A3B8]">
                      Browse challenges, workshops, and showcases, or register to generate an instant
                      QR ticket.
                    </p>
                  </div>
                  {isManager && (
                    <button
                      type="button"
                      onClick={handleStartCreateEvent}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#F59E0B] px-5 py-2.5 text-xs font-bold text-[#080A0F] transition hover:bg-[#D97706] whitespace-nowrap shrink-0"
                    >
                      Create event
                    </button>
                  )}
                </div>

                {showEventForm && isManager && (
                  <form
                    ref={eventFormRef}
                    onSubmit={handleEventSubmit}
                    className="mb-6 rounded-xl border border-[#232A3B] bg-[#10141D] p-6"
                  >
                    <div className="mb-3 flex items-start justify-between gap-4 border-b border-[#1E2636] pb-3">
                      <div>
                        <p className="mb-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
                          Event Details
                        </p>
                        <h3 className="m-0 font-display text-lg font-bold text-white">
                          {eventForm.id !== null ? "Edit event" : "Create an event"}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowEventForm(false);
                          setEventForm(EMPTY_EVENT_FORM);
                          setEventFormError("");
                        }}
                        className="text-xs font-semibold text-[#F59E0B] hover:underline"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="event-name"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Event name
                        </label>
                        <input
                          id="event-name"
                          required
                          maxLength={100}
                          value={eventForm.name}
                          onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })}
                          className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="event-category"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Category
                        </label>
                        <input
                          id="event-category"
                          required
                          maxLength={50}
                          placeholder="Robotics, Music, Coding, Workshop..."
                          value={eventForm.category}
                          onChange={(e) =>
                            setEventForm({ ...eventForm, category: e.target.value })
                          }
                          className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="event-date"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Date
                        </label>
                        <input
                          id="event-date"
                          type="date"
                          required
                          value={eventForm.date}
                          onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })}
                          className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="event-venue"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Venue / Arena
                        </label>
                        <input
                          id="event-venue"
                          required
                          maxLength={100}
                          value={eventForm.venue}
                          onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })}
                          className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="event-start"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Start time
                        </label>
                        <input
                          id="event-start"
                          type="time"
                          required
                          value={eventForm.start_time}
                          onChange={(e) =>
                            setEventForm({ ...eventForm, start_time: e.target.value })
                          }
                          className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="event-end"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          End time
                        </label>
                        <input
                          id="event-end"
                          type="time"
                          required
                          value={eventForm.end_time}
                          onChange={(e) =>
                            setEventForm({ ...eventForm, end_time: e.target.value })
                          }
                          className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="event-format"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Format
                        </label>
                        <input
                          id="event-format"
                          maxLength={40}
                          placeholder="Team (2–4), Individual..."
                          value={eventForm.format}
                          onChange={(e) => setEventForm({ ...eventForm, format: e.target.value })}
                          className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="event-prize"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Prize pool / Recognition
                        </label>
                        <input
                          id="event-prize"
                          maxLength={40}
                          placeholder="₹25,000, Certificate..."
                          value={eventForm.prize}
                          onChange={(e) => setEventForm({ ...eventForm, prize: e.target.value })}
                          className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="event-capacity"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Registration limit
                        </label>
                        <input
                          id="event-capacity"
                          type="number"
                          min={1}
                          max={10000}
                          required
                          value={eventForm.capacity}
                          onChange={(e) =>
                            setEventForm({ ...eventForm, capacity: e.target.value })
                          }
                          className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="event-description"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Description
                        </label>
                        <textarea
                          id="event-description"
                          rows={3}
                          maxLength={1000}
                          required
                          value={eventForm.description}
                          onChange={(e) =>
                            setEventForm({ ...eventForm, description: e.target.value })
                          }
                          className="min-h-[75px] w-full resize-y rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2.5 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        />
                      </div>
                    </div>

                    {eventFormError && (
                      <p className="mt-2.5 text-xs font-medium text-[#F87171]" role="status">
                        {eventFormError}
                      </p>
                    )}

                    <div className="mt-4 flex justify-end">
                      <button
                        type="submit"
                        disabled={savingEvent}
                        className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#F59E0B] px-5 py-2.5 text-xs font-bold text-[#080A0F] transition hover:bg-[#D97706] disabled:opacity-60"
                      >
                        {savingEvent ? "Saving..." : "Save event"}
                      </button>
                    </div>
                  </form>
                )}

                {/* Search & Category Filter */}
                <div
                  className={`flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between ${
                    eventSearch.trim() !== "" || selectedCategory !== "All" || volunteerOnlyFilter
                      ? "mb-3"
                      : "mb-5"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#232A3B] bg-[#10141D] p-1">
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                            selectedCategory === cat
                              ? "bg-[#F59E0B] text-[#080A0F]"
                              : "text-[#94A3B8] hover:text-white"
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>

                    {user.role === "volunteer" && (
                      <button
                        type="button"
                        onClick={() => setVolunteerOnlyFilter((prev) => !prev)}
                        className={`min-h-[38px] rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                          volunteerOnlyFilter
                            ? "border-[#10B981] bg-[#10B981]/15 text-[#10B981]"
                            : "border-[#232A3B] bg-[#10141D] text-[#94A3B8] hover:text-white"
                        }`}
                      >
                        Assigned to me ({myVolunteerAssignments})
                      </button>
                    )}
                  </div>

                  <div className="relative w-full lg:w-80">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={eventSearch}
                      onChange={(e) => setEventSearch(e.target.value)}
                      placeholder="Search by name, venue, or description..."
                      aria-label="Search events by name, venue, or description"
                      className="min-h-[40px] w-full rounded-lg border border-[#232A3B] bg-[#10141D] pr-8 pl-8 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                    />
                    {eventSearch && (
                      <button
                        type="button"
                        onClick={() => setEventSearch("")}
                        aria-label="Clear search"
                        className="absolute top-1/2 right-2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded text-[#94A3B8] transition hover:bg-[#171C28] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {(eventSearch.trim() !== "" ||
                  selectedCategory !== "All" ||
                  volunteerOnlyFilter) && (
                  <p className="mt-0 mb-4 text-[11px] tabular-nums text-[#94A3B8]">
                    Showing {filteredEvents.length} of {events.length}{" "}
                    {events.length === 1 ? "event" : "events"}
                    {eventSearch.trim() ? ` matching “${eventSearch.trim()}”` : ""}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {filteredEvents.length > 0 ? (
                    filteredEvents.map((event) => (
                      <EventCard
                        key={event.id}
                        event={event}
                        user={user}
                        busyEventId={busyEventId}
                        onRegister={handleRegister}
                        onUnregister={handleUnregister}
                        onViewTicket={(ticket) => setActiveTicketModal(ticket)}
                        onEdit={handleStartEditEvent}
                        onDelete={(ev) => setDeleteTarget({ type: "event", event: ev })}
                        onAssignVolunteer={(ev) => setVolunteerModalEventId(ev.id)}
                      />
                    ))
                  ) : (
                    <div className="col-span-full rounded-xl border border-dashed border-[#2A3347] bg-[#10141D] px-5 py-10 text-center text-xs text-[#94A3B8]">
                      {events.length === 0 ? (
                        "No events are available yet."
                      ) : (
                        <div className="flex flex-col items-center gap-3">
                          <span>No events match your current search or filters.</span>
                          <button
                            type="button"
                            onClick={() => {
                              setEventSearch("");
                              setSelectedCategory("All");
                              setVolunteerOnlyFilter(false);
                            }}
                            className="rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-1.5 text-xs font-semibold text-[#F59E0B] transition hover:bg-[#F59E0B]/20"
                          >
                            Reset filters
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* TICKET PASSES */}
            {activeView === "tickets" && (
              <section>
                <div className="mt-1 mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2433] pb-4">
                  <div>
                    <p className="mb-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
                      {isManager
                        ? "Pass Registry"
                        : user.role === "volunteer"
                          ? "Arena Gate Check-In"
                          : "Digital Entry Passes"}
                    </p>
                    <h2 className="m-0 font-display text-xl font-bold tracking-tight text-white">
                      {isManager
                        ? `Issued event tickets (${tickets.length})`
                        : user.role === "volunteer"
                          ? `Assigned arena passes (${tickets.length})`
                          : `Your event tickets (${tickets.length})`}
                    </h2>
                    <p className="mt-1 mb-0 text-xs text-[#94A3B8]">
                      {isManager
                        ? "Validate participant passes with the camera scanner or inspect live check-in status."
                        : user.role === "volunteer"
                          ? "Scan participant QR passes at your assigned arena gates to verify and confirm entry."
                          : "Present your QR ticket pass at each arena gate or download a copy."}
                    </p>
                  </div>

                  {canScanTickets ? (
                    <button
                      type="button"
                      onClick={() => setShowScannerModal(true)}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#080A0F] transition hover:bg-[#D97706] whitespace-nowrap shrink-0"
                    >
                      <ScanLine className="h-4 w-4" aria-hidden="true" />
                      Scan Ticket QR
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveView("events")}
                      className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#080A0F] transition hover:bg-[#D97706] whitespace-nowrap shrink-0"
                    >
                      Register for more events
                    </button>
                  )}
                </div>

                {tickets.length > 0 ? (
                  <div className="grid gap-4">
                    {tickets.map((ticket) => (
                      <TicketPassCard
                        key={ticket.ticketCode}
                        ticket={ticket}
                        cancelling={busyEventId === ticket.eventId}
                        checkingIn={checkingInTicketCode === ticket.ticketCode}
                        onCheckIn={
                          canScanTickets ? () => void handleDirectCheckIn(ticket) : undefined
                        }
                        onCancelRegistration={
                          user.role === "participant"
                            ? () => handleCancelTicket(ticket)
                            : undefined
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#2A3347] bg-[#10141D] px-6 py-12 text-center">
                    <p className="m-0 text-xs text-[#94A3B8]">
                      {isManager
                        ? "No participant passes have been generated yet."
                        : user.role === "volunteer"
                          ? "No participant passes are listed for your currently assigned arenas yet. You can still scan any festival QR pass using the scanner."
                          : "You have not registered for any events yet. Register on the Events tab to generate your QR ticket pass."}
                    </p>
                    {canScanTickets ? (
                      <button
                        type="button"
                        onClick={() => setShowScannerModal(true)}
                        className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#080A0F] transition hover:bg-[#D97706]"
                      >
                        <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                        Open QR scanner
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveView("events")}
                        className="mt-4 inline-flex min-h-[38px] items-center justify-center rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#080A0F] transition hover:bg-[#D97706]"
                      >
                        Browse events
                      </button>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* SCHEDULE */}
            {activeView === "schedule" && (
              <section>
                <div className="mt-1 mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2433] pb-4">
                  <div>
                    <p className="mb-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
                      Plan Your Fest
                    </p>
                    <h2 className="m-0 font-display text-xl font-bold tracking-tight text-white">
                      Event schedule
                    </h2>
                    <p className="mt-1 mb-0 text-xs text-[#94A3B8]">
                      Dates, arenas, and time slots across all 12 events.
                    </p>
                  </div>

                  <div className="flex items-center gap-1 rounded-lg border border-[#232A3B] bg-[#10141D] p-1">
                    <button
                      type="button"
                      onClick={() => setScheduleMode("calendar")}
                      className={`min-h-[32px] rounded-md px-3.5 py-1 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                        scheduleMode === "calendar"
                          ? "bg-[#F59E0B] text-[#080A0F]"
                          : "text-[#94A3B8] hover:text-white"
                      }`}
                    >
                      Calendar
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleMode("table")}
                      className={`min-h-[32px] rounded-md px-3.5 py-1 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                        scheduleMode === "table"
                          ? "bg-[#F59E0B] text-[#080A0F]"
                          : "text-[#94A3B8] hover:text-white"
                      }`}
                    >
                      Table
                    </button>
                  </div>
                </div>

                {scheduleMode === "calendar" ? (
                  <ScheduleCalendar
                    events={sortedEvents}
                    onSelectEvent={(ev) => setSelectedCalendarEventId(ev.id)}
                  />
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[#232A3B] bg-[#10141D]">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-[#232A3B] bg-[#171C28]">
                          <th className="px-4 py-3.5 text-[10px] font-bold tracking-[0.1em] text-[#94A3B8] uppercase whitespace-nowrap">
                            Event
                          </th>
                          <th className="px-4 py-3.5 text-[10px] font-bold tracking-[0.1em] text-[#94A3B8] uppercase whitespace-nowrap">
                            Date
                          </th>
                          <th className="px-4 py-3.5 text-[10px] font-bold tracking-[0.1em] text-[#94A3B8] uppercase whitespace-nowrap">
                            Time
                          </th>
                          <th className="px-4 py-3.5 text-[10px] font-bold tracking-[0.1em] text-[#94A3B8] uppercase whitespace-nowrap">
                            Venue
                          </th>
                          <th className="px-4 py-3.5 text-[10px] font-bold tracking-[0.1em] text-[#94A3B8] uppercase whitespace-nowrap">
                            Category
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedEvents.length > 0 ? (
                          sortedEvents.map((event) => (
                            <tr
                              key={event.id}
                              onClick={() => setSelectedCalendarEventId(event.id)}
                              className="cursor-pointer border-b border-[#1E2433] transition-colors last:border-b-0 hover:bg-[#171C28]"
                            >
                              <td className="px-4 py-3.5 text-xs font-bold text-white whitespace-nowrap">
                                {event.name}
                              </td>
                              <td className="px-4 py-3.5 text-xs tabular-nums text-[#CBD5E1] whitespace-nowrap">
                                {formatDate(event.date)}
                              </td>
                              <td className="px-4 py-3.5 font-mono text-[11px] tabular-nums text-[#CBD5E1] whitespace-nowrap">
                                {event.start_time}–{event.end_time}
                              </td>
                              <td className="px-4 py-3.5 text-xs text-[#94A3B8] whitespace-nowrap">
                                {event.venue}
                              </td>
                              <td className="px-4 py-3.5 font-mono text-[11px] font-semibold text-[#F59E0B] whitespace-nowrap">
                                {event.category}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td
                              colSpan={5}
                              className="px-4 py-8 text-center text-xs text-[#94A3B8]"
                            >
                              No scheduled events.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* UPDATES & RESULTS */}
            {activeView === "announcements" && (
              <section>
                <div className="mt-1 mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2433] pb-4">
                  <div>
                    <p className="mb-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
                      Stay in the Loop
                    </p>
                    <h2 className="m-0 font-display text-xl font-bold tracking-tight text-white">
                      Updates &amp; results
                    </h2>
                    <p className="mt-1 mb-0 text-xs text-[#94A3B8]">
                      Announcements, competition results, and fest news.
                    </p>
                  </div>

                  <div className="flex items-center gap-1 rounded-lg border border-[#232A3B] bg-[#10141D] p-1">
                    {(
                      [
                        ["all", "All"],
                        ["announcement", "Announcements"],
                        ["result", "Results"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setUpdateFilter(key)}
                        className={`min-h-[32px] rounded-md px-3.5 py-1 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                          updateFilter === key
                            ? "bg-[#F59E0B] text-[#080A0F]"
                            : "text-[#94A3B8] hover:text-white"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {isManager && (
                  <form
                    onSubmit={handleUpdateSubmit}
                    className="mb-6 rounded-xl border border-[#232A3B] bg-[#10141D] p-6"
                  >
                    <div className="mb-3 border-b border-[#1E2636] pb-3">
                      <p className="mb-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
                        Share an Update
                      </p>
                      <h3 className="m-0 font-display text-lg font-bold text-white">
                        Post an announcement or result
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="update-kind"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Type
                        </label>
                        <select
                          id="update-kind"
                          value={updateKind}
                          onChange={(e) =>
                            setUpdateKind(e.target.value as "announcement" | "result")
                          }
                          className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        >
                          <option value="announcement">Announcement</option>
                          <option value="result">Competition result</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="update-event"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Related event (optional)
                        </label>
                        <select
                          id="update-event"
                          value={updateEventId}
                          onChange={(e) => setUpdateEventId(e.target.value)}
                          className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        >
                          <option value="">General update</option>
                          {events.map((ev) => (
                            <option key={ev.id} value={String(ev.id)}>
                              {ev.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="update-title"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Title
                        </label>
                        <input
                          id="update-title"
                          maxLength={120}
                          required
                          value={updateTitle}
                          onChange={(e) => setUpdateTitle(e.target.value)}
                          className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="update-body"
                          className="mt-3 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
                        >
                          Details
                        </label>
                        <textarea
                          id="update-body"
                          rows={3}
                          maxLength={2000}
                          required
                          value={updateBody}
                          onChange={(e) => setUpdateBody(e.target.value)}
                          className="min-h-[75px] w-full resize-y rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2.5 text-xs text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
                        />
                      </div>
                    </div>

                    {updateFormError && (
                      <p className="mt-2.5 text-xs font-medium text-[#F87171]" role="status">
                        {updateFormError}
                      </p>
                    )}

                    <div className="mt-4 flex justify-end">
                      <button
                        type="submit"
                        disabled={savingUpdate}
                        className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#F59E0B] px-5 py-2.5 text-xs font-bold text-[#080A0F] transition hover:bg-[#D97706] disabled:opacity-60"
                      >
                        {savingUpdate ? "Publishing..." : "Publish update"}
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid gap-3">
                  {filteredUpdates.length > 0 ? (
                    filteredUpdates.map((update) => (
                      <UpdateCard
                        key={update.id}
                        update={update}
                        canManage={isManager}
                        onDelete={(u) => setDeleteTarget({ type: "update", update: u })}
                      />
                    ))
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#2A3347] bg-[#10141D] px-5 py-10 text-center text-xs text-[#94A3B8]">
                      No announcements or results have been published.
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* REPORTS */}
            {activeView === "reports" && isManager && (
              <section>
                <div className="mt-1 mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2433] pb-4">
                  <div>
                    <p className="mb-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
                      Fest Snapshot
                    </p>
                    <h2 className="m-0 font-display text-xl font-bold tracking-tight text-white">
                      Registration &amp; volunteer reports
                    </h2>
                    <p className="mt-1 mb-0 text-xs text-[#94A3B8]">
                      Current registrations, capacity, and volunteer coverage across every event.
                    </p>
                  </div>

                  {reports.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#263044] bg-[#10141D] px-4 py-2 text-xs font-semibold text-[#E2E8F0] transition hover:border-[#F59E0B] hover:text-[#F59E0B] whitespace-nowrap shrink-0"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Export CSV
                    </button>
                  )}
                </div>

                <p className="mt-0 mb-4 font-mono text-xs tabular-nums text-[#94A3B8]">
                  {reports.length} events · {reportTotalRegistrations} active registrations ·{" "}
                  {overallFillRate}% overall fill rate
                </p>

                <div className="overflow-x-auto rounded-xl border border-[#232A3B] bg-[#10141D]">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#232A3B] bg-[#171C28]">
                        <th className="px-4 py-3.5 text-[10px] font-bold tracking-[0.1em] text-[#94A3B8] uppercase whitespace-nowrap">
                          Event
                        </th>
                        <th className="px-4 py-3.5 text-[10px] font-bold tracking-[0.1em] text-[#94A3B8] uppercase whitespace-nowrap">
                          Date
                        </th>
                        <th className="px-4 py-3.5 text-[10px] font-bold tracking-[0.1em] text-[#94A3B8] uppercase whitespace-nowrap">
                          Venue
                        </th>
                        <th className="px-4 py-3.5 text-right text-[10px] font-bold tracking-[0.1em] text-[#94A3B8] uppercase whitespace-nowrap">
                          Registrations
                        </th>
                        <th className="px-4 py-3.5 text-right text-[10px] font-bold tracking-[0.1em] text-[#94A3B8] uppercase whitespace-nowrap">
                          Capacity
                        </th>
                        <th className="px-4 py-3.5 text-right text-[10px] font-bold tracking-[0.1em] text-[#94A3B8] uppercase whitespace-nowrap">
                          Fill rate
                        </th>
                        <th className="px-4 py-3.5 text-right text-[10px] font-bold tracking-[0.1em] text-[#94A3B8] uppercase whitespace-nowrap">
                          Volunteers
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {reports.length > 0 ? (
                        reports.map((report) => {
                          const fillRate = report.capacity
                            ? Math.round((report.registration_count / report.capacity) * 100)
                            : 0;
                          return (
                            <tr
                              key={report.id}
                              className="border-b border-[#1E2433] transition-colors last:border-b-0 hover:bg-[#171C28]"
                            >
                              <td className="px-4 py-3.5 text-xs font-bold text-white whitespace-nowrap">
                                {report.name}
                              </td>
                              <td className="px-4 py-3.5 text-xs tabular-nums text-[#CBD5E1] whitespace-nowrap">
                                {formatDate(report.date)}
                              </td>
                              <td className="px-4 py-3.5 text-xs text-[#94A3B8] whitespace-nowrap">
                                {report.venue}
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-white whitespace-nowrap">
                                {report.registration_count}
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[#94A3B8] whitespace-nowrap">
                                {report.capacity}
                              </td>
                              <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2.5">
                                  <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-[#1E2636] sm:block">
                                    <div
                                      className="h-full rounded-full bg-[#F59E0B]"
                                      style={{ width: `${Math.min(100, fillRate)}%` }}
                                    />
                                  </div>
                                  <span className="font-mono text-xs font-semibold tabular-nums text-[#F59E0B]">
                                    {fillRate}%
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setVolunteerModalEventId(report.id)}
                                  className="font-mono text-xs font-semibold text-[#10B981] hover:underline"
                                >
                                  {report.volunteer_count} assigned
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-8 text-center text-xs text-[#94A3B8]"
                          >
                            No event registration data yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </motion.div>
        </main>

        <footer className="px-6 pt-4 pb-6 text-center text-[11px] text-[#64748B]">
          Cultural Fest 26 <span className="mx-1.5 text-[#F59E0B]">·</span> Campus Culture Edition
        </footer>
      </div>

      {/* Confirmation Modal */}
      {deleteTarget && (
        <ConfirmDeleteModal
          title={
            deleteTarget.type === "event"
              ? `Delete "${deleteTarget.event.name}"?`
              : `Remove "${deleteTarget.update.title}"?`
          }
          description={
            deleteTarget.type === "event"
              ? "This will permanently remove the event from the schedule and clear its registrations and tickets."
              : "This update will no longer appear in the announcements and results feed."
          }
          confirmLabel={deleteTarget.type === "event" ? "Delete event" : "Remove update"}
          busy={deleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => !deleting && setDeleteTarget(null)}
        />
      )}

      {/* Volunteer Assignment Modal */}
      {volunteerModalEvent && (
        <VolunteerModal
          event={volunteerModalEvent}
          volunteers={volunteers}
          busy={volunteerBusy}
          onAssign={handleAssignVolunteer}
          onRemove={handleRemoveVolunteer}
          onClose={() => !volunteerBusy && setVolunteerModalEventId(null)}
        />
      )}

      {/* Calendar Event Detail Modal */}
      {selectedCalendarEventId !== null &&
        (() => {
          const selectedEvent = events.find((e) => e.id === selectedCalendarEventId);
          if (!selectedEvent) return null;
          return (
            <EventDetailModal
              event={selectedEvent}
              user={user}
              busy={busyEventId === selectedEvent.id}
              onRegister={handleRegister}
              onUnregister={handleUnregister}
              onViewTicket={(ticket) => setActiveTicketModal(ticket)}
              onEdit={handleStartEditEvent}
              onDelete={(ev) => setDeleteTarget({ type: "event", event: ev })}
              onAssignVolunteer={(ev) => setVolunteerModalEventId(ev.id)}
              onClose={() => setSelectedCalendarEventId(null)}
            />
          );
        })()}

      {/* Ticket Pass Modal */}
      {activeTicketModal && (
        <TicketModal ticket={activeTicketModal} onClose={() => setActiveTicketModal(null)} />
      )}

      {/* QR Code Scanner Modal */}
      {showScannerModal && canScanTickets && (
        <QrScannerModal
          onClose={() => setShowScannerModal(false)}
          onTicketValidated={() => refreshData(user)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-6 bottom-6 z-50 max-w-[min(400px,calc(100vw-48px))] rounded-xl border px-4 py-3 text-xs font-medium text-white shadow-xl ${
            toast.isError
              ? "border-[#991B1B] bg-[#7F1D1D]"
              : "border-[#334155] bg-[#10141D]"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
