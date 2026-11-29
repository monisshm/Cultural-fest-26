import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import jsQR from "jsqr";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  RefreshCw,
  ScanLine,
  SwitchCamera,
  X,
  XCircle,
} from "lucide-react";
import { api, formatDate } from "../api";
import type { TicketRecord } from "../types";

interface QrScannerModalProps {
  onClose: () => void;
  onTicketValidated: () => Promise<void> | void;
}

type ScanOutcome =
  | {
      state: "checked_in";
      message: string;
      ticket: TicketRecord;
      code: string;
      scannedAt: string;
    }
  | {
      state: "verified";
      message: string;
      ticket: TicketRecord;
      code: string;
      scannedAt: string;
    }
  | {
      state: "already_checked_in";
      message: string;
      ticket: TicketRecord;
      code: string;
      scannedAt: string;
    }
  | {
      state: "invalid";
      message: string;
      code: string;
      scannedAt: string;
    };

export function QrScannerModal({ onClose, onTicketValidated }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: "", time: 0 });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraStatus, setCameraStatus] = useState<
    "starting" | "active" | "denied" | "unavailable"
  >("starting");
  const [cameraError, setCameraError] = useState("");
  const [scanAction, setScanAction] = useState<"check_in" | "verify">("check_in");
  const [manualCode, setManualCode] = useState("");
  const [validating, setValidating] = useState(false);
  const [scanPaused, setScanPaused] = useState(false);
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);
  const [recentScans, setRecentScans] = useState<ScanOutcome[]>([]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const processTicketCode = useCallback(
    async (rawCode: string, actionOverride?: "check_in" | "verify") => {
      const cleaned = rawCode.trim().toUpperCase();
      if (!cleaned) return;

      const action = actionOverride ?? scanAction;
      const nowLabel = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      setValidating(true);
      try {
        const res = await api.validateTicket(cleaned, action);
        let nextOutcome: ScanOutcome;
        if (res.alreadyCheckedIn) {
          nextOutcome = {
            state: "already_checked_in",
            message: res.message,
            ticket: res.ticket,
            code: res.ticket.ticketCode,
            scannedAt: nowLabel,
          };
        } else if (action === "verify") {
          nextOutcome = {
            state: "verified",
            message: res.message,
            ticket: res.ticket,
            code: res.ticket.ticketCode,
            scannedAt: nowLabel,
          };
        } else {
          nextOutcome = {
            state: "checked_in",
            message: res.message,
            ticket: res.ticket,
            code: res.ticket.ticketCode,
            scannedAt: nowLabel,
          };
        }
        setOutcome(nextOutcome);
        setRecentScans((prev) => [nextOutcome, ...prev].slice(0, 6));
        setScanPaused(true);
        await onTicketValidated();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Ticket validation failed.";
        const invalidOutcome: ScanOutcome = {
          state: "invalid",
          message: msg,
          code: cleaned,
          scannedAt: nowLabel,
        };
        setOutcome(invalidOutcome);
        setRecentScans((prev) => [invalidOutcome, ...prev].slice(0, 6));
        setScanPaused(true);
      } finally {
        setValidating(false);
      }
    },
    [onTicketValidated, scanAction]
  );

  const startCamera = useCallback(
    async (mode: "environment" | "user") => {
      stopCamera();
      setCameraStatus("starting");
      setCameraError("");

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus("unavailable");
        setCameraError(
          "Camera streaming is unavailable in this browser context. Use image upload or manual ticket code entry below."
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraStatus("active");
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCameraStatus("denied");
          setCameraError(
            "Camera access was denied. Grant camera permission in your browser or use QR image upload / manual code entry."
          );
        } else {
          setCameraStatus("unavailable");
          setCameraError(
            "No active camera detected on this device. Use QR image upload or enter the ticket code manually."
          );
        }
      }
    },
    [stopCamera]
  );

  useEffect(() => {
    void startCamera(facingMode);
    return () => {
      stopCamera();
    };
  }, [facingMode, startCamera, stopCamera]);

  useEffect(() => {
    if (cameraStatus !== "active") return;

    let lastFrameTick = 0;
    const scanLoop = (timestamp: number) => {
      if (!scanPaused && !validating && timestamp - lastFrameTick >= 130) {
        lastFrameTick = timestamp;
        const video = videoRef.current;
        const canvas = canvasRef.current;

        if (
          video &&
          canvas &&
          video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: "attemptBoth",
            });
            if (decoded?.data) {
              const code = decoded.data.trim().toUpperCase();
              const now = Date.now();
              if (
                code &&
                (lastScanRef.current.code !== code || now - lastScanRef.current.time > 2500)
              ) {
                lastScanRef.current = { code, time: now };
                void processTicketCode(code);
              }
            }
          }
        }
      }
      rafRef.current = window.requestAnimationFrame(scanLoop);
    };

    rafRef.current = window.requestAnimationFrame(scanLoop);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraStatus, processTicketCode, scanPaused, validating]);

  async function handleImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const nowLabel = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    try {
      const bitmap = await createImageBitmap(file);
      const offscreen = document.createElement("canvas");
      offscreen.width = bitmap.width;
      offscreen.height = bitmap.height;
      const ctx = offscreen.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas context unavailable.");
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();

      const imageData = ctx.getImageData(0, 0, offscreen.width, offscreen.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: "attemptBoth",
      });

      if (!decoded?.data) {
        setOutcome({
          state: "invalid",
          code: "IMAGE UPLOAD",
          message: "No QR code detected in the uploaded image. Try a sharper ticket PNG.",
          scannedAt: nowLabel,
        });
        setScanPaused(true);
        return;
      }

      await processTicketCode(decoded.data);
    } catch {
      setOutcome({
        state: "invalid",
        code: "IMAGE UPLOAD",
        message: "Could not read the uploaded image file.",
        scannedAt: nowLabel,
      });
      setScanPaused(true);
    }
  }

  function handleManualSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!manualCode.trim()) return;
    void processTicketCode(manualCode);
  }

  function handleResumeScan() {
    setScanPaused(false);
    setOutcome(null);
    lastScanRef.current = { code: "", time: 0 };
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-modal-title"
    >
      <div className="my-auto w-full max-w-[780px] rounded-2xl border border-[#263044] bg-[#10141D] p-5 text-[#F1F5F9] sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[#1E2636] pb-3.5">
          <div>
            <p className="mb-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-[#F59E0B] uppercase">
              Gate Entry Verification
            </p>
            <h2
              id="qr-scanner-modal-title"
              className="m-0 flex items-center gap-2 font-display text-lg font-bold text-white"
            >
              <ScanLine className="h-4.5 w-4.5 text-[#F59E0B]" aria-hidden="true" />
              QR Ticket Scanner
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-[#232A3B] bg-[#080A0F] p-0.5">
              <button
                type="button"
                onClick={() => setScanAction("check_in")}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  scanAction === "check_in"
                    ? "bg-[#F59E0B] text-[#080A0F]"
                    : "text-[#94A3B8] hover:text-white"
                }`}
              >
                Auto check-in
              </button>
              <button
                type="button"
                onClick={() => setScanAction("verify")}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  scanAction === "verify"
                    ? "bg-[#F59E0B] text-[#080A0F]"
                    : "text-[#94A3B8] hover:text-white"
                }`}
              >
                Verify only
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              aria-label="Close QR scanner"
              className="rounded-lg border border-[#232A3B] bg-[#080A0F] p-1.5 text-[#94A3B8] transition hover:border-[#F59E0B] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          {/* Left: Live Camera Viewfinder + Controls */}
          <div className="flex flex-col gap-3">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#263044] bg-[#080A0F]">
              <video
                ref={videoRef}
                muted
                playsInline
                className={`h-full w-full object-cover ${
                  cameraStatus === "active" ? "opacity-100" : "opacity-0"
                }`}
              />
              <canvas ref={canvasRef} className="hidden" />

              {cameraStatus === "active" && (
                <div className="pointer-events-none absolute inset-0 grid place-items-center">
                  <div
                    className={`relative h-44 w-44 rounded-lg transition-colors duration-200 sm:h-48 sm:w-48 ${
                      outcome && outcome.state !== "invalid"
                        ? "shadow-[0_0_0_9999px_rgba(8,10,15,0.62)]"
                        : "shadow-[0_0_0_9999px_rgba(8,10,15,0.48)]"
                    }`}
                  >
                    <span
                      className={`absolute top-0 left-0 h-6 w-6 rounded-tl-md border-t-3 border-l-3 ${
                        outcome?.state === "checked_in" || outcome?.state === "verified"
                          ? "border-[#10B981]"
                          : "border-[#F59E0B]"
                      }`}
                    />
                    <span
                      className={`absolute top-0 right-0 h-6 w-6 rounded-tr-md border-t-3 border-r-3 ${
                        outcome?.state === "checked_in" || outcome?.state === "verified"
                          ? "border-[#10B981]"
                          : "border-[#F59E0B]"
                      }`}
                    />
                    <span
                      className={`absolute bottom-0 left-0 h-6 w-6 rounded-bl-md border-b-3 border-l-3 ${
                        outcome?.state === "checked_in" || outcome?.state === "verified"
                          ? "border-[#10B981]"
                          : "border-[#F59E0B]"
                      }`}
                    />
                    <span
                      className={`absolute right-0 bottom-0 h-6 w-6 rounded-br-md border-r-3 border-b-3 ${
                        outcome?.state === "checked_in" || outcome?.state === "verified"
                          ? "border-[#10B981]"
                          : "border-[#F59E0B]"
                      }`}
                    />
                  </div>
                </div>
              )}

              {cameraStatus !== "active" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                  {cameraStatus === "starting" ? (
                    <>
                      <Camera className="mb-2.5 h-8 w-8 text-[#F59E0B]" aria-hidden="true" />
                      <p className="m-0 text-xs font-semibold text-white">
                        Starting camera feed...
                      </p>
                    </>
                  ) : (
                    <>
                      <CameraOff className="mb-2.5 h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
                      <p className="m-0 max-w-xs text-xs leading-relaxed text-[#CBD5E1]">
                        {cameraError}
                      </p>
                      <button
                        type="button"
                        onClick={() => void startCamera(facingMode)}
                        className="mt-3 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#2A3347] bg-[#171C28] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:border-[#F59E0B]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Retry camera
                      </button>
                    </>
                  )}
                </div>
              )}

              {scanPaused && cameraStatus === "active" && (
                <div className="absolute inset-x-0 bottom-3 flex justify-center px-3">
                  <button
                    type="button"
                    onClick={handleResumeScan}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#F59E0B] px-4 py-1.5 text-xs font-bold text-[#080A0F] shadow-lg transition hover:bg-[#D97706]"
                  >
                    <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                    Scan next pass
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === "environment" ? "user" : "environment"))
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#263044] bg-[#171C28] px-3 py-1.5 text-[11px] font-semibold text-[#E2E8F0] transition hover:border-[#F59E0B]/60 hover:text-white"
              >
                <SwitchCamera className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                Switch camera ({facingMode === "environment" ? "Rear" : "Front"})
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
                aria-label="Upload QR ticket image to scan"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#263044] bg-[#171C28] px-3 py-1.5 text-[11px] font-semibold text-[#E2E8F0] transition hover:border-[#F59E0B]/60 hover:text-white"
              >
                <ImageUp className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                Scan QR image
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="flex gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Or enter ticket ID (e.g. CF26-E01-7A9C)"
                aria-label="Enter ticket code manually"
                className="min-h-[40px] flex-1 rounded-lg border border-[#263044] bg-[#080A0F] px-3 py-2 font-mono text-xs text-white uppercase outline-none transition placeholder:normal-case placeholder:font-sans focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
              />
              <button
                type="submit"
                disabled={validating || !manualCode.trim()}
                className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#080A0F] transition hover:bg-[#D97706] disabled:opacity-55 whitespace-nowrap"
              >
                {validating ? "Checking..." : "Validate"}
              </button>
            </form>
          </div>

          {/* Right: Validation Result & Scan Log */}
          <div className="flex flex-col gap-4">
            {outcome ? (
              <div
                role="status"
                className={`rounded-xl border p-4 ${
                  outcome.state === "checked_in" || outcome.state === "verified"
                    ? "border-[#10B981]/50 bg-[#10B981]/10"
                    : outcome.state === "already_checked_in"
                      ? "border-[#F59E0B]/50 bg-[#F59E0B]/10"
                      : "border-[#F87171]/50 bg-[#F87171]/10"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {outcome.state === "checked_in" || outcome.state === "verified" ? (
                      <CheckCircle2 className="h-5 w-5 text-[#10B981] shrink-0" aria-hidden="true" />
                    ) : outcome.state === "already_checked_in" ? (
                      <AlertTriangle className="h-5 w-5 text-[#F59E0B] shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-5 w-5 text-[#F87171] shrink-0" aria-hidden="true" />
                    )}
                    <span className="font-mono text-xs font-bold tracking-wider uppercase text-white">
                      {outcome.state === "checked_in"
                        ? "Valid · Checked In"
                        : outcome.state === "verified"
                          ? "Valid Pass"
                          : outcome.state === "already_checked_in"
                            ? "Already Checked In"
                            : "Invalid Pass"}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-[#94A3B8] tabular-nums">
                    {outcome.scannedAt}
                  </span>
                </div>

                <p className="mt-2 mb-0 text-xs leading-relaxed text-[#E2E8F0]">
                  {outcome.message}
                </p>

                {outcome.state !== "invalid" ? (
                  <div className="mt-3.5 space-y-1.5 border-t border-white/10 pt-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#94A3B8]">Ticket</span>
                      <span className="font-mono font-bold text-[#F59E0B]">
                        {outcome.ticket.ticketCode}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#94A3B8]">Attendee</span>
                      <span className="font-semibold text-white">
                        {outcome.ticket.attendeeName} (@{outcome.ticket.attendeeUsername})
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#94A3B8]">Event</span>
                      <span className="text-right font-semibold text-white">
                        {outcome.ticket.eventName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#94A3B8]">Slot &amp; Arena</span>
                      <span className="text-right text-[#CBD5E1] tabular-nums">
                        {formatDate(outcome.ticket.date)} · {outcome.ticket.startTime} ·{" "}
                        {outcome.ticket.venue}
                      </span>
                    </div>

                    {outcome.state === "verified" && (
                      <button
                        type="button"
                        disabled={validating}
                        onClick={() => void processTicketCode(outcome.ticket.ticketCode, "check_in")}
                        className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-bold text-[#080A0F] transition hover:bg-[#059669] disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Confirm gate check-in
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="mt-2.5 mb-0 font-mono text-[11px] text-[#FCA5A5]">
                    Scanned: {outcome.code}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#2A3347] bg-[#0B0E16] p-5 text-center">
                <ScanLine className="mx-auto mb-2 h-6 w-6 text-[#F59E0B]" aria-hidden="true" />
                <p className="m-0 text-xs font-semibold text-white">Ready to scan a ticket QR</p>
                <p className="mt-1 mb-0 text-[11px] leading-relaxed text-[#94A3B8]">
                  Hold an attendee’s QR ticket pass inside the frame, upload a ticket PNG, or enter
                  the pass ID manually.
                </p>
              </div>
            )}

            <div className="flex-1 rounded-xl border border-[#232A3B] bg-[#0B0E16] p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#94A3B8] uppercase">
                  Session Scan Log
                </span>
                <span className="font-mono text-[10px] text-[#64748B] tabular-nums">
                  {recentScans.length} scanned
                </span>
              </div>

              {recentScans.length > 0 ? (
                <ul className="m-0 grid list-none gap-2 p-0">
                  {recentScans.map((entry, idx) => (
                    <li
                      key={`${entry.code}-${entry.scannedAt}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#1E2636] bg-[#10141D] px-3 py-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <span className="block truncate font-mono font-semibold text-white">
                          {entry.code}
                        </span>
                        <span className="block truncate text-[10px] text-[#94A3B8]">
                          {entry.state === "invalid"
                            ? entry.message
                            : `${entry.ticket.attendeeName} · ${entry.ticket.eventName}`}
                        </span>
                      </div>
                      <span
                        className={`font-mono text-[10px] font-bold uppercase shrink-0 ${
                          entry.state === "checked_in" || entry.state === "verified"
                            ? "text-[#10B981]"
                            : entry.state === "already_checked_in"
                              ? "text-[#F59E0B]"
                              : "text-[#F87171]"
                        }`}
                      >
                        {entry.state === "checked_in"
                          ? "Checked in"
                          : entry.state === "verified"
                            ? "Valid"
                            : entry.state === "already_checked_in"
                              ? "Duplicate"
                              : "Invalid"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-0 py-4 text-center text-[11px] text-[#64748B]">
                  No tickets scanned in this session yet.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
