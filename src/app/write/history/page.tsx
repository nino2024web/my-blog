import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import Link from "next/link";

const CONTENT_DIR = path.join(process.cwd(), "content");

type PostSummary = {
  slug: string;
  title: string;
  date: string | null;
  published: boolean;
};

async function loadPosts(): Promise<PostSummary[]> {
  const entries = await fs.readdir(CONTENT_DIR, { withFileTypes: true });
  const posts: PostSummary[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".mdx")) {
      continue;
    }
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
      posts.push({ slug, title: slug, date: null, published: false });
    }
  }

  posts.sort((a, b) => {
    if (a.date && b.date) {
      if (a.date === b.date) {
        return a.slug.localeCompare(b.slug);
      }
      return a.date > b.date ? -1 : 1;
    }
    if (a.date) return -1;
    if (b.date) return 1;
    return a.slug.localeCompare(b.slug);
  });

  return posts;
}

export default async function HistoryPage() {
  let posts: PostSummary[] = [];
  let error: string | null = null;

  try {
    posts = await loadPosts();
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="mb-4 text-2xl font-bold">過去の記事を編集</h1>
      <p className="mb-6 text-sm text-gray-600 dark:text-gray-300">
        編集したい記事を選ぶと「記事を書く」ページに移動します。
      </p>
      {error ? (
        <p className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300">
          記事一覧の取得に失敗しました: {error}
        </p>
      ) : posts.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          まだ記事がありません。
        </p>
      ) : (
        <ul className="space-y-3">
          {posts.map((post) => (
            <li
              key={post.slug}
              className="rounded border border-gray-200 p-3 transition hover:border-blue-300 hover:bg-blue-50 dark:border-zinc-700 dark:hover:border-blue-400 dark:hover:bg-zinc-800"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <span className="font-semibold text-gray-900 dark:text-gray-100">
                    {post.title}
                  </span>
                  <span className="ml-2 font-mono text-xs text-gray-500 dark:text-gray-400">
                    {post.slug}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-xs text-gray-500 dark:text-gray-400">
                  {post.date && <span>{post.date}</span>}
                  <span>{post.published ? "公開中" : "下書き"}</span>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                <Link
                  href={`/write?slug=${encodeURIComponent(post.slug)}`}
                  className="rounded border border-blue-200 px-3 py-1 font-semibold text-blue-600 transition hover:bg-blue-100 dark:border-blue-500/40 dark:text-blue-300 dark:hover:bg-blue-500/10"
                >
                  この下書きを開く
                </Link>
                <Link
                  href={`/blog/${post.slug}`}
                  className="flex items-center gap-1 text-gray-500 transition hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                >
                  公開ページを見る
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
