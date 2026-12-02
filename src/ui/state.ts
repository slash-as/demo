import type {
  AuthMode,
  CommentView,
  FeedTab,
  PostView,
  Snapshot,
  User,
  View,
} from '../types';

export type ModalKind = 'auth' | 'account' | 'edit-profile';

export interface MediaDraft {
  file: File;
  previewUrl: string;
}

export interface UiState {
  view: View;
  snapshot: Snapshot;
  feedTab: FeedTab;
  profileUsername: string | null;
  search: string;
  commentsOpen: Set<number>;
  drafts: Map<string, string>;
  modal: ModalKind | null;
  authMode: AuthMode;
  authError: string | null;
  authBusy: boolean;
  composerMedia: MediaDraft | null;
  avatarDraft: MediaDraft | null;
  avatarRemove: boolean;
}

export function createUiState(snapshot: Snapshot): UiState {
  return {
    view: 'home',
    snapshot,
    feedTab: 'all',
    profileUsername: null,
    search: '',
    commentsOpen: new Set<number>(),
    drafts: new Map<string, string>(),
    modal: null,
    authMode: 'login',
    authError: null,
    authBusy: false,
    composerMedia: null,
    avatarDraft: null,
    avatarRemove: false,
  };
}

export function getUserById(state: UiState, userId: number): User | undefined {
  return state.snapshot.users.find((user) => user.id === userId);
}

export function getUserByUsername(state: UiState, username: string): User | undefined {
  return state.snapshot.users.find(
    (user) => user.username.toLowerCase() === username.toLowerCase(),
  );
}

export function getPost(state: UiState, postId: number): PostView | undefined {
  return state.snapshot.posts.find((post) => post.id === postId);
}

export function commentsForPost(state: UiState, postId: number): CommentView[] {
  return state.snapshot.comments.filter((comment) => comment.post_id === postId);
}

export function isFollowing(state: UiState, followerId: number, followeeId: number): boolean {
  return state.snapshot.follows.some(
    (follow) => follow.follower_id === followerId && follow.followee_id === followeeId,
  );
}

export function followerCount(state: UiState, userId: number): number {
  return state.snapshot.follows.filter((follow) => follow.followee_id === userId).length;
}

export function followingCount(state: UiState, userId: number): number {
  return state.snapshot.follows.filter((follow) => follow.follower_id === userId).length;
}

export function postCount(state: UiState, userId: number): number {
  return state.snapshot.posts.filter((post) => post.user_id === userId).length;
}

export function isOwnProfile(state: UiState): boolean {
  const me = state.snapshot.me;
  if (!me || state.view !== 'profile') return false;
  return (state.profileUsername ?? me.username).toLowerCase() === me.username.toLowerCase();
}

/** La tab "Seguiti" include i post delle persone seguite e i propri. */
export function feedPosts(state: UiState): PostView[] {
  if (state.feedTab === 'all') return state.snapshot.posts;

  const me = state.snapshot.me;
  if (!me) return [];

  const following = new Set(
    state.snapshot.follows
      .filter((follow) => follow.follower_id === me.id)
      .map((follow) => follow.followee_id),
  );
  following.add(me.id);

  return state.snapshot.posts.filter((post) => following.has(post.user_id));
}

export function suggestedUsers(state: UiState, limit = 4): User[] {
  const me = state.snapshot.me;

  return state.snapshot.users
    .filter((user) => user.id !== me?.id)
    .filter((user) => !me || !isFollowing(state, me.id, user.id))
    .sort(
      (a, b) =>
        followerCount(state, b.id) - followerCount(state, a.id) ||
        a.username.localeCompare(b.username),
    )
    .slice(0, limit);
}

export function trendingPosts(state: UiState, limit = 4): PostView[] {
  return [...state.snapshot.posts]
    .sort(
      (a, b) =>
        b.like_count - a.like_count ||
        b.comment_count - a.comment_count ||
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    )
    .slice(0, limit);
}

export interface TagCount {
  tag: string;
  count: number;
}

export function trendingTags(state: UiState, limit = 6): TagCount[] {
  const counts = new Map<string, TagCount>();

  for (const post of state.snapshot.posts) {
    for (const match of post.content.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
      const tag = match[1];
      const key = tag.toLowerCase();
      const current = counts.get(key);

      if (current) current.count += 1;
      else counts.set(key, { tag, count: 1 });
    }
  }

  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, limit);
}

export function profileUser(state: UiState): User | undefined {
  const me = state.snapshot.me;
  const username = state.profileUsername ?? me?.username;
  return username ? getUserByUsername(state, username) : undefined;
}
