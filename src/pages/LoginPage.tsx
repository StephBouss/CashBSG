import { useLocation } from "react-router-dom";
import { LoginForm } from "@/components/auth/LoginForm";
import { SignupForm } from "@/components/auth/SignupForm";
import { GlassBackdrop } from "@/components/ui/GlassBackdrop";

export default function LoginPage() {
  const { pathname } = useLocation();
  const isSignup = pathname === "/signup";

  return (
    <div className="relative flex min-h-screen items-center justify-center p-6 overflow-hidden">
      <GlassBackdrop />
      <div className="relative z-10 w-full flex justify-center">
        {isSignup ? <SignupForm /> : <LoginForm />}
      </div>
    </div>
  );
}
