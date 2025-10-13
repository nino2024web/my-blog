import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { NextResponse } from "next/server";

const CONTENT_DIR = path.join(process.cwd(), "content");

type PostSummary = {
  slug: string;
  title: string;
  date: string | null;
  published: boolean;
};

export async function GET() {
  try {
    const entries = await fs.readdir(CONTENT_DIR, { withFileTypes: true });
    const posts: PostSummary[] = [];

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".mdx")) continue;
      const slug = entry.name.slice(0, -4);
      const filePath = path.join(CONTENT_DIR, entry.name);
      try {
        const raw = await fs.readFile(filePath, "utf-8");
        const { data } = matter(raw);
        const title =
          typeof data.title === "string" && data.title.trim().length > 0
            ? data.title.trim()
            : slug;
        const date =
          typeof data.date === "string" && data.date.trim().length > 0
            ? data.date.trim()
            : null;
        const published =
          typeof data.published === "boolean"
            ? data.published
            : data.published === "true";
        posts.push({ slug, title, date, published });
      } catch {
        posts.push({
          slug,
          title: slug,
          date: null,
          published: false,
        });
      }
    }

    posts.sort((a, b) => {
      if (a.date && b.date) {
        if (a.date === b.date) return a.slug.localeCompare(b.slug);
        return a.date > b.date ? -1 : 1;
      }
      if (a.date) return -1;
      if (b.date) return 1;
      return a.slug.localeCompare(b.slug);
    });

    return NextResponse.json({ posts });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to list content files";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
