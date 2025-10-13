"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MDXRemote, type MDXRemoteSerializeResult } from "next-mdx-remote";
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
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const slugFromQuery = searchParams.get("slug")?.trim() ?? "";
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const debouncedBody = useDebouncedValue(body, PREVIEW_DEBOUNCE_MS);
  const preview = useMdxPreview(debouncedBody);
  const slug = slugify(title);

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
  const allCategoryOptions = Array.from(
    new Set([...CATEGORY_OPTIONS, ...customOptions]),
  );
  const categoryFilterLower = categoryFilter.trim().toLowerCase();
  const filteredCategoryOptions =
    categoryFilterLower.length === 0
      ? allCategoryOptions
      : allCategoryOptions.filter((category) =>
          category.toLowerCase().includes(categoryFilterLower)
        );


  useEffect(() => {
    const key = "write_autosave";
    const saved = localStorage.getItem(key);
    if (saved) {
      try {
        const j = JSON.parse(saved);
        setTitle(j.title ?? "");
        setDate(typeof j.date === "string" ? j.date : todayISODate());
        if (Array.isArray(j.categories)) {
          setCategories(
            j.categories.filter(
              (c: unknown): c is string => typeof c === "string"
            )
          );
        } else if (typeof j.tags === "string") {
          setCategories(
            j.tags
              .split(",")
              .map((t: string) => t.trim())
              .filter(Boolean)
          );
        }
        setDescription(j.description ?? "");
        setBookUrl(typeof j.bookUrl === "string" ? j.bookUrl : "");
        if (Array.isArray(j.customOptions)) {
          setCustomOptions(
            j.customOptions.filter(
              (c: unknown): c is string => typeof c === "string"
            )
          );
        }
        setPublished(!!j.published);
        setBody(typeof j.body === "string" ? j.body : DEFAULT_BODY);
        if (typeof j.editingSlug === "string" && j.editingSlug.trim()) {
          setEditingSlug(j.editingSlug.trim());
        }
      } catch {}
    }
  }, []);
  useEffect(() => {
    setDate(todayISODate());
  }, []);
  useEffect(() => {
    if (!slugFromQuery) return;
    if (slugFromQuery === editingSlug) return;

    let cancelled = false;
    setMsg(`"${slugFromQuery}" を読み込み中…`);

    async function fetchExisting(slugToLoad: string) {
      try {
        const res = await fetch(
          `/api/content/detail?slug=${encodeURIComponent(slugToLoad)}`,
        );
        if (!res.ok) {
          let detail = "";
          try {
            const data = (await res.json()) as { error?: string };
            if (typeof data.error === "string" && data.error) {
              detail = data.error;
            }
          } catch {}
          throw new Error(detail || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as {
          slug?: string;
          title?: string;
          date?: string;
          categories?: string[];
          description?: string;
          bookUrl?: string;
          published?: boolean;
          body?: string;
        };
        if (cancelled) return;

        const nextCategories = Array.isArray(data.categories)
          ? data.categories
              .map((category) =>
                typeof category === "string" ? category.trim() : "",
              )
              .filter(Boolean)
          : [];
        const customFromCategories = nextCategories.filter(
          (category) => !CATEGORY_OPTIONS.includes(category),
        );
        setCustomOptions((prev) => {
          if (customFromCategories.length === 0) return prev;
          const merged = new Set(prev);
          customFromCategories.forEach((category) => merged.add(category));
          return Array.from(merged);
        });

        setTitle(typeof data.title === "string" ? data.title : "");
        const resolvedSlug =
          typeof data.slug === "string" && data.slug ? data.slug : slugToLoad;
        setEditingSlug(resolvedSlug);
        setDate(
          typeof data.date === "string" && data.date.trim()
            ? data.date.trim()
            : todayISODate(),
        );
        setCategories(nextCategories);
        setDescription(
          typeof data.description === "string" ? data.description : "",
        );
        setBookUrl(typeof data.bookUrl === "string" ? data.bookUrl : "");
        setPublished(!!data.published);
        setBody(
          typeof data.body === "string" && data.body.length > 0
            ? data.body
            : DEFAULT_BODY,
        );
        setMsg(
          `"${typeof data.title === "string" && data.title ? data.title : slugToLoad}" を読み込みました`,
        );
      } catch (error) {
        if (cancelled) return;
        setMsg(
          `読み込みに失敗しました: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    void fetchExisting(slugFromQuery);

    return () => {
      cancelled = true;
    };
  }, [slugFromQuery, editingSlug]);
  useEffect(() => {
    const key = "write_autosave";
    localStorage.setItem(
      key,
      JSON.stringify({
        title,
        date,
        categories,
        description,
        bookUrl,
        customOptions,
        published,
        body,
        editingSlug,
      })
    );
  }, [
    title,
    date,
    categories,
    description,
    bookUrl,
    customOptions,
    published,
    body,
    editingSlug,
  ]);

  const targetSlug = (editingSlug || slug).trim();
  const safeTitle = (title || editingSlug || slug).replace(/"/g, '\\"');
  const safeDescription = description.replace(/"/g, '\\"');
  const safeBookUrl = bookUrl.trim().replace(/"/g, '\\"');
  const fileName = targetSlug ? `content/${targetSlug}.mdx` : "（未入力）";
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
    if (!targetSlug) {
      setMsg("タイトルを入力してください");
      return;
    }
    setSaving(true);
    setMsg("保存中…");
    const r = await fetch("/api/content/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: targetSlug, content: mdx }),
    });
    setSaving(false);
    setMsg(
      r.ok ? `下書き保存: content/${targetSlug}.mdx` : `保存失敗 ${r.status}`,
    );
  }

  async function publish() {
    if (!targetSlug) {
      setMsg("タイトルを入力してください");
      return;
    }
    setMsg("公開処理中…");

    const r1 = await fetch("/api/content/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: targetSlug,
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
      body: JSON.stringify({ slug: targetSlug }),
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
        detail = parts.join(" / ");
      } catch {}
      setMsg(
        `push失敗 ${r2.status}${detail ? `: ${detail}` : ""}`,
      );
      return;
    }
    setMsg("公開完了（git push 済）");
    router.push(`/blog/${targetSlug}`);
  }

  async function handlePasteOrDrop(file: File) {
    if (!file || !targetSlug) {
      setMsg("タイトルを入力してください");
      return;
    }
    setMsg("画像アップロード中…");
    const fd = new FormData();
    fd.append("slug", targetSlug);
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
    <main className="mx-auto max-w-6xl p-6">
      <h1 className="text-2xl font-bold mb-4">記事を書く</h1>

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
          <p className="text-xs text-gray-500">ファイル名: {fileName}</p>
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

        <section className="space-y-4">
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
            <aside className="mt-6 space-y-3 rounded border border-dashed border-gray-300 p-4 text-sm text-gray-700 md:mt-0 md:w-60 dark:border-zinc-700 dark:text-gray-200">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold tracking-wide text-gray-500 dark:text-gray-400">
                  カテゴリー
                </h3>
                <Link
                  href="/write/history"
                  title="過去の記事の一覧を開く"
                  className="text-[11px] font-semibold text-blue-600 transition hover:underline focus:outline-none focus:ring-2 focus:ring-blue-400 dark:text-blue-300"
                >
                  過去の記事を編集
                </Link>
              </div>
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
            </aside>
          </div>
        </section>
      </div>
    </main>
  );
}
