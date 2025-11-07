import { redirect } from "next/navigation";
import { getCurrentUser } from "~/lib/auth/session";
import { DashboardSidebar } from "~/components/dashboard/DashboardSidebar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const handleLogout = async () => {
    "use server";
    // Clear cookies and redirect
    redirect("/login");
  };

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Sidebar */}
      <DashboardSidebar user={user} handleLogout={handleLogout} />

      {/* Main content */}
      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  );
}
