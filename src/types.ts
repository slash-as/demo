/**
 * Tipi condivisi tra frontend e backend.
 * Le date sono stringhe ISO 8601: il parsing avviene solo nella UI.
 */

export interface User {
  id: number;
  username: string;
  email: string;
  bio: string;
  avatar_url: string;
  created_at: string;
}

export interface PostView {
  id: number;
  user_id: number;
  content: string;
  media_url: string | null;
  created_at: string;
  username: string;
  avatar_url: string;
  like_count: number;
  comment_count: number;
  liked: number;
  is_following: number;
}

export interface CommentView {
  id: number;
  post_id: number;
  user_id: number;
  content: string;
  created_at: string;
  username: string;
  avatar_url: string;
}

export interface Follow {
  follower_id: number;
  followee_id: number;
  created_at: string;
}

export interface DbStats {
  users: number;
  posts: number;
  comments: number;
  likes: number;
  follows: number;
}

export interface ServiceStatus {
  postgres: boolean;
  auth: boolean;
  storage: boolean;
  realtime: boolean;
}

/**
 * Lo snapshot è l'unica fonte di verità della UI: contiene tutto ciò che
 * serve per disegnare feed, profili e relazioni. Le mutazioni dell'API
 * restituiscono uno snapshot aggiornato, quindi non servono richieste extra.
 */
export interface Snapshot {
  me: User | null;
  users: User[];
  posts: PostView[];
  comments: CommentView[];
  follows: Follow[];
  stats: DbStats;
  revision: string;
  services: ServiceStatus;
}

export type View = 'home' | 'explore' | 'profile';
export type FeedTab = 'all' | 'following';
export type AuthMode = 'login' | 'signup';
export type ToastTone = 'success' | 'info' | 'error';
