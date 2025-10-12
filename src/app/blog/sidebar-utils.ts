import { Post } from "@/lib/mdx";

const getCategories = (post: Post) =>
  Array.isArray(post.meta?.categories)
    ? post.meta.categories
    : Array.isArray(post.meta?.tags)
    ? post.meta.tags
    : [];

export const isBook = (post: Post) =>
  Boolean(post.meta?.bookUrl?.trim()) ||
  post.meta?.type === "book" ||
  getCategories(post).includes("book");

export const toCategories = (posts: Post[]) => {
  const counts = new Map<string, number>();
  for (const post of posts) {
    const categories = getCategories(post);
    for (const category of categories)
      counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
};
