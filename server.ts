import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { createServer as createViteServer } from "vite";

type UserRole = "admin" | "organizer" | "participant" | "volunteer";

interface StoredUser {
  id: number;
  name: string;
  username: string;
  role: UserRole;
  salt: string;
  passwordHash: string;
}

interface StoredEvent {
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
  seed_registrations: number;
  registered_user_ids: number[];
  assigned_volunteer_ids: number[];
}

interface StoredTicket {
  ticketCode: string;
  eventId: number;
  userId: number;
  issuedAt: string;
  status: "confirmed" | "checked_in";
  checkedInAt?: string | null;
  checkedInBy?: string | null;
}

interface StoredUpdate {
  id: number;
  kind: "announcement" | "result";
  title: string;
  body: string;
  event_id: number | null;
  event_name: string;
  created_at: string;
}

interface SessionRecord {
  userId: number;
  createdAt: number;
}

interface FestDatabase {
  schemaVersion?: number;
  nextUserId: number;
  nextEventId: number;
  nextUpdateId: number;
  users: StoredUser[];
  events: StoredEvent[];
  tickets: StoredTicket[];
  updates: StoredUpdate[];
  sessions: Record<string, SessionRecord>;
}

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
  authToken?: string;
}

const DATA_DIR = path.resolve(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "campus-culture.json");
const PORT = Number(process.env.PORT) || 3000;
const CURRENT_SCHEMA_VERSION = 3;

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, actualSalt, 64).toString("hex");
  return { salt: actualSalt, hash };
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const target = Buffer.from(storedHash, "hex");
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

function generateTicketCode(eventId: number): string {
  const code = crypto.randomBytes(2).toString("hex").toUpperCase();
  const evPart = String(eventId).padStart(2, "0");
  return `CF26-E${evPart}-${code}`;
}

function createSeedDatabase(): FestDatabase {
  const seedAccounts: Array<{
    id: number;
    name: string;
    username: string;
    role: UserRole;
    password: string;
  }> = [
    { id: 1, name: "Fest Administrator", username: "admin", role: "admin", password: "admin123" },
    { id: 2, name: "Fest Organizer", username: "organizer", role: "organizer", password: "organizer123" },
    { id: 3, name: "Fest Participant", username: "participant", role: "participant", password: "participant123" },
    { id: 4, name: "Fest Volunteer", username: "volunteer", role: "volunteer", password: "volunteer123" },
    { id: 5, name: "Priya Nair", username: "priya_vol", role: "volunteer", password: "volunteer123" },
    { id: 6, name: "Arjun Menon", username: "arjun_vol", role: "volunteer", password: "volunteer123" },
    { id: 7, name: "Meera Krishnan", username: "meera_vol", role: "volunteer", password: "volunteer123" },
  ];

  const users: StoredUser[] = seedAccounts.map((acc) => {
    const { salt, hash } = hashPassword(acc.password);
    return {
      id: acc.id,
      name: acc.name,
      username: acc.username,
      role: acc.role,
      salt,
      passwordHash: hash,
    };
  });

  const events: StoredEvent[] = [
    {
      id: 1,
      name: "Agents in Action",
      category: "AI & Systems",
      date: "2026-12-04",
      start_time: "09:30",
      end_time: "12:30",
      venue: "Sector 01 · AI Hub",
      capacity: 120,
      format: "Team (2–4)",
      prize: "₹40,000",
      description:
        "Build, deploy, and pit autonomous intelligent agents against real-world decision workflows.",
      created_by: 2,
      seed_registrations: 74,
      registered_user_ids: [3],
      assigned_volunteer_ids: [4, 5],
    },
    {
      id: 2,
      name: "Maze Navigator: Autonomous Rovers",
      category: "Robotics",
      date: "2026-12-04",
      start_time: "11:00",
      end_time: "14:30",
      venue: "Autonomous Arena",
      capacity: 80,
      format: "Squad (2–4)",
      prize: "₹45,000",
      description:
        "Program autonomous micro-rovers to map, solve, and race through complex maze corridors against time.",
      created_by: 2,
      seed_registrations: 58,
      registered_user_ids: [],
      assigned_volunteer_ids: [6],
    },
    {
      id: 3,
      name: "Build Your Own ECU Workshop",
      category: "Workshop",
      date: "2026-12-04",
      start_time: "14:00",
      end_time: "17:00",
      venue: "Embedded Systems Lab",
      capacity: 60,
      format: "Individual",
      prize: "Lab Certificate",
      description:
        "Write, flash, and bench-test an automotive electronic control unit with live telemetry diagnostics.",
      created_by: 2,
      seed_registrations: 49,
      registered_user_ids: [],
      assigned_volunteer_ids: [7],
    },
    {
      id: 4,
      name: "Battle of the Bands",
      category: "Music",
      date: "2026-12-04",
      start_time: "18:00",
      end_time: "20:30",
      venue: "Central Amphitheatre",
      capacity: 180,
      format: "Band (3–6)",
      prize: "₹35,000",
      description:
        "Campus bands take the main arena stage in an electrifying live showdown for the festival crown.",
      created_by: 2,
      seed_registrations: 112,
      registered_user_ids: [],
      assigned_volunteer_ids: [4],
    },
    {
      id: 5,
      name: "Digital Twin VR Simulation",
      category: "VR & Simulation",
      date: "2026-12-05",
      start_time: "10:00",
      end_time: "13:00",
      venue: "Sector 02 · Simulation Bay",
      capacity: 90,
      format: "Squad (2–3)",
      prize: "₹35,000",
      description:
        "Model real-world physical systems in interactive mixed-reality twins driven live from headsets.",
      created_by: 2,
      seed_registrations: 62,
      registered_user_ids: [],
      assigned_volunteer_ids: [5],
    },
    {
      id: 6,
      name: "3D Bioprinting Studio",
      category: "Workshop",
      date: "2026-12-05",
      start_time: "13:30",
      end_time: "16:00",
      venue: "Bioengineering Lab",
      capacity: 50,
      format: "Individual",
      prize: "Lab Certificate",
      description:
        "Hands-on fabrication of layered bio-ink scaffolds and tissue architecture calibration.",
      created_by: 2,
      seed_registrations: 41,
      registered_user_ids: [],
      assigned_volunteer_ids: [6],
    },
    {
      id: 7,
      name: "Street Dance Showcase",
      category: "Dance",
      date: "2026-12-05",
      start_time: "16:00",
      end_time: "18:30",
      venue: "Student Plaza",
      capacity: 120,
      format: "Crew (4–8)",
      prize: "₹30,000",
      description:
        "High-energy crew battles, precision choreography rounds, and an open freestyle cypher.",
      created_by: 2,
      seed_registrations: 84,
      registered_user_ids: [],
      assigned_volunteer_ids: [4, 7],
    },
    {
      id: 8,
      name: "Drone Soccer Grand Prix",
      category: "Robotics",
      date: "2026-12-05",
      start_time: "17:00",
      end_time: "19:30",
      venue: "SkyDome Flight Court",
      capacity: 100,
      format: "Team (3–5)",
      prize: "₹50,000",
      description:
        "Caged multi-rotor strikers compete in fast-paced aerial matches inside the netted orbital dome.",
      created_by: 2,
      seed_registrations: 79,
      registered_user_ids: [],
      assigned_volunteer_ids: [5, 6],
    },
    {
      id: 9,
      name: "Cognito National Tech Quiz",
      category: "Quiz",
      date: "2026-12-06",
      start_time: "10:00",
      end_time: "12:30",
      venue: "Main Auditorium",
      capacity: 200,
      format: "Pair (2)",
      prize: "₹25,000",
      description:
        "Rapid-fire rounds spanning aerospace history, frontier computing, science, and pop culture.",
      created_by: 2,
      seed_registrations: 136,
      registered_user_ids: [],
      assigned_volunteer_ids: [7],
    },
    {
      id: 10,
      name: "Orbital Hackathon Finals",
      category: "Coding",
      date: "2026-12-06",
      start_time: "13:00",
      end_time: "17:00",
      venue: "Innovation Atrium",
      capacity: 150,
      format: "Team (2–4)",
      prize: "₹60,000",
      description:
        "Top finalists pitch live prototypes for climate resilience, campus mobility, and civic AI.",
      created_by: 2,
      seed_registrations: 118,
      registered_user_ids: [],
      assigned_volunteer_ids: [4, 5],
    },
    {
      id: 11,
      name: "Campus Theatre Night",
      category: "Theatre",
      date: "2026-12-06",
      start_time: "18:00",
      end_time: "20:30",
      venue: "Arts Auditorium",
      capacity: 160,
      format: "Ensemble",
      prize: "₹25,000",
      description:
        "Original short plays, dramatic monologues, and stagecraft from student theatre collectives.",
      created_by: 2,
      seed_registrations: 92,
      registered_user_ids: [],
      assigned_volunteer_ids: [6],
    },
    {
      id: 12,
      name: "Closing Drone Light & Synth Finale",
      category: "Showcase",
      date: "2026-12-06",
      start_time: "20:30",
      end_time: "22:00",
      venue: "Central Amphitheatre",
      capacity: 300,
      format: "Open Pass",
      prize: "Mainstage Finale",
      description:
        "Synchronized aerial drone choreography paired with live modular synthesizer sets under the night sky.",
      created_by: 2,
      seed_registrations: 214,
      registered_user_ids: [],
      assigned_volunteer_ids: [4, 5, 6, 7],
    },
  ];

  const tickets: StoredTicket[] = [
    {
      ticketCode: "CF26-E01-7A9C",
      eventId: 1,
      userId: 3,
      issuedAt: "2026-11-26 11:20:00",
      status: "confirmed",
    },
  ];

  const updates: StoredUpdate[] = [
    {
      id: 1,
      kind: "announcement",
      title: "Cultural Fest 26 Full 12-Event Schedule & Pass Generation Live",
      body: "Registrations are now open across all arenas, workshops, and cultural stages. Instant QR event passes are generated upon registration.",
      event_id: null,
      event_name: "",
      created_at: "2026-11-28 09:00:00",
    },
    {
      id: 2,
      kind: "result",
      title: "Orbital Hackathon Preliminary Shortlist Announced",
      body: "32 student engineering squads have qualified for Sunday's mainstage finals in the Innovation Atrium.",
      event_id: 10,
      event_name: "Orbital Hackathon Finals",
      created_at: "2026-11-27 16:45:00",
    },
    {
      id: 3,
      kind: "announcement",
      title: "Volunteer Check-in & Stage Briefing",
      body: "All assigned sector volunteers report 45 minutes prior to their event slot at the Central Amphitheatre desk for badge pickup.",
      event_id: null,
      event_name: "",
      created_at: "2026-11-25 14:15:00",
    },
  ];

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    nextUserId: 8,
    nextEventId: 13,
    nextUpdateId: 4,
    users,
    events,
    tickets,
    updates,
    sessions: {},
  };
}

function loadDatabase(): FestDatabase {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw) as FestDatabase;
      if (
        parsed &&
        parsed.schemaVersion === CURRENT_SCHEMA_VERSION &&
        Array.isArray(parsed.users) &&
        Array.isArray(parsed.events) &&
        Array.isArray(parsed.updates) &&
        Array.isArray(parsed.tickets)
      ) {
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh v2 seed database
  }
  const seeded = createSeedDatabase();
  saveDatabase(seeded);
  return seeded;
}

function saveDatabase(database: FestDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(database, null, 2), "utf8");
}

const db: FestDatabase = loadDatabase();

function sanitizeUser(user: StoredUser) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
  };
}

function hydrateTicket(ticket: StoredTicket) {
  const event = db.events.find((e) => e.id === ticket.eventId);
  const attendee = db.users.find((u) => u.id === ticket.userId);
  if (!event || !attendee) return null;
  return {
    ticketCode: ticket.ticketCode,
    eventId: event.id,
    eventName: event.name,
    category: event.category,
    date: event.date,
    startTime: event.start_time,
    endTime: event.end_time,
    venue: event.venue,
    format: event.format,
    userId: attendee.id,
    attendeeName: attendee.name,
    attendeeUsername: attendee.username,
    issuedAt: ticket.issuedAt,
    status: ticket.status === "checked_in" ? "checked_in" : "confirmed",
    checkedInAt: ticket.checkedInAt || null,
    checkedInBy: ticket.checkedInBy || null,
  };
}

function formatEventForUser(event: StoredEvent, user: StoredUser) {
  const isManager = user.role === "admin" || user.role === "organizer";
  const assignedVolunteers = isManager
    ? event.assigned_volunteer_ids
        .map((id) => db.users.find((u) => u.id === id))
        .filter((u): u is StoredUser => Boolean(u))
        .map((u) => ({ id: u.id, name: u.name, username: u.username }))
    : [];

  const ticketRecord = db.tickets.find(
    (t) => t.eventId === event.id && t.userId === user.id
  );
  const hydratedTicket = ticketRecord ? hydrateTicket(ticketRecord) : null;

  return {
    id: event.id,
    name: event.name,
    category: event.category,
    date: event.date,
    start_time: event.start_time,
    end_time: event.end_time,
    venue: event.venue,
    capacity: event.capacity,
    format: event.format || "Open Entry",
    prize: event.prize || "Certificate",
    description: event.description,
    created_by: event.created_by,
    registration_count: event.seed_registrations + event.registered_user_ids.length,
    my_status: event.registered_user_ids.includes(user.id) ? "registered" : "",
    my_ticket: hydratedTicket,
    volunteer_assigned: event.assigned_volunteer_ids.includes(user.id),
    assigned_volunteers: assignedVolunteers,
  };
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: "Sign in is required." });
    return;
  }
  const session = db.sessions[token];
  if (!session) {
    res.status(401).json({ error: "Sign in is required." });
    return;
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) {
    delete db.sessions[token];
    saveDatabase(db);
    res.status(401).json({ error: "Sign in is required." });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

function canManageEvent(user: StoredUser, event: StoredEvent): boolean {
  return user.role === "admin" || (user.role === "organizer" && event.created_by === user.id);
}

function isManagerRole(role: UserRole): boolean {
  return role === "admin" || role === "organizer";
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.post("/api/login", (req: Request, res: Response) => {
    const username = String(req.body?.username || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!username || !password) {
      res.status(400).json({ error: "Username and password are required." });
      return;
    }

    const user = db.users.find((u) => u.username.toLowerCase() === username);
    if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
      res.status(401).json({ error: "Incorrect username or password." });
      return;
    }

    const token = crypto.randomBytes(32).toString("hex");
    db.sessions[token] = { userId: user.id, createdAt: Date.now() };
    saveDatabase(db);

    res.json({ user: sanitizeUser(user), token });
  });

  app.post("/api/signup", (req: Request, res: Response) => {
    const name = String(req.body?.name || "").trim();
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");
    const role = String(req.body?.role || "participant") as UserRole;

    if (!name || name.length > 80) {
      res.status(400).json({ error: "Please enter a valid full name." });
      return;
    }
    if (username.length < 3 || username.length > 30 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
      res.status(400).json({
        error: "Username must be 3–30 characters (letters, numbers, _, ., -).",
      });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: "Password must be at least 8 characters long." });
      return;
    }
    if (!["participant", "organizer", "volunteer"].includes(role)) {
      res.status(400).json({ error: "Invalid account role selected." });
      return;
    }

    const exists = db.users.some((u) => u.username.toLowerCase() === username.toLowerCase());
    if (exists) {
      res.status(409).json({ error: "That username is already taken." });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const newUser: StoredUser = {
      id: db.nextUserId++,
      name,
      username,
      role,
      salt,
      passwordHash: hash,
    };
    db.users.push(newUser);

    const token = crypto.randomBytes(32).toString("hex");
    db.sessions[token] = { userId: newUser.id, createdAt: Date.now() };
    saveDatabase(db);

    res.status(201).json({ user: sanitizeUser(newUser), token });
  });

  app.post("/api/logout", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.authToken) {
      delete db.sessions[req.authToken];
      saveDatabase(db);
    }
    res.json({ ok: true });
  });

  app.get("/api/me", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  app.get("/api/events", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    res.json({ events: db.events.map((event) => formatEventForUser(event, user)) });
  });

  app.post("/api/events", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!isManagerRole(user.role)) {
      res.status(403).json({ error: "Only organizers and admins can create events." });
      return;
    }

    const name = String(req.body?.name || "").trim();
    const category = String(req.body?.category || "").trim();
    const date = String(req.body?.date || "").trim();
    const venue = String(req.body?.venue || "").trim();
    const start_time = String(req.body?.start_time || "").trim();
    const end_time = String(req.body?.end_time || "").trim();
    const capacity = Number(req.body?.capacity);
    const format = String(req.body?.format || "Team (2–4)").trim();
    const prize = String(req.body?.prize || "Certificate").trim();
    const description = String(req.body?.description || "").trim();

    if (!name || !category || !date || !venue || !start_time || !end_time || !description) {
      res.status(400).json({ error: "All event fields are required." });
      return;
    }
    if (!Number.isFinite(capacity) || capacity < 1 || capacity > 10000) {
      res.status(400).json({ error: "Capacity must be between 1 and 10,000." });
      return;
    }
    if (start_time >= end_time) {
      res.status(400).json({ error: "End time must be after start time." });
      return;
    }

    const newEvent: StoredEvent = {
      id: db.nextEventId++,
      name: name.slice(0, 100),
      category: category.slice(0, 50),
      date,
      start_time,
      end_time,
      venue: venue.slice(0, 100),
      capacity: Math.floor(capacity),
      format: (format || "Open Entry").slice(0, 40),
      prize: (prize || "Certificate").slice(0, 40),
      description: description.slice(0, 1000),
      created_by: user.id,
      seed_registrations: 0,
      registered_user_ids: [],
      assigned_volunteer_ids: [],
    };

    db.events.push(newEvent);
    saveDatabase(db);
    res.status(201).json({ id: newEvent.id, event: formatEventForUser(newEvent, user) });
  });

  app.put("/api/events/:id", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const eventId = Number(req.params.id);
    const event = db.events.find((item) => item.id === eventId);

    if (!event) {
      res.status(404).json({ error: "Event not found." });
      return;
    }
    if (!canManageEvent(user, event)) {
      res.status(403).json({ error: "You do not have permission to edit this event." });
      return;
    }

    const name = String(req.body?.name || "").trim();
    const category = String(req.body?.category || "").trim();
    const date = String(req.body?.date || "").trim();
    const venue = String(req.body?.venue || "").trim();
    const start_time = String(req.body?.start_time || "").trim();
    const end_time = String(req.body?.end_time || "").trim();
    const capacity = Number(req.body?.capacity);
    const format = String(req.body?.format || event.format || "Open Entry").trim();
    const prize = String(req.body?.prize || event.prize || "Certificate").trim();
    const description = String(req.body?.description || "").trim();

    if (!name || !category || !date || !venue || !start_time || !end_time || !description) {
      res.status(400).json({ error: "All event fields are required." });
      return;
    }
    if (!Number.isFinite(capacity) || capacity < 1 || capacity > 10000) {
      res.status(400).json({ error: "Capacity must be between 1 and 10,000." });
      return;
    }
    if (start_time >= end_time) {
      res.status(400).json({ error: "End time must be after start time." });
      return;
    }

    const currentRegistrations = event.seed_registrations + event.registered_user_ids.length;
    if (capacity < currentRegistrations) {
      res.status(400).json({
        error: `Capacity cannot be lower than current registrations (${currentRegistrations}).`,
      });
      return;
    }

    event.name = name.slice(0, 100);
    event.category = category.slice(0, 50);
    event.date = date;
    event.venue = venue.slice(0, 100);
    event.start_time = start_time;
    event.end_time = end_time;
    event.capacity = Math.floor(capacity);
    event.format = format.slice(0, 40);
    event.prize = prize.slice(0, 40);
    event.description = description.slice(0, 1000);

    for (const update of db.updates) {
      if (update.event_id === event.id) {
        update.event_name = event.name;
      }
    }

    saveDatabase(db);
    res.json({ ok: true, event: formatEventForUser(event, user) });
  });

  app.delete("/api/events/:id", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const eventId = Number(req.params.id);
    const index = db.events.findIndex((item) => item.id === eventId);

    if (index < 0) {
      res.status(404).json({ error: "Event not found." });
      return;
    }
    if (!canManageEvent(user, db.events[index])) {
      res.status(403).json({ error: "You do not have permission to delete this event." });
      return;
    }

    db.events.splice(index, 1);
    db.tickets = db.tickets.filter((t) => t.eventId !== eventId);
    saveDatabase(db);
    res.json({ ok: true });
  });

  app.post("/api/events/:id/registrations", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (user.role !== "participant") {
      res.status(403).json({ error: "Only participant accounts can register for events." });
      return;
    }

    const eventId = Number(req.params.id);
    const event = db.events.find((item) => item.id === eventId);
    if (!event) {
      res.status(404).json({ error: "Event not found." });
      return;
    }
    if (event.registered_user_ids.includes(user.id)) {
      res.status(400).json({ error: "You are already registered for this event." });
      return;
    }
    const currentCount = event.seed_registrations + event.registered_user_ids.length;
    if (currentCount >= event.capacity) {
      res.status(400).json({ error: "This event has reached full capacity." });
      return;
    }

    event.registered_user_ids.push(user.id);

    const newTicket: StoredTicket = {
      ticketCode: generateTicketCode(event.id),
      eventId: event.id,
      userId: user.id,
      issuedAt: new Date().toISOString().replace("T", " ").slice(0, 19),
      status: "confirmed",
    };
    db.tickets = db.tickets.filter((t) => !(t.eventId === event.id && t.userId === user.id));
    db.tickets.unshift(newTicket);

    saveDatabase(db);
    res.json({ ok: true, ticket: hydrateTicket(newTicket) });
  });

  app.delete("/api/events/:id/registrations", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const eventId = Number(req.params.id);
    const event = db.events.find((item) => item.id === eventId);
    if (!event) {
      res.status(404).json({ error: "Event not found." });
      return;
    }

    event.registered_user_ids = event.registered_user_ids.filter((id) => id !== user.id);
    db.tickets = db.tickets.filter((t) => !(t.eventId === eventId && t.userId === user.id));
    saveDatabase(db);
    res.json({ ok: true });
  });

  app.get("/api/tickets", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    let source: StoredTicket[];
    if (isManagerRole(user.role)) {
      source = db.tickets;
    } else if (user.role === "volunteer") {
      const assignedEventIds = new Set(
        db.events
          .filter((ev) => ev.assigned_volunteer_ids.includes(user.id))
          .map((ev) => ev.id)
      );
      source = db.tickets.filter((t) => assignedEventIds.has(t.eventId));
    } else {
      source = db.tickets.filter((t) => t.userId === user.id);
    }
    const tickets = source
      .map(hydrateTicket)
      .filter((t): t is NonNullable<ReturnType<typeof hydrateTicket>> => Boolean(t));
    res.json({ tickets });
  });

  app.post("/api/tickets/validate", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!isManagerRole(user.role) && user.role !== "volunteer") {
      res.status(403).json({
        error: "Only volunteers, organizers, and admins can validate ticket passes.",
      });
      return;
    }

    const rawCode = typeof req.body?.ticketCode === "string" ? req.body.ticketCode : "";
    const normalizedCode = rawCode.trim().toUpperCase();
    const action = req.body?.action === "verify" ? "verify" : "check_in";

    if (!normalizedCode || normalizedCode.length > 64 || !/^[A-Z0-9-]+$/.test(normalizedCode)) {
      res.status(400).json({
        error: "Invalid ticket code format. Expected a code like CF26-E01-7A9C.",
      });
      return;
    }

    const ticket = db.tickets.find((t) => t.ticketCode.toUpperCase() === normalizedCode);
    if (!ticket) {
      res.status(404).json({
        error: `Ticket "${normalizedCode}" was not found or has been cancelled.`,
      });
      return;
    }

    const hydratedBefore = hydrateTicket(ticket);
    if (!hydratedBefore) {
      res.status(404).json({ error: "Associated event or attendee record no longer exists." });
      return;
    }

    const alreadyCheckedIn = ticket.status === "checked_in";

    if (action === "verify") {
      res.json({
        ok: true,
        valid: true,
        alreadyCheckedIn,
        message: alreadyCheckedIn
          ? `Valid pass — already checked in at ${ticket.checkedInAt || "gate"}.`
          : "Valid pass — ready for arena entry.",
        ticket: hydratedBefore,
      });
      return;
    }

    if (alreadyCheckedIn) {
      res.json({
        ok: true,
        valid: true,
        alreadyCheckedIn: true,
        message: `Pass already checked in${ticket.checkedInAt ? ` at ${ticket.checkedInAt}` : ""}${
          ticket.checkedInBy ? ` by ${ticket.checkedInBy}` : ""
        }.`,
        ticket: hydratedBefore,
      });
      return;
    }

    ticket.status = "checked_in";
    ticket.checkedInAt = new Date().toISOString().replace("T", " ").slice(0, 19);
    ticket.checkedInBy = `${user.name} (@${user.username})`;
    saveDatabase(db);

    const hydratedAfter = hydrateTicket(ticket)!;
    res.json({
      ok: true,
      valid: true,
      alreadyCheckedIn: false,
      message: "Entry confirmed and ticket checked in.",
      ticket: hydratedAfter,
    });
  });

  app.get("/api/volunteers", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!isManagerRole(user.role)) {
      res.status(403).json({ error: "Only organizers and admins can view volunteer rosters." });
      return;
    }
    const volunteers = db.users
      .filter((u) => u.role === "volunteer")
      .map((u) => ({ id: u.id, name: u.name, username: u.username }));
    res.json({ volunteers });
  });

  app.post("/api/events/:id/volunteers", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const eventId = Number(req.params.id);
    const event = db.events.find((item) => item.id === eventId);
    if (!event) {
      res.status(404).json({ error: "Event not found." });
      return;
    }
    if (!canManageEvent(user, event)) {
      res.status(403).json({ error: "You do not have permission to assign volunteers to this event." });
      return;
    }

    const username = String(req.body?.username || "").trim().toLowerCase();
    if (!username) {
      res.status(400).json({ error: "Enter a volunteer username." });
      return;
    }

    const target = db.users.find((u) => u.username.toLowerCase() === username);
    if (!target) {
      res.status(404).json({ error: `No user found with username "${username}".` });
      return;
    }
    if (target.role !== "volunteer") {
      res.status(400).json({ error: `"${target.username}" is registered as a ${target.role}, not a volunteer.` });
      return;
    }
    if (event.assigned_volunteer_ids.includes(target.id)) {
      res.status(400).json({ error: `${target.name} is already assigned to this event.` });
      return;
    }

    event.assigned_volunteer_ids.push(target.id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  app.delete("/api/events/:id/volunteers/:volunteerId", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const eventId = Number(req.params.id);
    const volunteerId = Number(req.params.volunteerId);
    const event = db.events.find((item) => item.id === eventId);
    if (!event) {
      res.status(404).json({ error: "Event not found." });
      return;
    }
    if (!canManageEvent(user, event)) {
      res.status(403).json({ error: "You do not have permission to modify volunteer assignments." });
      return;
    }
    event.assigned_volunteer_ids = event.assigned_volunteer_ids.filter((id) => id !== volunteerId);
    saveDatabase(db);
    res.json({ ok: true });
  });

  app.get("/api/updates", requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ updates: db.updates });
  });

  app.post("/api/updates", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!isManagerRole(user.role)) {
      res.status(403).json({ error: "Only organizers and admins can publish updates." });
      return;
    }

    const kind = req.body?.kind === "result" ? "result" : "announcement";
    const title = String(req.body?.title || "").trim();
    const body = String(req.body?.body || "").trim();
    const rawEventId = req.body?.event_id;
    const eventId = rawEventId ? Number(rawEventId) : null;

    if (!title || !body) {
      res.status(400).json({ error: "Title and details are required." });
      return;
    }

    let eventName = "";
    if (eventId !== null) {
      const linkedEvent = db.events.find((e) => e.id === eventId);
      if (!linkedEvent) {
        res.status(404).json({ error: "Selected event does not exist." });
        return;
      }
      eventName = linkedEvent.name;
    }

    const newUpdate: StoredUpdate = {
      id: db.nextUpdateId++,
      kind,
      title: title.slice(0, 120),
      body: body.slice(0, 2000),
      event_id: eventId,
      event_name: eventName,
      created_at: new Date().toISOString().replace("T", " ").slice(0, 19),
    };

    db.updates.unshift(newUpdate);
    saveDatabase(db);
    res.status(201).json({ ok: true, update: newUpdate });
  });

  app.delete("/api/updates/:id", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!isManagerRole(user.role)) {
      res.status(403).json({ error: "Only organizers and admins can remove updates." });
      return;
    }
    const updateId = Number(req.params.id);
    const index = db.updates.findIndex((u) => u.id === updateId);
    if (index < 0) {
      res.status(404).json({ error: "Update not found." });
      return;
    }
    db.updates.splice(index, 1);
    saveDatabase(db);
    res.json({ ok: true });
  });

  app.get("/api/reports", requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!isManagerRole(user.role)) {
      res.status(403).json({ error: "Reports are restricted to organizers and admins." });
      return;
    }

    const reports = db.events.map((event) => ({
      id: event.id,
      name: event.name,
      category: event.category,
      date: event.date,
      venue: event.venue,
      capacity: event.capacity,
      registration_count: event.seed_registrations + event.registered_user_ids.length,
      volunteer_count: event.assigned_volunteer_ids.length,
    }));

    res.json({ reports });
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Cultural Fest 26 server running on http://localhost:${PORT}`);
  });
}

startServer();
