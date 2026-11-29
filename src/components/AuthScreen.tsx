import { useState, type FormEvent } from "react";
import { api } from "../api";
import type { AuthUser } from "../types";

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
}

const DEMO_ACCOUNTS = [
  { label: "Admin", username: "admin", pass: "admin123" },
  { label: "Organizer", username: "organizer", pass: "organizer123" },
  { label: "Participant", username: "participant", pass: "participant123" },
  { label: "Volunteer", username: "volunteer", pass: "volunteer123" },
] as const;

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [submitting, setSubmitting] = useState(false);

  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [signupName, setSignupName] = useState("");
  const [signupUsername, setSignupUsername] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupRole, setSignupRole] = useState<"participant" | "organizer" | "volunteer">(
    "participant"
  );
  const [signupError, setSignupError] = useState("");

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError("");
    setSubmitting(true);
    try {
      const { user } = await api.login(loginUsername.trim(), loginPassword);
      onAuthenticated(user);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin(username: string, pass: string) {
    setLoginUsername(username);
    setLoginPassword(pass);
    setLoginError("");
    setSubmitting(true);
    try {
      const { user } = await api.login(username, pass);
      onAuthenticated(user);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignupSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSignupError("");
    setSubmitting(true);
    try {
      const { user } = await api.signup({
        name: signupName.trim(),
        username: signupUsername.trim(),
        password: signupPassword,
        role: signupRole,
      });
      onAuthenticated(user);
    } catch (err) {
      setSignupError(err instanceof Error ? err.message : "Account creation failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="orbital-grid-bg grid min-h-screen grid-cols-1 bg-[#080A0F] text-[#F1F5F9] lg:grid-cols-[1.1fr_0.9fr]">
      <section className="relative flex flex-col justify-between overflow-hidden border-b border-[#232A3B] px-[8%] py-12 lg:border-r lg:border-b-0 max-lg:min-h-[300px] max-lg:px-[7%] max-lg:py-8">
        <img
          src="/src/assets/images/hero_titanium_stage_1795930715539.jpg"
          alt="Cultural Fest 26 main stage arena"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080A0F] via-[#080A0F]/75 to-[#080A0F]/55" />

        <div className="relative z-10 inline-flex items-center gap-3">
          <span
            className="grid h-10 w-10 place-items-center rounded-lg border border-[#F59E0B]/40 bg-[#10141D]/90 font-display text-sm font-extrabold tracking-tight text-[#F59E0B]"
            aria-hidden="true"
          >
            CF
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-white">
            Cultural Fest 26
          </span>
        </div>

        <div className="relative z-10 my-auto max-w-[540px] py-16 max-lg:py-10">
          <p className="mb-3 font-mono text-[11px] font-semibold tracking-[0.18em] text-[#F59E0B] uppercase">
            Culture &amp; Tech Edition · Dec 04–06, 2026
          </p>
          <h1
            className="mb-5 font-display text-[clamp(2.5rem,4.8vw,4rem)] font-extrabold leading-[1.06] tracking-[-0.03em] text-white"
            style={{ textWrap: "balance" }}
          >
            Beyond the ordinary. One campus arena.
          </h1>
          <p className="max-w-[440px] text-[15px] leading-[1.7] text-[#CBD5E1]">
            Register across 12 technical and cultural challenges, generate instant QR entry passes,
            explore live schedules, and coordinate volunteer teams.
          </p>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-[#232A3B]/80 pt-5 text-xs text-[#94A3B8] max-lg:hidden">
          <span>12 Featured Events · Instant Ticket Generation · Volunteer Dispatch</span>
          <span className="font-mono text-[11px] text-[#F59E0B]">SEASON 2026</span>
        </div>
      </section>

      <section className="grid place-items-center px-[7%] py-12 max-lg:px-[6%] max-lg:py-10">
        <div className="w-full max-w-[430px] rounded-2xl border border-[#232A3B] bg-[#10141D] p-8">
          {mode === "login" ? (
            <form onSubmit={handleLoginSubmit}>
              <p className="mb-1.5 font-mono text-[10px] font-bold tracking-[0.18em] text-[#F59E0B] uppercase">
                Access Terminal
              </p>
              <h2 className="m-0 font-display text-[28px] font-bold tracking-[-0.02em] text-white">
                Sign in to your fest
              </h2>
              <p className="mt-1.5 mb-7 text-xs text-[#94A3B8]">
                Enter your campus credentials or pick a sample role below.
              </p>

              <label
                htmlFor="login-username"
                className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
              >
                Username
              </label>
              <input
                id="login-username"
                name="username"
                autoComplete="username"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
              />

              <label
                htmlFor="login-password"
                className="mt-4 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
              >
                Password
              </label>
              <input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
              />

              <button
                type="submit"
                disabled={submitting}
                className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#F59E0B] px-4 py-2.5 text-xs font-bold tracking-wide text-[#080A0F] transition hover:bg-[#D97706] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] disabled:opacity-60"
              >
                {submitting ? "Signing in..." : "Sign in"}
              </button>

              <p className="mt-2.5 min-h-[18px] text-xs font-medium text-[#F87171]" role="status">
                {loginError}
              </p>

              <div className="mt-4 border-t border-[#1E2636] pt-4">
                <p className="mb-2.5 text-[11px] font-medium text-[#94A3B8]">
                  Quick sample access
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDemoLogin(acc.username, acc.pass)}
                      className="min-h-[36px] rounded-lg border border-[#263044] bg-[#171C28] px-2.5 py-1.5 text-[11px] font-semibold text-[#E2E8F0] transition hover:border-[#F59E0B] hover:text-[#F59E0B] whitespace-nowrap"
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
              </div>

              <p className="mt-6 text-center text-xs text-[#94A3B8]">
                New to the fest?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setLoginError("");
                    setMode("signup");
                  }}
                  className="font-semibold text-[#F59E0B] hover:underline"
                >
                  Create an account
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleSignupSubmit}>
              <p className="mb-1.5 font-mono text-[10px] font-bold tracking-[0.18em] text-[#F59E0B] uppercase">
                Join Cultural Fest 26
              </p>
              <h2 className="m-0 font-display text-[28px] font-bold tracking-[-0.02em] text-white">
                Create your account
              </h2>
              <p className="mt-1.5 mb-7 text-xs text-[#94A3B8]">
                Sign up as an organizer, participant, or volunteer.
              </p>

              <label
                htmlFor="signup-name"
                className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
              >
                Full name
              </label>
              <input
                id="signup-name"
                name="name"
                autoComplete="name"
                required
                maxLength={80}
                value={signupName}
                onChange={(e) => setSignupName(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
              />

              <label
                htmlFor="signup-username"
                className="mt-4 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
              >
                Username
              </label>
              <input
                id="signup-username"
                name="username"
                autoComplete="username"
                required
                minLength={3}
                maxLength={30}
                value={signupUsername}
                onChange={(e) => setSignupUsername(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
              />

              <label
                htmlFor="signup-password"
                className="mt-4 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
              >
                Password
              </label>
              <input
                id="signup-password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={signupPassword}
                onChange={(e) => setSignupPassword(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
              />

              <label
                htmlFor="signup-role"
                className="mt-4 mb-1.5 block text-xs font-semibold text-[#CBD5E1]"
              >
                I am joining as
              </label>
              <select
                id="signup-role"
                name="role"
                required
                value={signupRole}
                onChange={(e) =>
                  setSignupRole(e.target.value as "participant" | "organizer" | "volunteer")
                }
                className="min-h-[44px] w-full rounded-lg border border-[#263044] bg-[#080A0F] px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-[#F59E0B] focus:ring-3 focus:ring-[#F59E0B]/15"
              >
                <option value="participant">Participant</option>
                <option value="organizer">Organizer</option>
                <option value="volunteer">Volunteer</option>
              </select>

              <button
                type="submit"
                disabled={submitting}
                className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#F59E0B] px-4 py-2.5 text-xs font-bold tracking-wide text-[#080A0F] transition hover:bg-[#D97706] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] disabled:opacity-60"
              >
                {submitting ? "Creating account..." : "Create account"}
              </button>

              <p className="mt-2.5 min-h-[18px] text-xs font-medium text-[#F87171]" role="status">
                {signupError}
              </p>

              <p className="mt-6 text-center text-xs text-[#94A3B8]">
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setSignupError("");
                    setMode("login");
                  }}
                  className="font-semibold text-[#F59E0B] hover:underline"
                >
                  Sign in
                </button>
              </p>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
