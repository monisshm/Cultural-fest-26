import { useMemo } from "react";
import QRCode from "qrcode";
import { Calendar, CheckCircle2, Clock, Download, MapPin, Printer, Ticket, User, X } from "lucide-react";
import { formatDate } from "../api";
import type { TicketRecord } from "../types";

function buildQrMatrix(code: string): boolean[][] {
  const qr = QRCode.create(code || "CF26", { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const data = qr.modules.data;
  const grid: boolean[][] = [];

  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      row.push(Boolean(data[r * size + c]));
    }
    grid.push(row);
  }
  return grid;
}

export function QrMatrixSvg({ code, size = 112 }: { code: string; size?: number }) {
  const matrix = useMemo(() => buildQrMatrix(code), [code]);
  const moduleCount = matrix.length;
  const quietZone = 2;
  const totalModules = moduleCount + quietZone * 2;
  const cell = size / totalModules;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="rounded-lg bg-white"
      role="img"
      aria-label={`QR verification code for ticket ${code}`}
    >
      <rect x={0} y={0} width={size} height={size} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((filled, c) =>
          filled ? (
            <rect
              key={`${r}-${c}`}
              x={(c + quietZone) * cell}
              y={(r + quietZone) * cell}
              width={cell + 0.15}
              height={cell + 0.15}
              fill="#080a0f"
            />
          ) : null
        )
      )}
    </svg>
  );
}

export function downloadTicketAsPng(ticket: TicketRecord) {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 460;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Background
  ctx.fillStyle = "#0b0e16";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Border frame
  ctx.strokeStyle = "#2b3448";
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

  // Amber top bar
  ctx.fillStyle = "#f59e0b";
  ctx.fillRect(20, 20, canvas.width - 40, 8);

  // Left text content
  ctx.fillStyle = "#f59e0b";
  ctx.font = "700 16px sans-serif";
  ctx.fillText("CULTURAL FEST 26  ·  OFFICIAL EVENT PASS", 56, 74);

  ctx.fillStyle = "#f1f5f9";
  ctx.font = "700 36px sans-serif";
  ctx.fillText(ticket.eventName.slice(0, 34), 56, 130);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "500 18px sans-serif";
  ctx.fillText(`${ticket.category}  ·  ${ticket.format}`, 56, 166);

  // Meta grid
  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 13px sans-serif";
  ctx.fillText("DATE & SLOT", 56, 224);
  ctx.fillText("ARENA / VENUE", 320, 224);
  ctx.fillText("PASS HOLDER", 56, 304);
  ctx.fillText("TICKET CODE", 320, 304);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "600 20px monospace";
  ctx.fillText(`${formatDate(ticket.date)}  ${ticket.startTime}–${ticket.endTime}`, 56, 252);
  ctx.font = "600 20px sans-serif";
  ctx.fillText(ticket.venue.slice(0, 28), 320, 252);
  ctx.fillText(`${ticket.attendeeName} (@${ticket.attendeeUsername})`, 56, 332);
  ctx.fillStyle = "#f59e0b";
  ctx.font = "700 22px monospace";
  ctx.fillText(ticket.ticketCode, 320, 332);

  // Status line
  ctx.fillStyle = ticket.status === "checked_in" ? "#38bdf8" : "#10b981";
  ctx.font = "700 15px monospace";
  ctx.fillText(
    ticket.status === "checked_in" ? "STATUS: CHECKED IN AT GATE" : "STATUS: CONFIRMED ENTRY",
    56,
    398
  );

  // Perforation divider
  ctx.strokeStyle = "#2b3448";
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(680, 40);
  ctx.lineTo(680, 420);
  ctx.stroke();
  ctx.setLineDash([]);

  // QR block on right
  const qrSize = 180;
  const qrX = 725;
  const qrY = 100;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(qrX - 16, qrY - 16, qrSize + 32, qrSize + 32);

  const matrix = buildQrMatrix(ticket.ticketCode);
  const cell = qrSize / matrix.length;
  ctx.fillStyle = "#080a0f";
  matrix.forEach((row, r) => {
    row.forEach((filled, c) => {
      if (filled) {
        ctx.fillRect(qrX + c * cell, qrY + r * cell, cell + 0.4, cell + 0.4);
      }
    });
  });

  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 14px monospace";
  ctx.fillText("SCAN AT ARENA GATE", 726, 338);

  const url = canvas.toDataURL("image/png");
  const link = document.createElement("a");
  link.href = url;
  link.download = `${ticket.ticketCode}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

interface TicketPassCardProps {
  ticket: TicketRecord;
  printable?: boolean;
  onCancelRegistration?: () => void;
  onCheckIn?: () => void;
  cancelling?: boolean;
  checkingIn?: boolean;
}

export function TicketPassCard({
  ticket,
  printable = false,
  onCancelRegistration,
  onCheckIn,
  cancelling = false,
  checkingIn = false,
}: TicketPassCardProps) {
  const isCheckedIn = ticket.status === "checked_in";

  return (
    <div
      id={printable ? "printable-ticket-pass" : undefined}
      className="relative overflow-hidden rounded-2xl border border-[#263044] bg-[#10141D] text-[#F1F5F9]"
    >
      <div
        className={`h-1.5 w-full ${
          isCheckedIn
            ? "bg-gradient-to-r from-[#10B981] via-[#34D399] to-[#059669]"
            : "bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#D97706]"
        }`}
      />
      <div className="grid grid-cols-1 md:grid-cols-[1fr_210px]">
        <div className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#F59E0B] uppercase">
              Cultural Fest 26 · Entry Pass
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-bold ${
                isCheckedIn ? "text-[#38BDF8]" : "text-[#10B981]"
              }`}
            >
              {isCheckedIn && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
              {isCheckedIn ? "CHECKED IN" : "CONFIRMED PASS"}
            </span>
          </div>

          <h3 className="mt-2.5 mb-1 font-display text-xl font-bold tracking-tight text-white">
            {ticket.eventName}
          </h3>
          <p className="m-0 text-xs text-[#94A3B8]">
            {ticket.category} · {ticket.format}
          </p>

          <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#1E2636] pt-4 text-xs sm:grid-cols-2">
            <div className="flex items-center gap-2 text-[#CBD5E1]">
              <Calendar className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
              <span className="tabular-nums">{formatDate(ticket.date)}</span>
            </div>
            <div className="flex items-center gap-2 text-[#CBD5E1]">
              <Clock className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
              <span className="font-mono text-[11px] tabular-nums">
                {ticket.startTime}–{ticket.endTime}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[#CBD5E1]">
              <MapPin className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
              <span>{ticket.venue}</span>
            </div>
            <div className="flex items-center gap-2 text-[#CBD5E1]">
              <User className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {ticket.attendeeName} (@{ticket.attendeeUsername})
              </span>
            </div>
          </div>

          {isCheckedIn && ticket.checkedInAt && (
            <p className="mt-3 mb-0 font-mono text-[11px] text-[#38BDF8] tabular-nums">
              Checked in {ticket.checkedInAt}
              {ticket.checkedInBy ? ` · ${ticket.checkedInBy}` : ""}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#1E2636] pt-4">
            <div>
              <span className="block text-[10px] font-semibold tracking-wider text-[#64748B] uppercase">
                Ticket ID
              </span>
              <span className="font-mono text-sm font-bold tracking-wider text-[#F59E0B]">
                {ticket.ticketCode}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onCheckIn && !isCheckedIn && (
                <button
                  type="button"
                  disabled={checkingIn}
                  onClick={onCheckIn}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-1.5 text-[11px] font-bold text-[#080A0F] transition hover:bg-[#059669] disabled:opacity-50 whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {checkingIn ? "Checking in..." : "Check in"}
                </button>
              )}
              <button
                type="button"
                onClick={() => downloadTicketAsPng(ticket)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3.5 py-1.5 text-[11px] font-bold text-[#080A0F] transition hover:bg-[#D97706] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#2A3347] bg-[#171C28] px-3 py-1.5 text-[11px] font-semibold text-[#E2E8F0] transition hover:border-[#F59E0B]/60 hover:text-white whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print
              </button>
              {onCancelRegistration && !isCheckedIn && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={onCancelRegistration}
                  className="inline-flex min-h-[36px] items-center rounded-lg border border-[#452429] bg-transparent px-3 py-1.5 text-[11px] font-semibold text-[#F87171] transition hover:bg-[#2A1518] disabled:opacity-50 whitespace-nowrap"
                >
                  Cancel pass
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center border-t border-dashed border-[#263044] bg-[#0B0E16] p-5 md:border-t-0 md:border-l">
          <QrMatrixSvg code={ticket.ticketCode} size={118} />
          <span className="mt-3 font-mono text-[10px] font-semibold tracking-[0.14em] text-[#94A3B8] uppercase">
            Scan at Arena Gate
          </span>
          <span className="mt-0.5 font-mono text-[10px] text-[#64748B] tabular-nums">
            Issued {ticket.issuedAt.slice(0, 10)}
          </span>
        </div>
      </div>
    </div>
  );
}

interface TicketModalProps {
  ticket: TicketRecord;
  onClose: () => void;
}

export function TicketModal({ ticket, onClose }: TicketModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
    >
      <div className="w-full max-w-[700px]">
        <div className="mb-3 flex items-center justify-between px-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F1F5F9]">
            <Ticket className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
            <h2 id="ticket-modal-title" className="m-0 font-display text-base font-bold">
              Event Ticket Issued
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket modal"
            className="rounded-lg border border-[#232A3B] bg-[#10141D] p-1.5 text-[#94A3B8] transition hover:border-[#F59E0B] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <TicketPassCard ticket={ticket} printable />
      </div>
    </div>
  );
}
