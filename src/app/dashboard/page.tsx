import { getCurrentUser } from "~/lib/auth/session";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { api } from "~/trpc/server";
import { FileText, HardDrive } from "lucide-react";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const stats = await api.pdf.getStats();

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold">
          Welcome back, {user?.name ?? "there"}!
        </h1>
        <p className="mt-2 text-gray-600">
          Manage your PDFs and ask questions about your documents
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total PDFs</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalPdfs}</div>
            <p className="text-xs text-muted-foreground">
              Documents uploaded to your account
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Storage Used</CardTitle>
            <HardDrive className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalStorageMB} MB</div>
            <p className="text-xs text-muted-foreground">
              Total storage across all PDFs
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick actions */}
      <div className="mt-8">
        <h2 className="mb-4 text-xl font-semibold">Quick Actions</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="cursor-pointer transition-shadow hover:shadow-lg">
            <a href="/dashboard/upload">
              <CardHeader>
                <CardTitle>Upload New PDF</CardTitle>
                <CardDescription>
                  Add documents to your knowledge base
                </CardDescription>
              </CardHeader>
            </a>
          </Card>
          <Card className="cursor-pointer transition-shadow hover:shadow-lg">
            <a href="/dashboard/chat">
              <CardHeader>
                <CardTitle>Ask Questions</CardTitle>
                <CardDescription>
                  Chat with your PDF documents using AI
                </CardDescription>
              </CardHeader>
            </a>
          </Card>
        </div>
      </div>
    </div>
  );
}
