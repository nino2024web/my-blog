import { NextResponse } from "next/server";
import { listPosts } from "@/lib/mdx";

export async function GET() {
  const posts = await listPosts({ includeDrafts: true });
  return NextResponse.json({
    posts: posts.map((post) => ({
      slug: post.slug,
      title: post.meta.title ?? post.slug,
      date: typeof post.meta.date === "string" ? post.meta.date : "",
      published: post.meta.published !== false,
    })),
  });
}
