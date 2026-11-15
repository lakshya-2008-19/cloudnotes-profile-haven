import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Cloud, Eye, EyeOff, ShieldCheck, Swords, UserRound } from "lucide-react";
import fortressBg from "@/assets/fortress-bg.jpg";
import { loginAccount, registerAccount } from "@/lib/account-service";
import {
  applyAccountSession,
  applyGuestProfile,
  clearAuth,
  fetchAccount,
  getAuth,
  setAuth,
} from "@/lib/cloudnotes";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "CloudNotes — Enter the Citadel" },
      {
        name: "description",
        content:
          "Register or sign in to CloudNotes with a unique ID and password, or continue as a guest.",
      },
      { property: "og:title", content: "CloudNotes — Enter the Citadel" },
      {
        property: "og:description",
        content: "Gain entry to your citadel of knowledge. Sign in or continue as a guest.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap",
      },
    ],
  }),
  component: LoginPage,
});

type Tab = "signin" | "register";

function LoginPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("signin");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const registering = tab === "register";

  // Already sworn in? Head straight to the dashboard.
  useEffect(() => {
    let cancelled = false;
    async function checkSession() {
      // A live account session (token accepted by the API) takes priority over local flags.
      const account = await fetchAccount();
      if (cancelled) return;
      if (account) {
        applyAccountSession(account);
        void navigate({ to: "/", replace: true });
        return;
      }
      const auth = getAuth();
      if (auth?.mode === "account") clearAuth(); // flag left over from an expired session
      else if (auth) void navigate({ to: "/", replace: true });
    }
    void checkSession();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  function switchTab(next: Tab) {
    setTab(next);
    setError("");
    setConfirm("");
  }

  async function submit() {
    if (!loginId.trim() || !password) {
      setError("Enter your unique ID (or email) and your password.");
      return;
    }
    if (registering && password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (registering) await registerAccount(loginId, password);
      else await loginAccount(loginId, password);
      void navigate({ to: "/" });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  function continueAsGuest() {
    setAuth("guest");
    applyGuestProfile();
    void navigate({ to: "/" });
  }

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-fortress-night px-4 py-10"
      style={{
        backgroundImage: `linear-gradient(oklch(0.19 0.045 265 / 55%), oklch(0.15 0.04 265 / 80%)), url(${fortressBg})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      {/* torch glow accents */}
      <div className="pointer-events-none absolute left-[12%] top-[45%] h-40 w-40 rounded-full bg-orange-400/20 blur-3xl torch-glow" />
      <div className="pointer-events-none absolute right-[12%] top-[45%] h-40 w-40 rounded-full bg-orange-400/20 blur-3xl torch-glow" />

      <div className="parchment-card card-rise relative w-full max-w-md rounded-2xl px-8 pb-8 pt-10 fortress-scroll">
        {/* Crest */}
        <div className="relative mx-auto -mt-20 mb-2 flex h-24 w-24 items-center justify-center">
          <Swords className="absolute -left-3 h-16 w-16 -rotate-[20deg] text-fortress-steel" strokeWidth={1.5} />
          <Swords className="absolute -right-3 h-16 w-16 rotate-[20deg] -scale-x-100 text-fortress-steel" strokeWidth={1.5} />
          <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-fortress-gold bg-fortress-night shadow-lg">
            <Cloud className="h-8 w-8 text-fortress-mist" />
          </span>
        </div>

        <h1 className="text-center font-display text-3xl font-bold tracking-wide text-fortress-ink">
          CloudNotes
        </h1>
        <p className="mt-1 text-center font-display text-sm italic text-fortress-ink/80">
          Gain entry to your citadel of knowledge
        </p>

        <div className="mt-6 grid grid-cols-2 gap-1 rounded-lg border border-fortress-ink/25 bg-fortress-ink/5 p-1">
          {(
            [
              ["signin", "Sign In"],
              ["register", "Register"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchTab(id)}
              aria-pressed={tab === id}
              className={`rounded-md px-3 py-2 font-display text-sm font-bold uppercase tracking-wider transition-colors ${
                tab === id
                  ? "bg-fortress-steel text-white shadow"
                  : "text-fortress-ink/80 hover:bg-fortress-ink/10"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div>
            <label htmlFor="login-id" className="mb-1.5 block font-display text-sm font-semibold text-fortress-ink">
              {registering ? "Choose a Unique ID or Email" : "Unique ID or Email"}
            </label>
            <div className="blade-rule mb-1.5" />
            <input
              id="login-id"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={loginId}
              onChange={(e) => {
                setLoginId(e.target.value);
                setError("");
              }}
              placeholder="e.g. sir_lancelot or you@mail.com"
              className="fortress-input w-full rounded-md px-3 py-2.5 text-sm"
            />
            {registering && (
              <p className="mt-1 text-xs text-fortress-ink/70">
                3 to 60 characters: letters, numbers and . _ - @ + only. No one else can share it.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block font-display text-sm font-semibold text-fortress-ink">
              Password
            </label>
            <div className="blade-rule mb-1.5" />
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete={registering ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
                placeholder={registering ? "At least 8 characters" : "Your password"}
                className="fortress-input w-full rounded-md px-3 py-2.5 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fortress-ink/70 transition-colors hover:text-fortress-ink"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {registering && (
            <div>
              <label htmlFor="confirm-password" className="mb-1.5 block font-display text-sm font-semibold text-fortress-ink">
                Confirm Password
              </label>
              <div className="blade-rule mb-1.5" />
              <input
                id="confirm-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  setError("");
                }}
                placeholder="Type it once more"
                className="fortress-input w-full rounded-md px-3 py-2.5 text-sm"
              />
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-md border border-fortress-ink/30 bg-fortress-ink/10 px-3 py-2 text-center text-sm text-fortress-ink"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="group flex w-full items-center justify-center gap-2 rounded-lg border-2 border-fortress-gold bg-gradient-to-b from-fortress-steel to-oklch(0.35 0.08 258) px-4 py-3 font-display text-base font-bold uppercase tracking-widest text-white shadow-lg transition-transform hover:scale-[1.015] active:scale-[0.99] disabled:opacity-70 disabled:hover:scale-100"
          >
            <ShieldCheck className="h-5 w-5 text-fortress-gold transition-transform group-hover:scale-110" />
            {busy ? "One moment…" : registering ? "Create My Account" : "Enter the Fortress"}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-fortress-ink/25" />
          <span className="font-display text-xs font-bold uppercase tracking-widest text-fortress-ink/70">
            or
          </span>
          <span className="h-px flex-1 bg-fortress-ink/25" />
        </div>

        <button
          type="button"
          onClick={continueAsGuest}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 font-display text-sm font-semibold text-fortress-ink/80 transition-colors hover:bg-fortress-ink/10 hover:text-fortress-ink"
        >
          <UserRound className="h-4 w-4" />
          Continue as Guest
        </button>
      </div>
    </div>
  );
}
