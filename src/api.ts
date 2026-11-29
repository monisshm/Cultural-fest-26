import type {
  AuthUser,
  EventReportRow,
  FestEvent,
  FestUpdate,
  TicketRecord,
  TicketValidationResult,
  VolunteerSummary,
} from "./types";

const TOKEN_STORAGE_KEY = "campus_culture_session_token";

export function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy restrictions
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, { ...options, headers });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status}).`);
  }
  return payload;
}

export interface EventPayload {
  name: string;
  category: string;
  date: string;
  venue: string;
  start_time: string;
  end_time: string;
  capacity: number;
  format: string;
  prize: string;
  description: string;
}

export const api = {
  async login(username: string, password: string): Promise<{ user: AuthUser; token: string }> {
    const data = await request<{ user: AuthUser; token: string }>("/api/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setStoredToken(data.token);
    return data;
  },

  async signup(payload: {
    name: string;
    username: string;
    password: string;
    role: "participant" | "organizer" | "volunteer";
  }): Promise<{ user: AuthUser; token: string }> {
    const data = await request<{ user: AuthUser; token: string }>("/api/signup", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setStoredToken(data.token);
    return data;
  },

  async logout(): Promise<void> {
    try {
      await request<{ ok: boolean }>("/api/logout", {
        method: "POST",
        body: "{}",
      });
    } finally {
      setStoredToken(null);
    }
  },

  getMe(): Promise<{ user: AuthUser }> {
    return request<{ user: AuthUser }>("/api/me");
  },

  getEvents(): Promise<{ events: FestEvent[] }> {
    return request<{ events: FestEvent[] }>("/api/events");
  },

  createEvent(payload: EventPayload): Promise<{ id: number; event: FestEvent }> {
    return request<{ id: number; event: FestEvent }>("/api/events", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateEvent(id: number, payload: EventPayload): Promise<{ ok: boolean; event: FestEvent }> {
    return request<{ ok: boolean; event: FestEvent }>(`/api/events/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  deleteEvent(id: number): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/events/${id}`, { method: "DELETE" });
  },

  registerForEvent(id: number): Promise<{ ok: boolean; ticket: TicketRecord }> {
    return request<{ ok: boolean; ticket: TicketRecord }>(`/api/events/${id}/registrations`, {
      method: "POST",
      body: "{}",
    });
  },

  cancelRegistration(id: number): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/events/${id}/registrations`, {
      method: "DELETE",
    });
  },

  getTickets(): Promise<{ tickets: TicketRecord[] }> {
    return request<{ tickets: TicketRecord[] }>("/api/tickets");
  },

  validateTicket(
    ticketCode: string,
    action: "verify" | "check_in" = "check_in"
  ): Promise<TicketValidationResult> {
    return request<TicketValidationResult>("/api/tickets/validate", {
      method: "POST",
      body: JSON.stringify({ ticketCode, action }),
    });
  },

  getVolunteers(): Promise<{ volunteers: VolunteerSummary[] }> {
    return request<{ volunteers: VolunteerSummary[] }>("/api/volunteers");
  },

  assignVolunteer(eventId: number, username: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/events/${eventId}/volunteers`, {
      method: "POST",
      body: JSON.stringify({ username }),
    });
  },

  removeVolunteer(eventId: number, volunteerId: number): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/events/${eventId}/volunteers/${volunteerId}`, {
      method: "DELETE",
    });
  },

  getUpdates(): Promise<{ updates: FestUpdate[] }> {
    return request<{ updates: FestUpdate[] }>("/api/updates");
  },

  createUpdate(payload: {
    kind: "announcement" | "result";
    event_id: number | null;
    title: string;
    body: string;
  }): Promise<{ ok: boolean; update: FestUpdate }> {
    return request<{ ok: boolean; update: FestUpdate }>("/api/updates", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deleteUpdate(id: number): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/api/updates/${id}`, {
      method: "DELETE",
    });
  },

  getReports(): Promise<{ reports: EventReportRow[] }> {
    return request<{ reports: EventReportRow[] }>("/api/reports");
  },
};

export function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
}

export function formatShortTimestamp(value: string): string {
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const date = new Date(`${normalized}Z`);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
