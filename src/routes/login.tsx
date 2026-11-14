import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Cloud,
  Eye,
  EyeOff,
  ShieldCheck,
  Swords,
  UserRound,
} from "lucide-react";
import fortressBg from "@/assets/fortress-bg.jpg";
import {
  applyAzureSession,
  applyGuestProfile,
  clearAuth,
  fetchAzurePrincipal,
  getAuth,
  hasProfile,
  saveProfile,
  setAuth,
} from "@/lib/cloudnotes";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "CloudNotes — Enter the Citadel" },
      {
        name: "description",
        content:
          "Sign in to CloudNotes to enter your citadel of study notes, or continue as a guest.",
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

function LoginPage() {
  const navigate = useNavigate();
  const [knightId, setKnightId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  // Already sworn in? Head straight to the dashboard.
  useEffect(() => {
    let cancelled = false;
    async function checkSession() {
      // A real Azure sign-in (cookie set by Static Web Apps) takes priority over local flags.
      const principal = await fetchAzurePrincipal();
      if (cancelled) return;
      if (principal) {
        applyAzureSession(principal);
        void navigate({ to: "/", replace: true });
        return;
      }
      const auth = getAuth();
      if (auth?.mode === "azure") clearAuth(); // flag left over from an expired Azure session
      else if (auth) void navigate({ to: "/", replace: true });
    }
    void checkSession();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  function enterFortress() {
    if (!knightId.trim() || !password.trim()) {
      setError("The gatekeeper needs both your ID and your access phrase.");
      return;
    }
    // Local-only mock sign-in: notes stay in this browser. Use the Azure button for synced notes.
    setAuth("local");
    // First-time knights get their entered ID as their display name.
    if (!hasProfile()) {
      saveProfile({ name: knightId.trim(), avatar: "", preset: "knight" });
    }
    void navigate({ to: "/" });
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

        <form
          className="mt-7 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            enterFortress();
          }}
        >
          <div>
            <label htmlFor="knight-id" className="mb-1.5 block font-display text-sm font-semibold text-fortress-ink">
              Knight ID or Guild Email
            </label>
            <div className="blade-rule mb-1.5" />
            <input
              id="knight-id"
              autoComplete="username"
              value={knightId}
              onChange={(e) => {
                setKnightId(e.target.value);
                setError("");
              }}
              placeholder="Enter your ID or guild email"
              className="fortress-input w-full rounded-md px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="access-phrase" className="mb-1.5 block font-display text-sm font-semibold text-fortress-ink">
              Access Phrase (Password)
            </label>
            <div className="blade-rule mb-1.5" />
            <div className="relative">
              <input
                id="access-phrase"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
                placeholder="Whisper your access phrase"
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

          <div className="flex items-center justify-between text-sm">
            <label className="flex cursor-pointer items-center gap-2 text-fortress-ink">
              <input
                type="checkbox"
                defaultChecked
                className="h-3.5 w-3.5 accent-[oklch(0.5_0.05_255)]"
              />
              Keep my shield active
            </label>
            <a href="#" className="font-medium text-fortress-steel underline-offset-2 hover:underline">
              Forgot Secret Key?
            </a>
          </div>

          {error && (
            <p className="rounded-md border border-fortress-ink/30 bg-fortress-ink/10 px-3 py-2 text-center text-sm text-fortress-ink">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="group flex w-full items-center justify-center gap-2 rounded-lg border-2 border-fortress-gold bg-gradient-to-b from-fortress-steel to-oklch(0.35 0.08 258) px-4 py-3 font-display text-base font-bold uppercase tracking-widest text-white shadow-lg transition-transform hover:scale-[1.015] active:scale-[0.99]"
          >
            <ShieldCheck className="h-5 w-5 text-fortress-gold transition-transform group-hover:scale-110" />
            Enter the Fortress
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-fortress-ink/25" />
          <span className="font-display text-xs font-bold uppercase tracking-widest text-fortress-ink/70">
            or
          </span>
          <span className="h-px flex-1 bg-fortress-ink/25" />
        </div>

        {/* Static Web Apps built-in sign-in. GitHub works for anyone with a free GitHub account;
            the preconfigured Microsoft provider only accepts work or school accounts. */}
        <a
          href="/.auth/login/github"
          className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-fortress-ink/40 bg-fortress-steel/20 px-4 py-2.5 font-display text-sm font-bold uppercase tracking-wider text-fortress-ink transition-colors hover:bg-fortress-steel/35"
        >
          <Cloud className="h-4.5 w-4.5 text-fortress-steel" />
          Sign in with GitHub
        </a>
        <a
          href="/.auth/login/aad"
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border-2 border-fortress-ink/40 bg-fortress-steel/20 px-4 py-2.5 font-display text-sm font-bold uppercase tracking-wider text-fortress-ink transition-colors hover:bg-fortress-steel/35"
        >
          <ShieldCheck className="h-4.5 w-4.5 text-fortress-steel" />
          Microsoft (work or school)
        </a>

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
