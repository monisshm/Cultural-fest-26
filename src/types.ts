export type UserRole = "admin" | "organizer" | "participant" | "volunteer";

export type ViewName =
  | "dashboard"
  | "events"
  | "tickets"
  | "schedule"
  | "announcements"
  | "reports";

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  role: UserRole;
}

export interface VolunteerSummary {
  id: number;
  name: string;
  username: string;
}

export interface TicketRecord {
  ticketCode: string;
  eventId: number;
  eventName: string;
  category: string;
  date: string;
  startTime: string;
  endTime: string;
  venue: string;
  format: string;
  userId: number;
  attendeeName: string;
  attendeeUsername: string;
  issuedAt: string;
  status: "confirmed" | "checked_in";
  checkedInAt?: string | null;
  checkedInBy?: string | null;
}

export interface TicketValidationResult {
  ok: boolean;
  valid: boolean;
  alreadyCheckedIn: boolean;
  message: string;
  ticket: TicketRecord;
}

export interface FestEvent {
  id: number;
  name: string;
  category: string;
  date: string;
  start_time: string;
  end_time: string;
  venue: string;
  capacity: number;
  format: string;
  prize: string;
  description: string;
  created_by: number;
  registration_count: number;
  my_status: "registered" | "";
  my_ticket: TicketRecord | null;
  volunteer_assigned: boolean;
  assigned_volunteers: VolunteerSummary[];
}

export interface FestUpdate {
  id: number;
  kind: "announcement" | "result";
  title: string;
  body: string;
  event_id: number | null;
  event_name: string;
  created_at: string;
}

export interface EventReportRow {
  id: number;
  name: string;
  category: string;
  date: string;
  venue: string;
  registration_count: number;
  capacity: number;
  volunteer_count: number;
}
