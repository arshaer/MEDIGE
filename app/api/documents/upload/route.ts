import { handleUpload } from "@vercel/blob/client";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => ({
        allowedContentTypes: ["application/pdf"],
        maximumSizeInBytes: 200 * 1024 * 1024,
        addRandomSuffix: true,
        tokenPayload: JSON.stringify({ scope: "medige-document", clientPayload, pathname }),
      }),
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("MEDIGE private document upload token failed", error);
    return NextResponse.json({ error: "Upload privato non disponibile." }, { status: 500 });
  }
}
