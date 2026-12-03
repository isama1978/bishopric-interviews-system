import Link from "next/link";
import { ROUTES } from "@/shared/constants/routes";
import { messages } from "@/shared/messages/messages.es";
import { AuthLayout } from "@/shared/ui/auth-layout";

export default function NotFoundPage() {
  return (
    <AuthLayout title={messages.auth.error.notFoundTitle}>
      <Link href={ROUTES.home} className="inline-block font-semibold">
        {messages.auth.error.backHome}
      </Link>
    </AuthLayout>
  );
}
