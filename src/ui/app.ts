import { apiClient } from '../api/client';
import type { AuthMode, PostView, Snapshot, ToastTone } from '../types';
import { escapeHtml, formatCount } from './format';
import { icon } from './icons';
import {
  renderComments,
  renderComposerPreview,
  renderExploreBody,
  renderModal,
  renderPostCard,
  renderRail,
  renderShell,
  renderView,
} from './render';
import {
  createUiState,
  feedPosts,
  followerCount,
  followingCount,
  getPost,
  getUserById,
  isFollowing,
  isOwnProfile,
  postCount,
  profileUser,
  type UiState,
} from './state';
import { getTheme, themeIcon, themeLabel, toggleTheme } from './theme';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

export class App {
  private readonly root: HTMLElement;
  private readonly state: UiState;
  private readonly busy = new Set<string>();

  constructor(snapshot: Snapshot) {
    const root = document.querySelector<HTMLElement>('#app');
    if (!root) throw new Error('Elemento #app non trovato.');

    this.root = root;
    this.state = createUiState(snapshot);
    this.bindEvents();
  }

  mount(): void {
    this.paintShell();
  }

  /** Ricarica lo snapshot senza perdere la vista corrente. */
  async refresh(): Promise<void> {
    try {
      const previousMe = this.state.snapshot.me?.id ?? null;
      const snapshot = await apiClient.loadSnapshot();
      this.state.snapshot = snapshot;

      if (!snapshot.me) this.state.feedTab = 'all';

      if ((snapshot.me?.id ?? null) !== previousMe) this.paintShell();
      else this.paintContent();
    } catch {
      // Un refresh silenzioso non deve disturbare l'utente.
    }
  }

  notify(message: string, tone: ToastTone = 'success'): void {
    const container = document.querySelector<HTMLElement>('#toasts');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${tone}`;

    const toastIcon = tone === 'error' ? 'alert' : tone === 'info' ? 'sparkles' : 'check';
    toast.innerHTML = `${icon(toastIcon, 16)}<span></span>`;

    const label = toast.querySelector('span');
    if (label) label.textContent = message;

    container.append(toast);

    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 280);
    }, 2_800);
  }

  /* ---------------------------------------------------------------- */
  /* Rendering                                                         */
  /* ---------------------------------------------------------------- */

  private paintShell(): void {
    this.root.innerHTML = renderShell(this.state, getTheme());
    this.paintContent();
    this.paintModal(false);
  }

  private paintContent(): void {
    const view = this.root.querySelector<HTMLElement>('#view');
    if (view) view.innerHTML = renderView(this.state);

    this.paintRail();
    this.syncNav();
    this.syncThemeButtons();
    this.updateComposerState();
  }

  private paintRail(): void {
    const rail = this.root.querySelector<HTMLElement>('#rail');
    if (rail) rail.innerHTML = renderRail(this.state);
  }

  private paintModal(focus = true): void {
    const modalRoot = this.root.querySelector<HTMLElement>('#modal-root');
    if (!modalRoot) return;

    const html = renderModal(this.state);
    modalRoot.innerHTML = html;
    document.body.classList.toggle('modal-open', html.length > 0);

    if (!focus || !this.state.modal) return;

    window.requestAnimationFrame(() => {
      if (this.state.modal === 'auth') {
        const field = this.state.authMode === 'signup' ? 'username' : 'email';
        this.root.querySelector<HTMLInputElement>(`[data-auth-field="${field}"]`)?.focus();
      } else if (this.state.modal === 'edit-profile') {
        this.root.querySelector<HTMLTextAreaElement>('[data-draft="profile-bio"]')?.focus();
      }
    });
  }

  private syncNav(): void {
    this.root
      .querySelectorAll<HTMLElement>('.nav-item[data-view], .mobile-nav-item[data-view]')
      .forEach((element) => {
        const view = element.dataset.view;
        const active =
          this.state.view === view && (view !== 'profile' || isOwnProfile(this.state));

        element.classList.toggle('is-active', active);
        if (active) element.setAttribute('aria-current', 'page');
        else element.removeAttribute('aria-current');
      });
  }

  private syncThemeButtons(): void {
    const theme = getTheme();
    this.root.querySelectorAll<HTMLElement>('[data-action="toggle-theme"]').forEach((button) => {
      button.innerHTML = themeIcon(theme);
      button.setAttribute('aria-label', themeLabel(theme));
      button.setAttribute('title', themeLabel(theme));
    });
  }

  /* ---------------------------------------------------------------- */
  /* Eventi                                                            */
  /* ---------------------------------------------------------------- */

  private bindEvents(): void {
    this.root.addEventListener('click', (event) => this.handleClick(event));
    this.root.addEventListener('submit', (event) => void this.handleSubmit(event));
    this.root.addEventListener('input', (event) => this.handleInput(event));
    this.root.addEventListener('change', (event) => this.handleChange(event));
    this.root.addEventListener('keydown', (event) => this.handleKeydown(event));
  }

  private handleClick(event: MouseEvent): void {
    const target =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-action]')
        : null;

    if (!target) return;

    const action = target.dataset.action;
    if (!action || action === 'noop') return;

    switch (action) {
      case 'nav': {
        const view = target.dataset.view;
        if (view === 'home' || view === 'explore' || view === 'profile') this.navigate(view);
        break;
      }

      case 'profile': {
        const username = target.dataset.username;
        if (username) this.navigate('profile', username);
        break;
      }

      case 'open-auth':
        this.openAuth(target.dataset.mode === 'signup' ? 'signup' : 'login');
        break;

      case 'switch-auth':
        this.switchAuth(target.dataset.mode === 'signup' ? 'signup' : 'login');
        break;

      case 'open-account':
        this.openAccount();
        break;

      case 'toggle-theme':
        toggleTheme();
        this.syncThemeButtons();
        break;

      case 'feed-tab': {
        const tab = target.dataset.tab;
        if (tab !== 'all' && tab !== 'following') break;

        if (tab === 'following' && !this.state.snapshot.me) {
          this.openAuth('login');
          break;
        }

        this.state.feedTab = tab;
        this.paintContent();
        break;
      }

      case 'like': {
        const postId = Number(target.dataset.post);
        if (Number.isFinite(postId)) void this.toggleLike(postId);
        break;
      }

      case 'toggle-comments': {
        const postId = Number(target.dataset.post);
        if (Number.isFinite(postId)) this.toggleComments(postId);
        break;
      }

      case 'share': {
        const postId = Number(target.dataset.post);
        if (Number.isFinite(postId)) void this.sharePost(postId);
        break;
      }

      case 'follow': {
        const userId = Number(target.dataset.user);
        if (Number.isFinite(userId)) void this.toggleFollow(userId);
        break;
      }

      case 'delete-post': {
        const postId = Number(target.dataset.post);
        if (Number.isFinite(postId)) void this.deletePost(postId);
        break;
      }

      case 'focus-composer':
        this.focusComposer();
        break;

      case 'clear-composer-media':
        this.clearComposerMedia();
        break;

      case 'clear-search':
        this.state.search = '';
        {
          const input = this.root.querySelector<HTMLInputElement>('[data-search]');
          if (input) input.value = '';
        }
        this.updateSearchResults();
        this.root.querySelector<HTMLInputElement>('[data-search]')?.focus();
        break;

      case 'search-tag':
        this.searchTag(target.dataset.tag ?? '');
        break;

      case 'close-modal':
        this.closeModal();
        break;

      case 'edit-profile':
        this.openModal('edit-profile');
        break;

      case 'remove-avatar':
        this.clearAvatarDraft();
        this.state.avatarRemove = true;
        this.paintModal(false);
        break;

      case 'restore-avatar':
        this.clearAvatarDraft();
        this.state.avatarRemove = false;
        this.paintModal(false);
        break;

      case 'logout':
        void this.logout();
        break;

      default:
        break;
    }
  }

  private async handleSubmit(event: SubmitEvent): Promise<void> {
    if (!(event.target instanceof HTMLFormElement)) return;
    event.preventDefault();

    const form = event.target;
    const formType = form.dataset.form;

    if (formType === 'login') await this.submitLogin(form);
    else if (formType === 'signup') await this.submitSignup(form);
    else if (formType === 'post') await this.submitPost(form);
    else if (formType === 'comment') await this.submitComment(form);
    else if (formType === 'profile') await this.submitProfile(form);
  }

  private handleInput(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;

    if (target.matches('[data-search]')) {
      this.state.search = target.value;
      this.updateSearchResults();
      return;
    }

    const draftKey = target.dataset.draft;
    if (!draftKey) return;

    this.state.drafts.set(draftKey, target.value);

    if (draftKey === 'composer') this.updateComposerState();
    else if (draftKey === 'profile-bio') this.updateBioCounter();
  }

  private handleChange(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.dataset.file) return;

    const file = target.files?.[0] ?? null;
    target.value = '';

    if (!file) return;

    if (target.dataset.file === 'composer') this.setComposerFile(file);
    else if (target.dataset.file === 'avatar') this.setAvatarFile(file);
  }

  private handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.state.modal) {
      this.closeModal();
      return;
    }

    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      const target = event.target;
      if (target instanceof HTMLTextAreaElement) target.closest('form')?.requestSubmit();
    }
  }

  /* ---------------------------------------------------------------- */
  /* Navigazione e modali                                              */
  /* ---------------------------------------------------------------- */

  private navigate(view: 'home' | 'explore' | 'profile', username?: string): void {
    if (view === 'profile' && !username && !this.state.snapshot.me) {
      this.openAuth('login');
      return;
    }

    this.state.view = view;
    this.state.profileUsername =
      view === 'profile' ? (username ?? this.state.snapshot.me?.username ?? null) : null;

    if (this.state.modal) this.closeModal();

    this.paintContent();
    this.scrollToTop();
  }

  private openAuth(mode: AuthMode): void {
    this.state.authMode = mode;
    this.state.authError = null;
    this.state.authBusy = false;
    this.state.modal = 'auth';
    this.paintModal(true);
  }

  private openAccount(): void {
    if (!this.state.snapshot.me) {
      this.openAuth('login');
      return;
    }

    this.openModal('account');
  }

  private openModal(kind: 'auth' | 'account' | 'edit-profile'): void {
    if (kind !== 'auth' && !this.state.snapshot.me) {
      this.openAuth('login');
      return;
    }

    if (kind === 'edit-profile') {
      this.state.drafts.delete('profile-bio');
      this.clearAvatarDraft();
      this.state.avatarRemove = false;
    }

    this.state.modal = kind;
    this.state.authError = null;
    this.state.authBusy = false;
    this.paintModal(true);
  }

  private closeModal(): void {
    if (this.state.modal === 'edit-profile') {
      this.state.drafts.delete('profile-bio');
      this.clearAvatarDraft();
      this.state.avatarRemove = false;
    }

    this.state.modal = null;
    this.state.authError = null;
    this.state.authBusy = false;
    this.paintModal(false);
  }

  private switchAuth(mode: AuthMode): void {
    this.state.authMode = mode;
    this.state.authError = null;
    this.state.authBusy = false;
    this.paintModal(true);
  }

  /* ---------------------------------------------------------------- */
  /* Autenticazione                                                    */
  /* ---------------------------------------------------------------- */

  private async submitLogin(form: HTMLFormElement): Promise<void> {
    const data = new FormData(form);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');

    if (!email || !password) {
      this.setAuthError('Inserisci email e password.');
      return;
    }

    this.setAuthError(null);
    this.setAuthBusy(true);

    try {
      const snapshot = await apiClient.signIn(email, password);
      this.completeAuth(snapshot, `Bentornato, @${snapshot.me?.username ?? ''}`);
    } catch (error) {
      this.setAuthError(this.errorMessage(error, 'Accesso non riuscito.'));
    } finally {
      this.setAuthBusy(false);
    }
  }

  private async submitSignup(form: HTMLFormElement): Promise<void> {
    const data = new FormData(form);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');
    const username = String(data.get('username') ?? '').trim();

    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
      this.setAuthError('Lo username deve avere 3-20 caratteri: lettere, numeri e underscore.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.setAuthError('Inserisci un indirizzo email valido.');
      return;
    }

    if (password.length < 8) {
      this.setAuthError('La password deve avere almeno 8 caratteri.');
      return;
    }

    this.setAuthError(null);
    this.setAuthBusy(true);

    try {
      const snapshot = await apiClient.signUp(email, password, username);
      this.completeAuth(snapshot, `Benvenuto, @${snapshot.me?.username ?? username}`);
    } catch (error) {
      this.setAuthError(this.errorMessage(error, 'Registrazione non riuscita.'));
    } finally {
      this.setAuthBusy(false);
    }
  }

  private completeAuth(snapshot: Snapshot, message: string): void {
    this.state.snapshot = snapshot;
    this.state.modal = null;
    this.state.authError = null;
    this.state.authBusy = false;

    if (this.state.view === 'profile' && !this.state.profileUsername) {
      this.state.profileUsername = snapshot.me?.username ?? null;
    }

    this.paintShell();
    this.notify(message);
  }

  private setAuthBusy(busy: boolean): void {
    this.state.authBusy = busy;

    const button = this.root.querySelector<HTMLButtonElement>('[data-auth-submit]');
    if (!button) return;

    button.disabled = busy;
    button.innerHTML = busy
      ? 'Attendi…'
      : this.state.authMode === 'login'
        ? `Accedi ${icon('arrowRight', 15)}`
        : `Crea account ${icon('sparkles', 15)}`;
  }

  private setAuthError(message: string | null): void {
    this.state.authError = message;

    const box = this.root.querySelector<HTMLElement>('[data-auth-error]');
    if (!box) return;

    box.hidden = !message;
    box.innerHTML = message ? `${icon('alert', 15)} <span>${escapeHtml(message)}</span>` : '';
  }

  /* ---------------------------------------------------------------- */
  /* Post                                                              */
  /* ---------------------------------------------------------------- */

  private async submitPost(form: HTMLFormElement): Promise<void> {
    const me = this.state.snapshot.me;
    if (!me) {
      this.openAuth('login');
      return;
    }

    const textarea = form.querySelector<HTMLTextAreaElement>('[data-draft="composer"]');
    const content = textarea?.value.trim() ?? '';
    if (!textarea || !content) return;

    const button = form.querySelector<HTMLButtonElement>('[data-post-btn]');
    const previousMaxId = Math.max(0, ...this.state.snapshot.posts.map((post) => post.id));

    this.busy.add('post');
    if (button) {
      button.disabled = true;
      button.textContent = 'Pubblicazione…';
    }

    try {
      let mediaUrl: string | null = null;

      if (this.state.composerMedia) {
        if (button) button.textContent = 'Carico immagine…';
        mediaUrl = await apiClient.uploadFile(this.state.composerMedia.file);
        if (button) button.textContent = 'Pubblicazione…';
      }

      const snapshot = await apiClient.createPost(content, mediaUrl);
      this.state.snapshot = snapshot;
      this.state.drafts.delete('composer');
      this.clearComposerMedia();

      textarea.value = '';
      this.updateComposerState();

      const newPost =
        snapshot.posts.find((post) => post.id > previousMaxId) ??
        snapshot.posts.find((post) => post.user_id === me.id && post.content === content);

      if (newPost && this.state.view === 'home') {
        const feed = this.root.querySelector<HTMLElement>('[data-feed]');
        if (feed) {
          feed.querySelector('.empty-state')?.remove();
          feed.insertAdjacentHTML('afterbegin', renderPostCard(newPost, this.state, 0));
        }
      } else if (this.state.view === 'home') {
        this.paintContent();
      }

      this.patchPostCount(me.id);
      this.paintRail();
      this.notify('Post pubblicato');
    } catch (error) {
      this.reportError(error, 'Pubblicazione non riuscita.');
    } finally {
      this.busy.delete('post');
      if (form.isConnected) this.updateComposerState();
    }
  }

  private async toggleLike(postId: number): Promise<void> {
    const me = this.state.snapshot.me;
    if (!me) {
      this.openAuth('login');
      return;
    }

    const post = getPost(this.state, postId);
    if (!post || this.busy.has(`like:${postId}`)) return;

    this.busy.add(`like:${postId}`);

    const wasLiked = Boolean(post.liked);
    const previousCount = post.like_count;
    post.liked = wasLiked ? 0 : 1;
    post.like_count = Math.max(0, previousCount + (wasLiked ? -1 : 1));
    this.patchPostActions(post);
    this.pulseLikeButton(postId);

    try {
      const snapshot = await apiClient.toggleLike(postId);
      this.state.snapshot = snapshot;

      const updated = getPost(this.state, postId);
      if (updated) this.patchPostActions(updated);
    } catch (error) {
      post.liked = wasLiked ? 1 : 0;
      post.like_count = previousCount;
      this.patchPostActions(post);
      this.reportError(error, 'Azione non riuscita.');
    } finally {
      this.busy.delete(`like:${postId}`);
    }
  }

  private toggleComments(postId: number): void {
    const post = getPost(this.state, postId);
    const card = this.root.querySelector<HTMLElement>(`[data-post-id="${postId}"]`);
    if (!post || !card) return;

    if (this.state.commentsOpen.has(postId)) {
      this.state.commentsOpen.delete(postId);
      card.querySelector('.comments')?.remove();
    } else {
      this.state.commentsOpen.add(postId);
      card.insertAdjacentHTML('beforeend', renderComments(post, this.state));

      window.requestAnimationFrame(() => {
        card.querySelector<HTMLInputElement>(`[data-draft="comment:${postId}"]`)?.focus();
      });
    }

    this.patchPostActions(post);
  }

  private async submitComment(form: HTMLFormElement): Promise<void> {
    const me = this.state.snapshot.me;
    if (!me) {
      this.openAuth('login');
      return;
    }

    const postId = Number(form.dataset.post);
    const content = String(new FormData(form).get('content') ?? '').trim();
    if (!Number.isFinite(postId) || !content) return;

    const button = form.querySelector<HTMLButtonElement>('.comment-send');
    if (button) button.disabled = true;

    try {
      const snapshot = await apiClient.addComment(postId, content);
      this.state.snapshot = snapshot;
      this.state.drafts.delete(`comment:${postId}`);
      this.state.commentsOpen.add(postId);

      const post = getPost(this.state, postId);
      const card = this.root.querySelector<HTMLElement>(`[data-post-id="${postId}"]`);
      if (!post || !card) return;

      this.patchPostActions(post);

      const section = card.querySelector<HTMLElement>('.comments');
      if (section) section.outerHTML = renderComments(post, this.state);
      else card.insertAdjacentHTML('beforeend', renderComments(post, this.state));

      window.requestAnimationFrame(() => {
        card.querySelector<HTMLInputElement>(`[data-draft="comment:${postId}"]`)?.focus();
      });
    } catch (error) {
      this.reportError(error, 'Commento non riuscito.');
    } finally {
      if (button?.isConnected) button.disabled = false;
    }
  }

  private async deletePost(postId: number): Promise<void> {
    if (this.busy.has(`delete:${postId}`)) return;
    if (!window.confirm('Eliminare questo post? Like e commenti collegati verranno rimossi.')) {
      return;
    }

    this.busy.add(`delete:${postId}`);

    try {
      const snapshot = await apiClient.deletePost(postId);
      this.state.snapshot = snapshot;
      this.state.commentsOpen.delete(postId);

      this.root.querySelector<HTMLElement>(`[data-post-id="${postId}"]`)?.remove();
      this.patchPostCount(this.state.snapshot.me?.id ?? 0);
      this.paintRail();

      const profile = profileUser(this.state);
      const remaining =
        this.state.view === 'home'
          ? feedPosts(this.state)
          : this.state.view === 'profile' && profile
            ? this.state.snapshot.posts.filter((post) => post.user_id === profile.id)
            : this.state.snapshot.posts;

      if (!remaining.length) this.paintContent();
      this.notify('Post eliminato', 'info');
    } catch (error) {
      this.reportError(error, 'Eliminazione non riuscita.');
    } finally {
      this.busy.delete(`delete:${postId}`);
    }
  }

  private async sharePost(postId: number): Promise<void> {
    const post = getPost(this.state, postId);
    if (!post) return;

    const text = `“${post.content}”\n\n— @${post.username} su Nebula`;

    try {
      if (navigator.share) {
        await navigator.share({ title: 'Nebula', text });
      } else {
        await navigator.clipboard.writeText(text);
        this.notify('Post copiato negli appunti');
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.notify('Condivisione non riuscita', 'error');
    }
  }

  /* ---------------------------------------------------------------- */
  /* Follow                                                            */
  /* ---------------------------------------------------------------- */

  private async toggleFollow(userId: number): Promise<void> {
    const me = this.state.snapshot.me;
    if (!me) {
      this.openAuth('login');
      return;
    }

    if (userId === me.id || this.busy.has(`follow:${userId}`)) return;

    this.busy.add(`follow:${userId}`);

    const wasFollowing = isFollowing(this.state, me.id, userId);
    this.setFollowing(userId, !wasFollowing);
    this.patchFollowUi(userId);
    this.paintRail();

    try {
      const snapshot = await apiClient.toggleFollow(userId);
      this.state.snapshot = snapshot;
      this.patchFollowUi(userId);
      this.paintRail();

      const user = getUserById(this.state, userId);
      if (user) {
        this.notify(
          isFollowing(this.state, me.id, userId)
            ? `Ora segui @${user.username}`
            : `Non segui più @${user.username}`,
          'success',
        );
      }
    } catch (error) {
      this.setFollowing(userId, wasFollowing);
      this.patchFollowUi(userId);
      this.paintRail();
      this.reportError(error, 'Azione non riuscita.');
    } finally {
      this.busy.delete(`follow:${userId}`);
    }
  }

  private setFollowing(userId: number, following: boolean): void {
    const me = this.state.snapshot.me;
    if (!me) return;

    this.state.snapshot.follows = this.state.snapshot.follows.filter(
      (follow) => !(follow.follower_id === me.id && follow.followee_id === userId),
    );

    if (following) {
      this.state.snapshot.follows.push({
        follower_id: me.id,
        followee_id: userId,
        created_at: new Date().toISOString(),
      });
    }

    for (const post of this.state.snapshot.posts) {
      if (post.user_id === userId) post.is_following = following ? 1 : 0;
    }
  }

  private patchFollowUi(userId: number): void {
    const me = this.state.snapshot.me;
    if (!me) return;

    const following = isFollowing(this.state, me.id, userId);

    this.root
      .querySelectorAll<HTMLButtonElement>(`[data-action="follow"][data-user="${userId}"]`)
      .forEach((button) => {
        button.dataset.following = following ? '1' : '0';
        button.setAttribute('aria-pressed', String(following));
        button.setAttribute('title', following ? 'Smetti di seguire' : 'Segui questo profilo');
        button.classList.toggle('btn-primary', !following);
        button.classList.toggle('btn-ghost', following);
        button.innerHTML = `${icon(following ? 'check' : 'plus', 14)}<span>${following ? 'Segui già' : 'Segui'}</span>`;
      });

    this.root
      .querySelectorAll<HTMLElement>(`[data-follower-count="${userId}"]`)
      .forEach((element) => {
        element.textContent = formatCount(followerCount(this.state, userId));
      });

    this.root
      .querySelectorAll<HTMLElement>(`[data-following-count="${me.id}"]`)
      .forEach((element) => {
        element.textContent = formatCount(followingCount(this.state, me.id));
      });
  }

  /* ---------------------------------------------------------------- */
  /* Profilo                                                           */
  /* ---------------------------------------------------------------- */

  private async submitProfile(form: HTMLFormElement): Promise<void> {
    const me = this.state.snapshot.me;
    if (!me) {
      this.openAuth('login');
      return;
    }

    const data = new FormData(form);
    const bio = String(data.get('bio') ?? '').trim();

    if (bio.length > 160) {
      this.setProfileError('La bio non può superare i 160 caratteri.');
      return;
    }

    this.setProfileError(null);
    this.setProfileBusy(true);

    try {
      let avatarUrl = this.state.avatarRemove ? '' : me.avatar_url;

      if (this.state.avatarDraft) {
        avatarUrl = await apiClient.uploadFile(this.state.avatarDraft.file);
      }

      const snapshot = await apiClient.updateProfile(bio, avatarUrl);
      this.state.snapshot = snapshot;
      this.state.drafts.delete('profile-bio');
      this.clearAvatarDraft();
      this.state.avatarRemove = false;
      this.state.modal = null;

      this.paintShell();
      this.notify('Profilo aggiornato');
    } catch (error) {
      this.setProfileError(this.errorMessage(error, 'Aggiornamento profilo non riuscito.'));
    } finally {
      this.setProfileBusy(false);
    }
  }

  private setProfileBusy(busy: boolean): void {
    const button = this.root.querySelector<HTMLButtonElement>('[data-profile-submit]');
    if (!button) return;

    button.disabled = busy;
    button.innerHTML = busy ? 'Salvataggio…' : `${icon('check', 15)} Salva`;
  }

  private setProfileError(message: string | null): void {
    const box = this.root.querySelector<HTMLElement>('[data-profile-error]');
    if (!box) return;

    box.hidden = !message;
    box.textContent = message ?? '';
  }

  private updateBioCounter(): void {
    const textarea = this.root.querySelector<HTMLTextAreaElement>('[data-draft="profile-bio"]');
    const counter = this.root.querySelector<HTMLElement>('[data-bio-counter]');
    if (textarea && counter) counter.textContent = String(textarea.value.length);
  }

  /* ---------------------------------------------------------------- */
  /* Composer e media                                                  */
  /* ---------------------------------------------------------------- */

  private focusComposer(): void {
    if (!this.state.snapshot.me) {
      this.openAuth('login');
      return;
    }

    if (this.state.view !== 'home') {
      this.state.view = 'home';
      this.state.profileUsername = null;
      this.paintContent();
      this.scrollToTop();
    }

    window.requestAnimationFrame(() => {
      const textarea = this.root.querySelector<HTMLTextAreaElement>('[data-draft="composer"]');
      textarea?.focus();
      textarea?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  private updateComposerState(): void {
    const textarea = this.root.querySelector<HTMLTextAreaElement>('[data-draft="composer"]');
    if (!textarea) return;

    const counter = this.root.querySelector<HTMLElement>('[data-counter]');
    const button = this.root.querySelector<HTMLButtonElement>('[data-post-btn]');
    const posting = this.busy.has('post');

    if (counter) {
      counter.textContent = `${textarea.value.length}/280`;
      counter.classList.toggle('is-near', textarea.value.length > 250);
    }

    if (button) {
      button.disabled = posting || textarea.value.trim().length === 0;
      if (!posting) button.innerHTML = `Pubblica ${icon('sparkles', 16)}`;
    }

    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 220)}px`;
  }

  private setComposerFile(file: File): void {
    const error = this.imageError(file);
    if (error) {
      this.notify(error, 'error');
      return;
    }

    this.clearComposerMedia();
    this.state.composerMedia = { file, previewUrl: URL.createObjectURL(file) };
    this.updateComposerPreview();
  }

  private updateComposerPreview(): void {
    const preview = this.root.querySelector<HTMLElement>('[data-composer-preview]');
    if (!preview) return;

    preview.hidden = !this.state.composerMedia;
    preview.innerHTML = renderComposerPreview(this.state.composerMedia);
  }

  private clearComposerMedia(): void {
    if (this.state.composerMedia) URL.revokeObjectURL(this.state.composerMedia.previewUrl);
    this.state.composerMedia = null;
    this.updateComposerPreview();

    const input = this.root.querySelector<HTMLInputElement>('[data-file="composer"]');
    if (input) input.value = '';
  }

  private setAvatarFile(file: File): void {
    const error = this.imageError(file);
    if (error) {
      this.notify(error, 'error');
      return;
    }

    this.clearAvatarDraft();
    this.state.avatarDraft = { file, previewUrl: URL.createObjectURL(file) };
    this.state.avatarRemove = false;
    this.paintModal(false);
  }

  private clearAvatarDraft(): void {
    if (this.state.avatarDraft) URL.revokeObjectURL(this.state.avatarDraft.previewUrl);
    this.state.avatarDraft = null;
  }

  private imageError(file: File): string | null {
    if (!IMAGE_TYPES.includes(file.type)) {
      return 'Formato non supportato. Usa PNG, JPEG, WebP, GIF o AVIF.';
    }

    if (file.size > MAX_IMAGE_SIZE) {
      return 'Il file è troppo grande. Dimensione massima: 5 MB.';
    }

    return null;
  }

  /* ---------------------------------------------------------------- */
  /* Utilità                                                           */
  /* ---------------------------------------------------------------- */

  private updateSearchResults(): void {
    const results = this.root.querySelector<HTMLElement>('#search-results');
    if (!results) return;

    results.innerHTML = renderExploreBody(this.state);

    const clearButton = this.root.querySelector<HTMLElement>('[data-action="clear-search"]');
    if (clearButton) clearButton.hidden = this.state.search.length === 0;
  }

  private searchTag(tag: string): void {
    const clean = tag.trim();
    if (!clean) return;

    this.state.search = clean;
    this.state.view = 'explore';
    this.state.profileUsername = null;
    this.paintContent();
    this.scrollToTop();

    window.requestAnimationFrame(() => {
      this.root.querySelector<HTMLInputElement>('[data-search]')?.focus();
    });
  }

  private patchPostActions(post: PostView): void {
    const card = this.root.querySelector<HTMLElement>(`[data-post-id="${post.id}"]`);
    if (!card) return;

    const like = card.querySelector<HTMLButtonElement>('[data-action="like"]');
    if (like) {
      const liked = Boolean(post.liked);
      like.classList.toggle('is-liked', liked);
      like.setAttribute('aria-pressed', String(liked));
      like.setAttribute('aria-label', liked ? 'Togli mi piace' : 'Metti mi piace');
      like.innerHTML = `${icon(liked ? 'heartFilled' : 'heart', 20)}<span data-like-count>${formatCount(post.like_count)}</span>`;
    }

    const comments = card.querySelector<HTMLButtonElement>('[data-action="toggle-comments"]');
    if (comments) {
      const expanded = this.state.commentsOpen.has(post.id);
      comments.classList.toggle('is-active', expanded);
      comments.setAttribute('aria-expanded', String(expanded));
      const count = comments.querySelector<HTMLElement>('[data-comment-count]');
      if (count) count.textContent = formatCount(post.comment_count);
    }
  }

  private pulseLikeButton(postId: number): void {
    const button = this.root.querySelector<HTMLElement>(
      `[data-post-id="${postId}"] [data-action="like"]`,
    );
    if (!button) return;

    button.classList.remove('is-pulsing');
    // Forza il riavvio dell'animazione anche su click ravvicinati.
    void button.offsetWidth;
    button.classList.add('is-pulsing');
  }

  private patchPostCount(userId: number): void {
    if (!userId) return;

    this.root
      .querySelectorAll<HTMLElement>(`[data-post-count="${userId}"]`)
      .forEach((element) => {
        element.textContent = formatCount(postCount(this.state, userId));
      });
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof Error ? error.message : fallback;
  }

  private reportError(error: unknown, fallback: string): void {
    const message = this.errorMessage(error, fallback);

    if (/sessione scaduta/i.test(message)) {
      this.notify(message, 'error');
      void this.refreshAsGuest();
      return;
    }

    this.notify(message, 'error');

    if (/^Accedi/i.test(message)) this.openAuth('login');
  }

  private async refreshAsGuest(): Promise<void> {
    try {
      const snapshot = await apiClient.loadSnapshot();
      this.state.snapshot = snapshot;
      this.state.feedTab = 'all';
      this.paintShell();
    } catch {
      // Se anche la lettura pubblica fallisce, resta la UI corrente.
    }

    this.openAuth('login');
  }

  private async logout(): Promise<void> {
    try {
      await apiClient.signOut();
      const snapshot = await apiClient.loadSnapshot();

      this.state.snapshot = snapshot;
      this.state.view = 'home';
      this.state.profileUsername = null;
      this.state.feedTab = 'all';
      this.state.search = '';
      this.state.modal = null;
      this.state.commentsOpen.clear();
      this.state.drafts.clear();
      this.clearComposerMedia();
      this.clearAvatarDraft();
      this.state.avatarRemove = false;

      this.paintShell();
      this.notify('Sei uscito dal tuo account', 'info');
    } catch (error) {
      this.reportError(error, 'Logout non riuscito.');
    }
  }

  private scrollToTop(): void {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
}
