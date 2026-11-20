import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BookOpen, Eye, EyeOff, UserRound } from "lucide-react";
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
      { title: "CloudNotes — Sign in" },
      {
        name: "description",
        content:
          "Register or sign in to CloudNotes with a unique ID and password, or continue as a guest.",
      },
      { property: "og:title", content: "CloudNotes — Sign in" },
      {
        property: "og:description",
        content: "Your study notes, saved to your account and ready on every device.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap",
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
    <div className="login-paper relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="login-page card-rise relative w-full max-w-md rounded-2xl py-9 pl-14 pr-8">
        {/* Spiral binding + red margin line, like the first page of a notebook */}
        <span className="login-spiral" aria-hidden="true" />

        <div className="flex items-center justify-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md">
            <BookOpen className="h-6 w-6" />
          </span>
          <h1 className="login-hand text-5xl font-bold text-[var(--foreground)]">CloudNotes</h1>
        </div>
        <p className="mt-1 text-center text-sm font-medium text-[var(--muted-foreground)]">
          Your study notes, saved to your account.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-[var(--muted)] p-1">
          {(
            [
              ["signin", "Sign in"],
              ["register", "Register"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchTab(id)}
              aria-pressed={tab === id}
              className={`rounded-lg px-3 py-2 text-sm font-bold transition-colors ${
                tab === id
                  ? "bg-white text-blue-700 shadow"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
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
            <label htmlFor="login-id" className="mb-1 block text-sm font-bold text-[var(--foreground)]">
              {registering ? "Choose a Unique ID or Email" : "Unique ID or Email"}
            </label>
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
              className="login-input"
            />
            {registering && (
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                3 to 60 characters: letters, numbers and . _ - @ + only. No one else can share it.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-bold text-[var(--foreground)]">
              Password
            </label>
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
                className="login-input pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {registering && (
            <div>
              <label htmlFor="confirm-password" className="mb-1 block text-sm font-bold text-[var(--foreground)]">
                Confirm Password
              </label>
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
                className="login-input"
              />
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-center text-sm font-medium text-red-700"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-base font-bold text-white shadow-md transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-70"
          >
            <BookOpen className="h-5 w-5" />
            {busy ? "One moment…" : registering ? "Create my account" : "Open my notes"}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-[var(--border)]" />
          <span className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)]">
            or
          </span>
          <span className="h-px flex-1 bg-[var(--border)]" />
        </div>

        <button
          type="button"
          onClick={continueAsGuest}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--muted)]"
        >
          <UserRound className="h-4 w-4" />
          Continue as guest
        </button>
        <p className="mt-2 text-center text-xs text-[var(--muted-foreground)]">
          Guest notes stay on this device only.
        </p>
      </div>
    </div>
  );
}
