import { NextRequest, NextResponse } from "next/server";
import { auth } from "~/server/auth";
import { db } from "~/server/db";
import { supabaseAdmin } from "~/lib/supabase/server";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const pdfId = params.id;

    // Get PDF record
    const pdf = await db.pDF.findFirst({
      where: {
        id: pdfId,
        companyId: session.user.companyId,
      },
    });

    if (!pdf) {
      return NextResponse.json({ error: "PDF not found" }, { status: 404 });
    }

    // Generate signed URL for PDF (valid for 1 hour)
    const { data, error } = await supabaseAdmin.storage
      .from("pdfs")
      .createSignedUrl(pdf.filePath, 3600); // 1 hour expiry

    if (error || !data) {
      console.error("Error generating signed URL:", error);
      return NextResponse.json(
        { error: "Failed to generate PDF URL" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      url: data.signedUrl,
      filename: pdf.filename,
      expiresIn: 3600,
    });
  } catch (error) {
    console.error("PDF API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

