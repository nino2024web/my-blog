import { NextResponse } from "next/server";
import { getPost } from "@/lib/mdx";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const slug = searchParams.get("slug");
  if (!slug) {
    return new NextResponse("Missing slug", { status: 400 });
  }
  const post = await getPost(slug);
  if (!post) {
    return new NextResponse("Not Found", { status: 404 });
  }
  const categories = Array.isArray(post.meta.categories)
    ? post.meta.categories
    : Array.isArray(post.meta.tags)
    ? post.meta.tags
    : [];
  return NextResponse.json({
    post: {
      slug: post.slug,
      content: post.content,
      meta: {
        title: post.meta.title ?? "",
        date: typeof post.meta.date === "string" ? post.meta.date : "",
        description: post.meta.description ?? "",
        categories,
        published: post.meta.published !== false,
        bookUrl: post.meta.bookUrl ?? "",
      },
    },
  });
}
