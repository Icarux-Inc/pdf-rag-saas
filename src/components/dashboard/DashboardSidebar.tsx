"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "~/components/ui/button";
import { FileText, Upload, LogOut } from "lucide-react";
import ConversationsList from "~/components/chat/ConversationsList";
import { useState, useEffect } from "react";

interface DashboardSidebarProps {
  user: {
    name?: string | null;
    email: string;
    company?: {
      name: string;
    } | null;
  };
  handleLogout: () => void;
}

export function DashboardSidebar({ user, handleLogout }: DashboardSidebarProps) {
  const pathname = usePathname();
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);

  // Load conversation selection from sessionStorage on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const stored = sessionStorage.getItem("selectedConversationId");
      if (stored) {
        setSelectedConversationId(stored);
      }
    }
  }, []);

  const handleSelectConversation = (id: string | null) => {
    setSelectedConversationId(id);
    if (typeof window !== "undefined") {
      if (id) {
        sessionStorage.setItem("selectedConversationId", id);
        // Navigate to chat page with conversation ID in URL
        window.location.href = `/dashboard/chat?id=${id}`;
      } else {
        sessionStorage.removeItem("selectedConversationId");
        // Navigate to chat page without ID
        window.location.href = "/dashboard/chat";
      }
    }
  };

  return (
    <aside className="w-64 border-r bg-white">
      <div className="flex h-screen flex-col">
        {/* Logo/Company */}
        <div className="border-b p-6">
          <h1 className="text-xl font-bold">PDF RAG SaaS</h1>
          {user.company?.name && (
            <p className="mt-1 text-sm text-gray-600">{user.company.name}</p>
          )}
        </div>

        {/* Navigation */}
        <nav className="space-y-1 p-4">
          <Link href="/dashboard">
            <Button
              variant={pathname === "/dashboard" ? "secondary" : "ghost"}
              className="w-full justify-start"
            >
              <FileText className="mr-2 h-4 w-4" />
              Dashboard
            </Button>
          </Link>
          <Link href="/dashboard/upload">
            <Button
              variant={pathname === "/dashboard/upload" ? "secondary" : "ghost"}
              className="w-full justify-start"
            >
              <Upload className="mr-2 h-4 w-4" />
              Upload PDFs
            </Button>
          </Link>
          <Link href="/dashboard/pdfs">
            <Button
              variant={pathname === "/dashboard/pdfs" ? "secondary" : "ghost"}
              className="w-full justify-start"
            >
              <FileText className="mr-2 h-4 w-4" />
              My PDFs
            </Button>
          </Link>
        </nav>

        {/* Conversations List (always visible) */}
        <div className="flex-shrink-0">
          <ConversationsList
            selectedConversationId={selectedConversationId}
            onSelectConversation={handleSelectConversation}
          />
        </div>

        {/* User info & logout */}
        <div className="mt-auto border-t p-4">
          <div className="mb-2 text-sm">
            <p className="font-medium">{user.name ?? user.email}</p>
            <p className="text-gray-600">{user.email}</p>
          </div>
          <form action={handleLogout}>
            <Button variant="outline" className="w-full" type="submit">
              <LogOut className="mr-2 h-4 w-4" />
              Logout
            </Button>
          </form>
        </div>
      </div>
    </aside>
  );
}

