import { useMemo, useState } from "react";
import { Calendar, dateFnsLocalizer, type ToolbarProps, type View } from "react-big-calendar";
import { format, getDay, parse, startOfWeek } from "date-fns";
import { enUS } from "date-fns/locale/en-US";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "react-big-calendar/lib/css/react-big-calendar.css";
import type { FestEvent } from "../types";

const locales = { "en-US": enUS };

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: () => startOfWeek(new Date(), { weekStartsOn: 0 }),
  getDay,
  locales,
});

export interface CalendarEventItem {
  id: number;
  title: string;
  start: Date;
  end: Date;
  resource: FestEvent;
}

interface ScheduleCalendarProps {
  events: FestEvent[];
  onSelectEvent: (event: FestEvent) => void;
}

function parseEventDateTime(dateStr: string, timeStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  const [hour, minute] = timeStr.split(":").map(Number);
  return new Date(
    year || 2026,
    (month || 1) - 1,
    day || 1,
    Number.isFinite(hour) ? hour : 9,
    Number.isFinite(minute) ? minute : 0,
    0
  );
}

const CATEGORY_COLORS: Record<string, string> = {
  "ai & systems": "#D97706",
  robotics: "#0D9488",
  workshop: "#2563EB",
  music: "#B45309",
  "vr & simulation": "#4F46E5",
  dance: "#BE123C",
  quiz: "#0F766E",
  coding: "#1D4ED8",
  theatre: "#9333EA",
  showcase: "#EA580C",
};

function getCategoryColor(category: string): string {
  const key = category.trim().toLowerCase();
  if (CATEGORY_COLORS[key]) return CATEGORY_COLORS[key];
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) % 5;
  }
  return ["#D97706", "#0D9488", "#2563EB", "#B45309", "#BE123C"][hash] || "#D97706";
}

export function ScheduleCalendar({ events, onSelectEvent }: ScheduleCalendarProps) {
  const calendarEvents: CalendarEventItem[] = useMemo(() => {
    return events.map((ev) => {
      const start = parseEventDateTime(ev.date, ev.start_time);
      let end = parseEventDateTime(ev.date, ev.end_time);
      if (end <= start) {
        end = new Date(start.getTime() + 60 * 60 * 1000);
      }
      return {
        id: ev.id,
        title: ev.name,
        start,
        end,
        resource: ev,
      };
    });
  }, [events]);

  const earliestEventDate = useMemo(() => {
    if (calendarEvents.length === 0) return new Date();
    const sorted = [...calendarEvents].sort((a, b) => a.start.getTime() - b.start.getTime());
    return sorted[0].start;
  }, [calendarEvents]);

  const [currentDate, setCurrentDate] = useState<Date>(earliestEventDate);
  const [currentView, setCurrentView] = useState<View>("month");

  const CustomToolbar = (props: ToolbarProps<CalendarEventItem, object>) => {
    const viewOptions: Array<{ key: View; label: string }> = [
      { key: "month", label: "Month" },
      { key: "week", label: "Week" },
      { key: "day", label: "Day" },
      { key: "agenda", label: "Agenda" },
    ];

    return (
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center rounded-lg border border-[#232A3B] bg-[#10141D] p-0.5">
            <button
              type="button"
              onClick={() => props.onNavigate("PREV")}
              aria-label="Previous period"
              className="grid h-8 w-8 place-items-center rounded-md text-[#94A3B8] transition hover:bg-[#171C28] hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => props.onNavigate("TODAY")}
              className="h-8 rounded-md px-3 text-xs font-semibold text-[#CBD5E1] transition hover:bg-[#171C28] hover:text-white whitespace-nowrap"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => props.onNavigate("NEXT")}
              aria-label="Next period"
              className="grid h-8 w-8 place-items-center rounded-md text-[#94A3B8] transition hover:bg-[#171C28] hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {events.length > 0 && (
            <button
              type="button"
              onClick={() => setCurrentDate(earliestEventDate)}
              className="min-h-[34px] rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-1.5 text-xs font-semibold text-[#F59E0B] transition hover:bg-[#F59E0B]/20 whitespace-nowrap"
            >
              Fest dates
            </button>
          )}

          <h3 className="m-0 ml-1 font-display text-lg font-bold tracking-tight text-white">
            {props.label}
          </h3>
        </div>

        <div className="inline-flex w-fit items-center gap-1 rounded-lg border border-[#232A3B] bg-[#10141D] p-1">
          {viewOptions.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => props.onView(opt.key)}
              className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                props.view === opt.key
                  ? "bg-[#F59E0B] text-[#080A0F]"
                  : "text-[#94A3B8] hover:text-white"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="cc-calendar">
      <div className="h-[660px] w-full">
        <Calendar<CalendarEventItem>
          localizer={localizer}
          events={calendarEvents}
          date={currentDate}
          view={currentView}
          onNavigate={(nextDate) => setCurrentDate(nextDate)}
          onView={(nextView) => setCurrentView(nextView)}
          onSelectEvent={(item) => onSelectEvent(item.resource)}
          startAccessor="start"
          endAccessor="end"
          popup
          views={["month", "week", "day", "agenda"]}
          scrollToTime={new Date(2026, 11, 4, 8, 0, 0)}
          components={{
            toolbar: CustomToolbar,
            event: ({ event }) => (
              <div className="flex flex-col gap-0.5 overflow-hidden">
                <span className="truncate font-semibold">{event.title}</span>
                <span className="truncate font-mono text-[10px] opacity-90 tabular-nums">
                  {event.resource.start_time}–{event.resource.end_time} · {event.resource.venue}
                </span>
              </div>
            ),
          }}
          eventPropGetter={(event) => ({
            style: {
              backgroundColor: getCategoryColor(event.resource.category),
              color: "#ffffff",
            },
          })}
        />
      </div>
    </div>
  );
}
