import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { NextRequest, NextResponse } from "next/server";

const CONTENT_DIR = path.join(process.cwd(), "content");

const validSlug = /^[a-z0-9][a-z0-9-]*$/;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const slug = searchParams.get("slug")?.trim();

  if (!slug) {
    return NextResponse.json({ error: "slug is required" }, { status: 400 });
  }
  if (!validSlug.test(slug)) {
    return NextResponse.json({ error: "invalid slug" }, { status: 400 });
  }

  const filePath = path.join(CONTENT_DIR, `${slug}.mdx`);
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    const { data, content } = matter(raw);
    const title =
      typeof data.title === "string" && data.title.trim().length > 0
        ? data.title.trim()
        : slug;
    const date =
      typeof data.date === "string" && data.date.trim().length > 0
        ? data.date.trim()
        : "";

    let categories: string[] = [];
    if (Array.isArray(data.categories)) {
      categories = data.categories
        .map((c) => (typeof c === "string" ? c.trim() : ""))
        .filter(Boolean);
    } else if (Array.isArray(data.tags)) {
      categories = data.tags
        .map((c) => (typeof c === "string" ? c.trim() : ""))
        .filter(Boolean);
    }

    const description =
      typeof data.description === "string" ? data.description : "";
    const bookUrl = typeof data.bookUrl === "string" ? data.bookUrl : "";
    const published =
      typeof data.published === "boolean"
        ? data.published
        : data.published === "true";

    return NextResponse.json({
      slug,
      title,
      date,
      categories,
      description,
      bookUrl,
      published,
      body: content,
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    const message =
      error instanceof Error ? error.message : "Failed to read content file";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
