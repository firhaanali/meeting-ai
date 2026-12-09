import { Mark } from "@/components/mark";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm space-y-8">
        <div className="space-y-3">
          <Mark className="size-10" />
          <div className="space-y-1">
            <h1 className="text-2xl font-medium">Meeting AI</h1>
            <p className="text-[15px] text-fg2">Transkrip, rangkuman, dan action item dari rekaman meeting</p>
          </div>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
