"use client";
import { useEffect, useRef, useState } from "react";
import { MDXRemote, type MDXRemoteSerializeResult } from "next-mdx-remote";
import * as MdxComponents from "@/components/mdx";

const DEFAULT_BODY = "# 見出し\n\n本文を書いてください。";
const todayISODate = () => new Date().toISOString().slice(0, 10);

const slugify = (s: string) =>
  s
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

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
  "その他",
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
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => todayISODate());
  const [categories, setCategories] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [published, setPublished] = useState(false);
  const [body, setBody] = useState(DEFAULT_BODY);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const debouncedBody = useDebouncedValue(body, PREVIEW_DEBOUNCE_MS);
  const preview = useMdxPreview(debouncedBody);
  const slug = slugify(title);

  const toggleCategory = (category: string) => {
    setCategories((prev) =>
      prev.includes(category)
        ? prev.filter((c) => c !== category)
        : [...prev, category],
    );
  };

  const sanitizedCategories = categories.map((category) =>
    category.replace(/"/g, '\\"'),
  );
  const categoriesFrontMatter = sanitizedCategories
    .map((category) => `"${category}"`)
    .join(", ");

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
            j.categories.filter((c: unknown): c is string => typeof c === "string"),
          );
        } else if (typeof j.tags === "string") {
          setCategories(
            j.tags
              .split(",")
              .map((t: string) => t.trim())
              .filter(Boolean),
          );
        }
        setDescription(j.description ?? "");
        setPublished(!!j.published);
        setBody(typeof j.body === "string" ? j.body : DEFAULT_BODY);
      } catch {}
    }
  }, []);
  useEffect(() => {
    const key = "write_autosave";
    localStorage.setItem(
      key,
      JSON.stringify({ title, date, categories, description, published, body })
    );
  }, [title, date, categories, description, published, body]);

  const mdx = `---
title: "${(title || slug).replace(/"/g, '\\"')}"
date: "${date}"
categories: [${categoriesFrontMatter}]
description: "${description.replace(/"/g, '\\"')}"
published: ${published}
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
    setMsg(r2.ok ? "公開完了（git push 済）" : `push失敗 ${r2.status}`);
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
              <h3 className="text-xs font-semibold tracking-wide text-gray-500 dark:text-gray-400">
                カテゴリー
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                クリックしてカテゴリーを選択・解除できます。
              </p>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORY_OPTIONS.map((category) => {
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
