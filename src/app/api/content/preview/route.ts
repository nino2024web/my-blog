import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import remarkGfm from "remark-gfm";
import { serialize } from "next-mdx-remote/serialize";
import { OWNER_SESSION_COOKIE, verifyOwnerSession } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(OWNER_SESSION_COOKIE)?.value ?? null;
    const isOwner = await verifyOwnerSession(token);
    if (!isOwner) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { body } = (await request.json().catch(() => ({}))) as {
      body?: string;
    };
    const source = typeof body === "string" ? body : "";
    if (!source.trim()) {
      return NextResponse.json({ mdx: null });
    }

    const mdx = await serialize(source, {
      mdxOptions: { remarkPlugins: [remarkGfm] },
    });
    return NextResponse.json({ mdx });
  } catch (error) {
    console.error("Preview render error", error);
    return NextResponse.json(
      { error: "Failed to render preview" },
      { status: 400 }
    );
  }
}
