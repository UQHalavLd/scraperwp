import { Suspense } from "react";
import Dashboard from "@/components/Dashboard";
import LoginForm from "@/components/LoginForm";
import { isAuthenticated } from "@/lib/auth";

async function AuthGate() {
  const authed = await isAuthenticated();
  return authed ? <Dashboard /> : <LoginForm />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#09090b] flex items-center justify-center text-xs text-zinc-500 font-mono">
          Yükleniyor...
        </div>
      }
    >
      <AuthGate />
    </Suspense>
  );
}
