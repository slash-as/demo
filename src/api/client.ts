import { createAuthClient } from '@neon/auth';
import type { Snapshot } from '../types';

/**
 * Client del backend Nebula (Neon Functions + Neon Auth).
 * Gli URL sono sovrascrivibili con le variabili VITE_* (vedi .env.example).
 */
const DEFAULT_API_BASE_URL =
  'https://br-frosty-feather-bht6iizc-api.compute.c-10.eu-central-1.aws.neon.tech';
const DEFAULT_AUTH_BASE_URL =
  'https://ep-sweet-pond-bh26q3q1.neonauth.c-10.eu-central-1.aws.neon.tech/neondb/auth';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL).replace(/\/+$/, '');
const AUTH_BASE_URL = (import.meta.env.VITE_NEON_AUTH_URL ?? DEFAULT_AUTH_BASE_URL).replace(/\/+$/, '');

const SESSION_STORAGE_KEY = 'nebula:session';

const authClient = createAuthClient(AUTH_BASE_URL);

// Il plugin JWT espone `/token` a runtime, ma il client vanilla non lo tipizza.
interface TokenAuthClient {
  token: () => Promise<{
    data: { token: string } | null;
    error: { message?: string } | null;
  }>;
}

const tokenClient = authClient as unknown as TokenAuthClient;

interface AuthErrorLike {
  code?: string;
  message?: string;
}

function authErrorMessage(error: unknown): string {
  const value = (error ?? {}) as AuthErrorLike;
  const code = String(value.code ?? '');
  const message = String(value.message ?? '');

  switch (code) {
    case 'USER_ALREADY_EXISTS':
    case 'EMAIL_ALREADY_EXISTS':
      return 'Esiste già un account con questa email. Prova ad accedere.';
    case 'INVALID_EMAIL':
      return 'Inserisci un indirizzo email valido.';
    case 'INVALID_EMAIL_OR_PASSWORD':
    case 'INVALID_PASSWORD':
    case 'INVALID_CREDENTIALS':
      return 'Email o password non corretti.';
    case 'USER_NOT_FOUND':
      return 'Nessun account trovato con questa email.';
    case 'PASSWORD_TOO_SHORT':
      return 'La password deve avere almeno 8 caratteri.';
    default:
      break;
  }

  if (message && !/invalid|failed|error/i.test(message)) return message;
  return 'Operazione non riuscita. Controlla i dati e riprova.';
}

/** Estrae la scadenza dal JWT senza dipendenze esterne. */
function jwtExpiry(token: string): number {
  try {
    const encoded = token.split('.')[1];
    if (!encoded) throw new Error('Token non valido');

    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { exp?: number };

    return typeof payload.exp === 'number'
      ? payload.exp * 1000 - 30_000
      : Date.now() + 10 * 60 * 1000;
  } catch {
    return Date.now() + 10 * 60 * 1000;
  }
}

export class NeonApiClient {
  private token: string | null = null;
  private tokenExpiresAt = 0;

  private hasSessionFlag(): boolean {
    return localStorage.getItem(SESSION_STORAGE_KEY) === '1';
  }

  private markSession(): void {
    localStorage.setItem(SESSION_STORAGE_KEY, '1');
  }

  private clearSession(): void {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    this.token = null;
    this.tokenExpiresAt = 0;
  }

  /** Recupera un JWT fresco dalla sessione Neon Auth del browser. */
  private async fetchToken(): Promise<string | null> {
    try {
      const { data, error } = await tokenClient.token();
      if (error || !data?.token) return null;

      this.token = data.token;
      this.tokenExpiresAt = jwtExpiry(data.token);
      return this.token;
    } catch {
      return null;
    }
  }

  private async getAuthToken(): Promise<string | null> {
    if (this.token && Date.now() < this.tokenExpiresAt) return this.token;
    if (!this.hasSessionFlag()) return null;
    return this.fetchToken();
  }

  private async requireToken(): Promise<string> {
    const token = await this.getAuthToken();
    if (!token) throw new Error('Accedi per continuare.');
    return token;
  }

  private async fetchOrThrow(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    try {
      return await fetch(input, init);
    } catch {
      throw new Error('Impossibile contattare il server. Controlla la connessione e riprova.');
    }
  }

  private async requestJson<T>(
    path: string,
    init: RequestInit,
    token: string | null,
  ): Promise<T> {
    const response = await this.fetchOrThrow(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers ?? {}),
      },
    });

    if (response.status === 401) {
      this.clearSession();
      throw new Error('Sessione scaduta. Accedi di nuovo.');
    }

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(payload?.error ?? `Richiesta non riuscita (${response.status}).`);
    }

    return (await response.json()) as T;
  }

  private async requestSnapshot(token: string | null): Promise<Snapshot | null> {
    const response = await this.fetchOrThrow(`${API_BASE_URL}/bootstrap`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      cache: 'no-store',
    });

    if (response.status === 401) return null;

    if (!response.ok) {
      throw new Error(`Impossibile caricare la timeline (${response.status}).`);
    }

    return (await response.json()) as Snapshot;
  }

  /**
   * Carica lo snapshot pubblico o quello dell'utente autenticato.
   * Funziona anche senza account: in quel caso `me` è `null`.
   */
  async loadSnapshot(): Promise<Snapshot> {
    const token = await this.getAuthToken();
    let snapshot = await this.requestSnapshot(token);

    if (!snapshot && token) {
      // Token scaduto o sessione revocata: riprova come visitatore.
      this.clearSession();
      snapshot = await this.requestSnapshot(null);
    }

    if (!snapshot) throw new Error('Impossibile caricare la timeline pubblica.');
    return snapshot;
  }

  private async finishAuth(snapshot: Snapshot, fallbackError: string): Promise<Snapshot> {
    if (!snapshot.me) {
      this.clearSession();
      throw new Error(fallbackError);
    }

    return snapshot;
  }

  async signIn(email: string, password: string): Promise<Snapshot> {
    try {
      const { error } = await authClient.signIn.email({ email, password });
      if (error) throw error;
    } catch (error) {
      throw new Error(authErrorMessage(error));
    }

    this.markSession();
    this.token = null;
    this.tokenExpiresAt = 0;

    return this.finishAuth(
      await this.loadSnapshot(),
      'Accesso riuscito, ma il profilo Nebula non è disponibile. Riprova.',
    );
  }

  async signUp(email: string, password: string, username: string): Promise<Snapshot> {
    try {
      const { error } = await authClient.signUp.email({ email, password, name: username });
      if (error) throw error;
    } catch (error) {
      throw new Error(authErrorMessage(error));
    }

    this.markSession();
    this.token = null;
    this.tokenExpiresAt = 0;

    return this.finishAuth(
      await this.loadSnapshot(),
      'Account creato, ma il profilo Nebula non è disponibile. Riprova ad accedere.',
    );
  }

  async signOut(): Promise<void> {
    try {
      await authClient.signOut();
    } catch {
      // La sessione locale va comunque ripulita.
    }
    this.clearSession();
  }

  async createPost(content: string, mediaUrl?: string | null): Promise<Snapshot> {
    const token = await this.requireToken();
    return this.requestJson<Snapshot>(
      '/posts',
      {
        method: 'POST',
        body: JSON.stringify({ content, mediaUrl: mediaUrl ?? null }),
      },
      token,
    );
  }

  async deletePost(postId: number): Promise<Snapshot> {
    const token = await this.requireToken();
    return this.requestJson<Snapshot>(`/posts/${postId}`, { method: 'DELETE' }, token);
  }

  async toggleLike(postId: number): Promise<Snapshot> {
    const token = await this.requireToken();
    return this.requestJson<Snapshot>(`/posts/${postId}/like`, { method: 'POST' }, token);
  }

  async addComment(postId: number, content: string): Promise<Snapshot> {
    const token = await this.requireToken();
    return this.requestJson<Snapshot>(
      `/posts/${postId}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ content }),
      },
      token,
    );
  }

  async toggleFollow(userId: number): Promise<Snapshot> {
    const token = await this.requireToken();
    return this.requestJson<Snapshot>(`/users/${userId}/follow`, { method: 'POST' }, token);
  }

  async updateProfile(bio: string, avatarUrl: string): Promise<Snapshot> {
    const token = await this.requireToken();
    return this.requestJson<Snapshot>(
      '/me',
      {
        method: 'PATCH',
        body: JSON.stringify({ bio, avatarUrl }),
      },
      token,
    );
  }

  async uploadFile(file: File): Promise<string> {
    const token = await this.requireToken();
    const maxSize = 5 * 1024 * 1024;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'];

    if (file.size > maxSize) {
      throw new Error('Il file è troppo grande. Dimensione massima: 5 MB.');
    }

    if (!allowedTypes.includes(file.type)) {
      throw new Error('Formato non supportato. Usa PNG, JPEG, WebP, GIF o AVIF.');
    }

    const formData = new FormData();
    formData.append('file', file);

    const response = await this.fetchOrThrow(`${API_BASE_URL}/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });

    if (response.status === 401) {
      this.clearSession();
      throw new Error('Sessione scaduta. Accedi di nuovo.');
    }

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(payload?.error ?? `Upload fallito (${response.status}).`);
    }

    const result = (await response.json()) as { url: string };
    return result.url;
  }
}

export const apiClient = new NeonApiClient();
