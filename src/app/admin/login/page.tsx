import type { Metadata } from "next";
import { LoginForm } from "@/components/admin/LoginForm";

export const metadata: Metadata = { title: "sign in" };

export default function LoginPage() {
  return (
    <main className="adm-login">
      <div className="adm-login__glow" aria-hidden="true" />
      <div className="adm-login__card">
        <p className="adm-mark">
          ai<span>.</span>
        </p>
        <h1 className="adm-login__title">
          your routine,
          <br />
          <em>kept.</em>
        </h1>
        <p className="adm-muted">Private. One owner. Enter the password to continue.</p>
        <LoginForm />
      </div>
    </main>
  );
}
