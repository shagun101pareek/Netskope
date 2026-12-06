"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ErrorNote, Icon, Logo } from "@/components/ui";
import { api, writeToken } from "@/lib/client";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const login = mode === "login";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const session = await api<{ accessToken: string }>(`/api/v1/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      writeToken(session.accessToken);
      router.push("/app");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <section className="relative hidden overflow-hidden border-r border-line bg-base/60 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="grid-bg pointer-events-none absolute inset-0" />
        <Link href="/" className="relative flex items-center gap-2.5">
          <Logo />
          <span className="font-semibold tracking-tight">Netskope</span>
        </Link>
        <div className="relative max-w-md">
          <p className="text-3xl leading-tight font-semibold tracking-tight">
            Every request your page makes,
            <span className="text-signal"> sorted into the API that matters.</span>
          </p>
          <ul className="mt-8 space-y-3 text-sm text-soft">
            {[
              "Endpoint templates with latency percentiles",
              "Inferred request and response fields",
              "Observed-behaviour tests and scan diffs",
              "Telemetry, assets and preflights set aside",
            ].map((item) => (
              <li key={item} className="flex items-center gap-3">
                <span className="grid size-5 place-items-center rounded-full bg-signal/15 text-signal">
                  <Icon name="check" size={12} />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="mono relative text-xs text-faint">Credentials are redacted before anything is stored.</p>
      </section>

      <section className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm animate-rise">
          <Link href="/" className="mb-10 flex items-center gap-2.5 lg:hidden">
            <Logo />
            <span className="font-semibold tracking-tight">Netskope</span>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">{login ? "Welcome back" : "Create your account"}</h1>
          <p className="mt-2 text-sm text-muted">{login ? "Sign in to see your scans." : "Start mapping the APIs behind your site."}</p>
          <form className="mt-8 space-y-4" onSubmit={onSubmit}>
            <label className="block">
              <span className="text-xs font-medium text-soft">Email</span>
              <input
                className="field mt-1.5"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <label className="block">
              <span className="flex items-center justify-between text-xs font-medium text-soft">
                Password
                {!login ? <span className="font-normal text-faint">12+ characters</span> : null}
              </span>
              <input
                className="field mt-1.5"
                type="password"
                autoComplete={login ? "current-password" : "new-password"}
                minLength={12}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </label>
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            <button className="btn-primary w-full py-2.5" type="submit" disabled={pending}>
              {pending ? "Working…" : login ? "Sign in" : "Create account"}
              {!pending ? <Icon name="arrow" /> : null}
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-muted">
            {login ? "New here? " : "Already have an account? "}
            <Link className="font-medium text-signal hover:underline" href={login ? "/register" : "/login"}>
              {login ? "Create an account" : "Sign in"}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
