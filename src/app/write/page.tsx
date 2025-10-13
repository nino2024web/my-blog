"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MDXRemote, type MDXRemoteSerializeResult } from "next-mdx-remote";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as MdxComponents from "@/components/mdx";

const DEFAULT_BODY = "# 見出し\n\n本文を書いてください。";
const todayISODate = () => new Date().toISOString().slice(0, 10);

const slugify = (s: string) => {
  const normalized = s.normalize("NFKC").trim().toLowerCase();
  const base = normalized
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

  const ascii = base.replace(/[^a-z0-9-]/g, "");
  if (ascii) return ascii;

  const fallbackPrefix = normalized.replace(/[^a-z0-9]/g, "").slice(0, 12);
  const safePrefix = fallbackPrefix || "post";
  return `${safePrefix}-${Date.now().toString(36)}`.slice(0, 80);
};

const PREVIEW_DEBOUNCE_MS = 300;

type MdxPreview = MDXRemoteSerializeResult<Record<string, unknown>>;

type PreviewResult = {
  mdx: MdxPreview | null;
  error: string | null;
  loading: boolean;
};

type PostSummary = {
  slug: string;
  title: string;
  date: string;
  published: boolean;
};

type PostDetail = {
  slug: string;
  content: string;
  meta: {
    title?: string;
    date?: string;
    description?: string;
    categories?: string[];
    tags?: string[];
    published?: boolean;
    bookUrl?: string;
  };
};

type DraftState = {
  title?: string;
  date?: string;
  categories?: unknown;
  description?: string;
  bookUrl?: string;
  customOptions?: unknown;
  published?: boolean;
  body?: string;
};

const CATEGORY_OPTIONS = [
  "書評",
  "テクノロジー",
  "プログラミング",
  "AI",
  "ウェブ開発",
  "モバイル",
  "デザイン",
  "UI/UX",
  "データサイエンス",
  "機械学習",
  "クラウド",
  "セキュリティ",
  "マーケティング",
  "プロダクトマネジメント",
  "働き方",
  "音楽",
  "TypeScript",
  "React",
  "Next.js",
  "Node.js",
  "GraphQL",
  "Docker",
  "Kubernetes",
  "DB",
  "Tailwind CSS",
  "Ruby",
  "Webpack",
  "pnpm",
  "Vite",
  "ESLint",
  "Prettier",
];

const toStringArray = (input: unknown): string[] =>
  Array.isArray(input)
    ? input.filter((value): value is string => typeof value === "string")
    : [];

const deriveCustomOptions = (selected: string[]) =>
  Array.from(
    new Set(
      selected.filter((category) => !CATEGORY_OPTIONS.includes(category))
    )
  );

function useDebouncedValue<T>(value: T, delay: number) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

function useMdxPreview(source: string): PreviewResult {
  const [state, setState] = useState<PreviewResult>({
    mdx: null,
    error: null,
    loading: false,
  });

  useEffect(() => {
    if (!source.trim()) {
      setState({ mdx: null, error: null, loading: false });
      return;
    }

    const controller = new AbortController();
    let active = true;
    setState((prev) => ({ ...prev, loading: true }));

    async function renderPreview() {
      try {
        const res = await fetch("/api/content/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: source }),
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as { mdx: MdxPreview | null };
        if (active) {
          setState({ mdx: data.mdx ?? null, error: null, loading: false });
        }
      } catch (error) {
        if (active && error instanceof Error && error.name === "AbortError") {
          return;
        }
        if (active) {
          setState({
            mdx: null,
            error: error instanceof Error ? error.message : String(error),
            loading: false,
          });
        }
      }
    }

    renderPreview();

    return () => {
      active = false;
      controller.abort();
    };
  }, [source]);

  return state;
}

export default function Write() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const slugParam = searchParams.get("slug");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => todayISODate());
  const [categories, setCategories] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [bookUrl, setBookUrl] = useState("");
  const [customOptions, setCustomOptions] = useState<string[]>([]);
  const [customCategoryInput, setCustomCategoryInput] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [published, setPublished] = useState(false);
  const [body, setBody] = useState(DEFAULT_BODY);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [originalSlug, setOriginalSlug] = useState<string | null>(null);
  const [loadingPost, setLoadingPost] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [postsForEdit, setPostsForEdit] = useState<PostSummary[]>([]);
  const [loadingPostsList, setLoadingPostsList] = useState(false);
  const [postsError, setPostsError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const debouncedBody = useDebouncedValue(body, PREVIEW_DEBOUNCE_MS);
  const preview = useMdxPreview(debouncedBody);
  const slug = originalSlug ?? slugify(title);
  const autosaveKey = originalSlug
    ? `write_autosave_${originalSlug}`
    : "write_autosave";

  const toggleCategory = (category: string) => {
    setCategories((prev) =>
      prev.includes(category)
        ? prev.filter((c) => c !== category)
        : [...prev, category]
    );
  };

  const addCustomCategory = () => {
    const value = customCategoryInput.trim();
    if (!value) {
      return;
    }
    const lower = value.toLowerCase();
    const baseMatch = CATEGORY_OPTIONS.find(
      (category) => category.toLowerCase() === lower
    );
    if (baseMatch) {
      setCategories((prev) =>
        prev.includes(baseMatch) ? prev : [...prev, baseMatch]
      );
      setCustomCategoryInput("");
      return;
    }
    const existingCustom = customOptions.find(
      (category) => category.toLowerCase() === lower
    );
    const nextCategory = existingCustom ?? value;
    if (!existingCustom) {
      setCustomOptions((prev) => [...prev, nextCategory]);
    }
    setCategories((prev) =>
      prev.includes(nextCategory) ? prev : [...prev, nextCategory]
    );
    setCustomCategoryInput("");
  };

  const sanitizedCategories = categories.map((category) =>
    category.replace(/"/g, '\\"')
  );
  const categoriesFrontMatter = sanitizedCategories
    .map((category) => `"${category}"`)
    .join(", ");
  const allCategoryOptions = [...CATEGORY_OPTIONS, ...customOptions];
  const categoryFilterLower = categoryFilter.trim().toLowerCase();
  const filteredCategoryOptions =
    categoryFilterLower.length === 0
      ? allCategoryOptions
      : allCategoryOptions.filter((category) =>
          category.toLowerCase().includes(categoryFilterLower)
        );

  useEffect(() => {
    let active = true;
    setLoadingPostsList(true);
    fetch("/api/content/list")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ posts: PostSummary[] }>;
      })
      .then((data) => {
        if (!active) return;
        setPostsForEdit(Array.isArray(data.posts) ? data.posts : []);
        setPostsError(null);
      })
      .catch((error) => {
        if (!active) return;
        setPostsError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (!active) return;
        setLoadingPostsList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const applyDraftState = useCallback(
    (draft: DraftState, opts: { forceToday?: boolean } = {}) => {
      setTitle(draft.title ?? "");
      const nextDate =
        opts.forceToday === true
          ? todayISODate()
          : typeof draft.date === "string"
          ? draft.date
          : todayISODate();
      setDate(nextDate);
      const draftCategories = toStringArray(draft.categories);
      setCategories(draftCategories);
      if (Array.isArray(draft.customOptions)) {
        setCustomOptions(toStringArray(draft.customOptions));
      } else {
        setCustomOptions(deriveCustomOptions(draftCategories));
      }
      setDescription(draft.description ?? "");
      setBookUrl(typeof draft.bookUrl === "string" ? draft.bookUrl : "");
      setPublished(!!draft.published);
      setBody(typeof draft.body === "string" ? draft.body : DEFAULT_BODY);
    },
    [],
  );

  const applyPostState = useCallback((post: PostDetail) => {
    setTitle(post.meta.title ?? "");
    setDate(
      typeof post.meta.date === "string" ? post.meta.date : todayISODate()
    );
    const postCategories = Array.isArray(post.meta.categories)
      ? toStringArray(post.meta.categories)
      : Array.isArray(post.meta.tags)
      ? toStringArray(post.meta.tags)
      : [];
    setCategories(postCategories);
    setCustomOptions(deriveCustomOptions(postCategories));
    setDescription(post.meta.description ?? "");
    setBookUrl(
      typeof post.meta.bookUrl === "string" ? post.meta.bookUrl : ""
    );
    setPublished(post.meta.published !== false);
    setBody(post.content || DEFAULT_BODY);
  }, []);

  useEffect(() => {
    const loadDraft = (key: string): DraftState | null => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        return JSON.parse(raw) as DraftState;
      } catch {
        return null;
      }
    };

    if (!slugParam) {
      const draft = loadDraft("write_autosave");
      if (draft) {
        applyDraftState(draft, { forceToday: true });
      } else {
        setTitle("");
        setDate(todayISODate());
        setCategories([]);
        setCustomOptions([]);
        setDescription("");
        setBookUrl("");
        setPublished(false);
        setBody(DEFAULT_BODY);
      }
      setOriginalSlug(null);
      setLoadError(null);
      setLoadingPost(false);
      setCustomCategoryInput("");
      setCategoryFilter("");
      return;
    }

    let active = true;
    setLoadingPost(true);
    setLoadError(null);

    const load = async () => {
      try {
        const res = await fetch(
          `/api/content/item?slug=${encodeURIComponent(slugParam)}`
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { post: PostDetail };
        if (!active) return;
        const post = data.post;
        setOriginalSlug(post.slug);
        const draft = loadDraft(`write_autosave_${post.slug}`);
        if (draft) {
          applyDraftState(draft);
        } else {
          applyPostState(post);
        }
        setCustomCategoryInput("");
        setCategoryFilter("");
      } catch (error) {
        if (!active) return;
        setLoadError(error instanceof Error ? error.message : String(error));
      } finally {
        if (active) {
          setLoadingPost(false);
        }
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [slugParam, applyDraftState, applyPostState]);

  useEffect(() => {
    localStorage.setItem(
      autosaveKey,
      JSON.stringify({
        title,
        date,
        categories,
        description,
        bookUrl,
        customOptions,
        published,
        body,
      })
    );
  }, [
    autosaveKey,
    title,
    date,
    categories,
    description,
    bookUrl,
    customOptions,
    published,
    body,
  ]);

  const safeTitle = (title || slug).replace(/"/g, '\\"');
  const safeDescription = description.replace(/"/g, '\\"');
  const safeBookUrl = bookUrl.trim().replace(/"/g, '\\"');
  const frontMatterLines = [
    `title: "${safeTitle}"`,
    `date: "${date}"`,
    `categories: [${categoriesFrontMatter}]`,
    `description: "${safeDescription}"`,
  ];
  if (safeBookUrl) {
    frontMatterLines.push(`bookUrl: "${safeBookUrl}"`);
  }
  frontMatterLines.push(`published: ${published}`);

  const mdx = `---
${frontMatterLines.join("\n")}
---

${body}
`;

  async function saveDraft() {
    if (!slug) {
      setMsg("タイトルを入力してください");
      return;
    }
    setSaving(true);
    setMsg("保存中…");
    const r = await fetch("/api/content/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, content: mdx }),
    });
    setSaving(false);
    setMsg(r.ok ? `下書き保存: content/${slug}.mdx` : `保存失敗 ${r.status}`);
  }

  async function publish() {
    if (!slug) {
      setMsg("タイトルを入力してください");
      return;
    }
    setMsg("公開処理中…");

    const r1 = await fetch("/api/content/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug,
        content: mdx.replace(/published:\s*false/, "published: true"),
      }),
    });
    if (!r1.ok) {
      setMsg(`保存失敗 ${r1.status}`);
      return;
    }
    const r2 = await fetch("/api/content/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug }),
    });
    if (!r2.ok) {
      let detail = "";
      try {
        const data = (await r2.json()) as {
          error?: string;
          stderr?: string;
          stdout?: string;
        };
        const parts = [data.error, data.stderr, data.stdout].filter(Boolean);
        if (parts.length > 0) {
          detail = parts.join(" / ");
        }
      } catch {}
      setMsg(`push失敗 ${r2.status}${detail ? `: ${detail}` : ""}`);
      return;
    }
    setMsg("公開完了（git push 済）");
    router.push(`/blog/${slug}`);
  }

  async function handlePasteOrDrop(file: File) {
    if (!file || !slug) {
      setMsg("タイトルを入力してください");
      return;
    }
    setMsg("画像アップロード中…");
    const fd = new FormData();
    fd.append("slug", slug);
    fd.append("file", file);
    const r = await fetch("/api/content/upload", { method: "POST", body: fd });
    if (!r.ok) {
      setMsg(`アップロード失敗 ${r.status}`);
      return;
    }
    const { url } = (await r.json()) as { url: string };

    const ta = textareaRef.current!;
    const insert = `\n\n![${file.name}](${url})\n\n`;
    const start = ta.selectionStart,
      end = ta.selectionEnd;
    const next = body.slice(0, start) + insert + body.slice(end);
    setBody(next);
    setMsg("画像を挿入しました");
  }

  return (
    <main className="mx-auto max-w-8xl p-6">
      <h1 className="text-2xl font-bold mb-4">記事を書く</h1>
      {originalSlug ? (
        <p className="mb-4 text-sm text-blue-600 dark:text-blue-400">
          編集中: content/{originalSlug}.mdx
        </p>
      ) : null}
      {loadingPost ? (
        <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">
          記事を読み込み中です…
        </p>
      ) : null}
      {loadError ? (
        <p className="mb-4 text-sm text-red-600">
          記事の読み込みに失敗しました: {loadError}
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-3">
          <input
            className="w-full border rounded p-2"
            placeholder="タイトル"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className="border rounded p-2"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <input
            className="w-full border rounded p-2"
            placeholder="説明（meta用）"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <input
            className="w-full border rounded p-2"
            placeholder="紹介した本のURL（例: https://...）"
            value={bookUrl}
            onChange={(e) => setBookUrl(e.target.value)}
          />
          <p className="text-xs text-gray-500">
            入力するとトップの「最近紹介した本」にこのURLが表示されます（任意）。
          </p>
          <p className="text-xs text-gray-500">
            タイトルから自動でファイル名が生成されます。
          </p>
          <p className="text-xs text-gray-500">
            ファイル名: {slug ? `content/${slug}.mdx` : "（未入力）"}
          </p>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
            />
            公開（published）
          </label>

          <div className="flex gap-2 text-sm">
            <button
              onClick={() => setBody((b) => b + "\n\n## 見出し\n")}
              className="px-2 py-1 rounded border"
            >
              H2
            </button>
            <button
              onClick={() => setBody((b) => b + "\n\n**強調**\n")}
              className="px-2 py-1 rounded border"
            >
              B
            </button>
            <button
              onClick={() => setBody((b) => b + "\n\n```ts\n// code\n```\n")}
              className="px-2 py-1 rounded border"
            >
              Code
            </button>
          </div>

          <textarea
            ref={textareaRef}
            className="h-80 w-full rounded border p-3 font-mono text-sm"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onPaste={async (e) => {
              const f = Array.from(e.clipboardData?.files ?? [])[0];
              if (f) {
                e.preventDefault();
                await handlePasteOrDrop(f);
              }
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={async (e) => {
              e.preventDefault();
              const f = Array.from(e.dataTransfer?.files ?? [])[0];
              if (f) await handlePasteOrDrop(f);
            }}
          />

          <div className="flex gap-2">
            <button
              disabled={saving}
              onClick={saveDraft}
              className="px-4 py-2 rounded bg-black text-white"
            >
              下書き保存
            </button>
            <button onClick={publish} className="px-4 py-2 rounded border">
              公開（git push）
            </button>
          </div>
          {msg && <p className="text-sm text-gray-600">{msg}</p>}
        </section>

        <section className="space-y-4 md:max-w-[640px] xl:max-w-[680px]">
          <h2 className="text-xl font-semibold">プレビュー</h2>
          <div className="md:flex md:items-start md:gap-6">
            <div className="prose max-w-none flex-1">
              {preview.error ? (
                <p className="text-sm text-red-600">
                  プレビューに失敗しました: {preview.error}
                </p>
              ) : preview.mdx ? (
                <MDXRemote
                  key={preview.mdx.compiledSource}
                  {...preview.mdx}
                  components={MdxComponents}
                />
              ) : (
                <p className="text-sm text-gray-500">
                  {preview.loading
                    ? "プレビューを生成しています…"
                    : "本文を入力するとプレビューが表示されます。"}
                </p>
              )}
            </div>
            <aside className="mt-6 rounded border border-dashed border-gray-300 p-4 text-sm text-gray-700 md:mt-0 md:w-48 lg:w-56 xl:w-150 dark:border-zinc-700 dark:text-gray-200">
              <div className="space-y-6 md:space-y-0 md:grid md:grid-cols-2 md:gap-4">
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold tracking-wide text-gray-500 dark:text-gray-400">
                    カテゴリー
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    クリックしてカテゴリーを選択・解除できます。
                  </p>
                  <div className="flex items-center">
                    <input
                      type="text"
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="w-full rounded border px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-800 dark:text-gray-100"
                      placeholder="カテゴリーを検索"
                      aria-label="カテゴリー検索"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto pr-1">
                    {filteredCategoryOptions.length === 0 ? (
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        該当するカテゴリーがありません。
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {filteredCategoryOptions.map((category) => {
                          const selected = categories.includes(category);
                          return (
                            <button
                              key={category}
                              type="button"
                              onClick={() => toggleCategory(category)}
                              aria-pressed={selected}
                              className={`rounded border px-2 py-1 text-xs transition focus:outline-none focus:ring-2 focus:ring-blue-400 dark:border-zinc-700 ${
                                selected
                                  ? "bg-black text-white dark:bg-white dark:text-black"
                                  : "bg-white text-gray-700 hover:bg-gray-100 dark:bg-zinc-800 dark:text-gray-100 dark:hover:bg-zinc-700"
                              }`}
                            >
                              {category}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div className="space-y-2 pt-2">
                    <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                      その他
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={customCategoryInput}
                        onChange={(e) => setCustomCategoryInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addCustomCategory();
                          }
                        }}
                        className="flex-1 rounded border px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-800 dark:text-gray-100"
                        placeholder="新しいタグ名"
                      />
                      <button
                        type="button"
                        onClick={addCustomCategory}
                        className="rounded border px-3 py-1 text-xs font-semibold text-gray-700 transition hover:bg-gray-200 dark:border-zinc-700 dark:text-gray-100 dark:hover:bg-zinc-700"
                      >
                        追加
                      </button>
                    </div>
                  </div>
                  <div className="text-xs text-gray-500 dark:text-gray-400">
                    {categories.length > 0
                      ? `選択中: ${categories.join("、")}`
                      : "未選択です。"}
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-semibold tracking-wide text-gray-500 dark:text-gray-400">
                    既存の記事
                  </h3>
                  {loadingPostsList ? (
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      読み込み中です…
                    </p>
                  ) : postsError ? (
                    <p className="text-xs text-red-600">
                      取得に失敗しました: {postsError}
                    </p>
                  ) : postsForEdit.length === 0 ? (
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      まだありません。
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {postsForEdit.map((post) => (
                        <li key={post.slug}>
                          <Link
                            href={`/write?slug=${encodeURIComponent(post.slug)}`}
                            className="block text-xs hover:underline"
                          >
                            {post.title || post.slug}
                          </Link>
                          <div className="text-[10px] text-gray-500 dark:text-gray-400">
                            {post.date}
                            {post.published ? "" : " / 下書き"}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {originalSlug ? (
                    <Link
                      href="/write"
                      className="inline-flex text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      新規作成に戻る
                    </Link>
                  ) : null}
                </div>
              </div>
            </aside>
          </div>
        </section>
      </div>
    </main>
  );
}
