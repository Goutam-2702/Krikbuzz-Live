import { AuthForm } from '@/components/AuthForm';

export default function SignupPage() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-6xl items-center justify-center px-4 py-12 sm:px-6">
      <AuthForm mode="signup" />
    </div>
  );
}
