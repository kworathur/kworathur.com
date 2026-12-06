import { getCollection, render } from 'astro:content';
import type { ImageMetadata } from 'astro';

type Content = Awaited<ReturnType<typeof render>>['Content'];

export interface Post {
  slug: string;
  title: string;
  /** ISO date (YYYY-MM-DD) */
  date: string;
  description: string;
  /** Estimated minutes to read the post. */
  readingMinutes: number;
  /** Cover image uploaded in the CMS, if any. */
  cover?: ImageMetadata;
  Content: Content;
}

export interface NowPage {
  updated: string;
  Content: Content;
}

function entrySlug(id: string): string {
  return id.replace(/\/index(\.md)?$/, '').replace(/\.md$/, '');
}

const WORDS_PER_MINUTE = 200;

/** Estimates reading time from markdown, ignoring code, math, images and URLs. */
export function readingMinutes(markdown = ''): number {
  const text = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\{\{<[\s\S]*?>\}\}/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ');
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

/** Published posts, newest first. Archived posts are left out. */
export async function getPosts(): Promise<Post[]> {
  const entries = await getCollection('blog', ({ data }) => !data.archived);
  const posts = await Promise.all(
    entries.map(async (entry) => {
      const { Content } = await render(entry);
      return {
        slug: entrySlug(entry.id),
        title: entry.data.title,
        date: entry.data.date,
        description: entry.data.description,
        readingMinutes: readingMinutes(entry.body),
        cover: entry.data.featuredImage,
        Content,
      };
    })
  );
  return posts.sort((a, b) => b.date.localeCompare(a.date));
}

export async function getNowPage(): Promise<NowPage> {
  const [entry] = await getCollection('now');
  const { Content } = await render(entry);
  return { updated: entry.data.updated, Content };
}

export function formatDate(
  iso: string,
  options: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }
): string {
  return new Date(iso).toLocaleDateString('en-US', {
    ...options,
    timeZone: 'UTC',
  });
}

/** Groups posts by year, newest year first. Keeps each group's post order. */
export function groupByYear(posts: Post[]): { year: string; posts: Post[] }[] {
  const groups = new Map<string, Post[]>();
  for (const post of posts) {
    const year = post.date.slice(0, 4);
    groups.set(year, [...(groups.get(year) ?? []), post]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([year, yearPosts]) => ({ year, posts: yearPosts }));
}
