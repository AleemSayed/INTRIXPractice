
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

type RouteContext = {
  params: Promise<{
    path?: string[];
  }>;
};

async function forwardRequest(
  request: Request,
  context: RouteContext,
  method: "GET" | "POST" | "DELETE"
) {
  try {
    // Verify the logged-in user
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to access your documents." },
        { status: 401 }
      );
    }

    // Get the verified access token
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      return NextResponse.json(
        { error: "Your login session has expired." },
        { status: 401 }
      );
    }

    // Derive the backend base URL from the existing Contact API URL
    const contactApiUrl = process.env.INTRIX_CONTACT_API_URL;

    if (!contactApiUrl) {
      return NextResponse.json(
        { error: "Contact service is not configured." },
        { status: 503 }
      );
    }

    const backendBaseUrl = contactApiUrl.replace(/\/api\/contact\/?$/, "");

    if (backendBaseUrl === contactApiUrl) {
      return NextResponse.json(
        { error: "The backend URL configuration is invalid." },
        { status: 500 }
      );
    }

    // Read and validate the requested document endpoint
    const { path = [] } = await context.params;

    const allowedPath =
      path.length === 0 ||
      (path.length === 1 && path[0] === "upload") ||
      (path.length === 1 && /^\d+$/.test(path[0])) ||
      (path.length === 2 &&
        /^\d+$/.test(path[0]) &&
        path[1] === "download");

    if (!allowedPath) {
      return NextResponse.json(
        { error: "Invalid document endpoint." },
        { status: 404 }
      );
    }

    if (method === "POST" && path.join("/") !== "upload") {
      return NextResponse.json(
        { error: "Invalid upload endpoint." },
        { status: 404 }
      );
    }

    if (method === "DELETE" &&
        (path.length !== 1 || !/^\d+$/.test(path[0]))) {
      return NextResponse.json(
        { error: "Invalid delete endpoint." },
        { status: 404 }
      );
    }

    if (method === "GET" &&
        path.length === 1 &&
        path[0] === "upload") {
      return NextResponse.json(
        { error: "Invalid document endpoint." },
        { status: 404 }
      );
    }

    const endpoint = path.length
      ? `/api/documents/${path.map(encodeURIComponent).join("/")}`
      : "/api/documents";

    const headers: HeadersInit = {
      Authorization: `Bearer ${session.access_token}`,
    };

    const options: RequestInit = {
      method,
      headers,
      cache: "no-store",
    };

    // Forward uploaded files without changing the multipart boundary
    if (method === "POST") {
      options.body = await request.formData();
    }

    const upstream = await fetch(
      `${backendBaseUrl}${endpoint}`,
      options
    );

    // Preserve the response content type and download filename
    const responseHeaders = new Headers();

    const contentType = upstream.headers.get("content-type");
    const contentDisposition = upstream.headers.get(
      "content-disposition"
    );

    if (contentType) {
      responseHeaders.set("Content-Type", contentType);
    }

    if (contentDisposition) {
      responseHeaders.set(
        "Content-Disposition",
        contentDisposition
      );
    }

    responseHeaders.set("Cache-Control", "private, no-store");

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });

  } catch (error) {
    console.error("Documents API error:", error);

    return NextResponse.json(
      { error: "Unable to process your document request." },
      { status: 500 }
    );
  }
}

export async function GET(request: Request, context: RouteContext) {
  return forwardRequest(request, context, "GET");
}

export async function POST(request: Request, context: RouteContext) {
  return forwardRequest(request, context, "POST");
}

export async function DELETE(request: Request, context: RouteContext) {
  return forwardRequest(request, context, "DELETE");
}
