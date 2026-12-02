import type { CommentView, PostView, User } from '../types';
import {
  avatar,
  displayName,
  escapeHtml,
  excerpt,
  formatCount,
  fullDate,
  greeting,
  monthYear,
  renderRichText,
  timeAgo,
} from './format';
import { icon, type IconName } from './icons';
import {
  commentsForPost,
  feedPosts,
  followerCount,
  followingCount,
  isFollowing,
  isOwnProfile,
  postCount,
  profileUser,
  suggestedUsers,
  trendingPosts,
  trendingTags,
  type MediaDraft,
  type TagCount,
  type UiState,
} from './state';
import { themeIcon, themeLabel, type Theme } from './theme';

/* ------------------------------------------------------------------ */
/* Shell                                                               */
/* ------------------------------------------------------------------ */

export function renderShell(state: UiState, theme: Theme): string {
  return `
    ${renderMobileTopbar(state, theme)}
    <div class="shell">
      ${renderSidebar(state, theme)}
      <main class="main">
        <div id="view" class="view"></div>
      </main>
      <aside id="rail" class="rail" aria-label="Scopri"></aside>
    </div>
    ${renderMobileNav(state)}
    <div id="modal-root"></div>
  `;
}

function renderSidebar(state: UiState, theme: Theme): string {
  const me = state.snapshot.me;
  const ownProfile = isOwnProfile(state);

  return `
    <aside class="sidebar">
      ${brandButton()}

      <nav class="side-nav" aria-label="Navigazione principale">
        ${navButton('home', 'Home', 'home', state.view === 'home')}
        ${navButton('explore', 'Esplora', 'compass', state.view === 'explore')}
        ${navButton('profile', 'Profilo', 'user', ownProfile)}
      </nav>

      <button class="btn btn-primary btn-block compose-cta" data-action="${me ? 'focus-composer' : 'open-auth'}">
        ${icon(me ? 'plus' : 'sparkles', 18)}
        ${me ? 'Crea' : 'Accedi per pubblicare'}
      </button>

      <div class="sidebar-spacer"></div>

      <div class="sidebar-foot">
        ${themeButton(theme)}
        ${me ? accountButton(me) : ''}
      </div>
    </aside>
  `;
}

function brandButton(small = false): string {
  return `
    <button class="brand ${small ? 'brand-sm' : ''}" data-action="nav" data-view="home" aria-label="Nebula, vai alla home">
      <span class="brand-mark"><img src="./favicon.svg" alt=""></span>
      <span class="brand-word">nebula<span class="brand-dot">.</span></span>
    </button>
  `;
}

function navButton(view: 'home' | 'explore' | 'profile', label: string, iconName: IconName, active: boolean): string {
  return `
    <button class="nav-item ${active ? 'is-active' : ''}" data-action="nav" data-view="${view}" ${active ? 'aria-current="page"' : ''}>
      ${icon(iconName, 22)}
      <span>${label}</span>
    </button>
  `;
}

function themeButton(theme: Theme): string {
  return `
    <button class="theme-toggle" data-action="toggle-theme" aria-label="${themeLabel(theme)}" title="${themeLabel(theme)}">
      ${themeIcon(theme)}
    </button>
  `;
}

function accountButton(me: User): string {
  return `
    <button class="account-button" data-action="open-account" aria-haspopup="dialog">
      ${avatar(me, 'sm')}
      <span class="account-button-text">
        <strong>${escapeHtml(displayName(me.username))}</strong>
        <span>@${escapeHtml(me.username)}</span>
      </span>
      ${icon('dots', 18)}
    </button>
  `;
}

function renderMobileTopbar(state: UiState, theme: Theme): string {
  const me = state.snapshot.me;

  return `
    <header class="mobile-topbar">
      ${brandButton(true)}
      <div class="mobile-topbar-actions">
        ${themeButton(theme)}
        ${
          me
            ? `<button class="mobile-account" data-action="open-account" aria-label="Apri il tuo account">${avatar(me, 'sm')}</button>`
            : `<button class="btn btn-primary btn-sm" data-action="open-auth">Accedi</button>`
        }
      </div>
    </header>
  `;
}

function renderMobileNav(state: UiState): string {
  const me = state.snapshot.me;
  const ownProfile = isOwnProfile(state);

  return `
    <nav class="mobile-nav" aria-label="Navigazione mobile">
      <button class="mobile-nav-item ${state.view === 'home' ? 'is-active' : ''}" data-action="nav" data-view="home">
        ${icon('home', 21)}<span>Home</span>
      </button>
      <button class="mobile-nav-item ${state.view === 'explore' ? 'is-active' : ''}" data-action="nav" data-view="explore">
        ${icon('compass', 21)}<span>Esplora</span>
      </button>
      <button class="mobile-nav-item mobile-nav-compose" data-action="${me ? 'focus-composer' : 'open-auth'}">
        <span class="mobile-compose-orb">${icon(me ? 'plus' : 'user', 21)}</span>
        <span>${me ? 'Crea' : 'Accedi'}</span>
      </button>
      ${
        me
          ? `<button class="mobile-nav-item ${ownProfile ? 'is-active' : ''}" data-action="nav" data-view="profile">
              ${icon('user', 21)}<span>Profilo</span>
            </button>`
          : `<button class="mobile-nav-item" data-action="open-auth" data-mode="signup">
              ${icon('sparkles', 21)}<span>Registrati</span>
            </button>`
      }
    </nav>
  `;
}

/* ------------------------------------------------------------------ */
/* Viste                                                               */
/* ------------------------------------------------------------------ */

export function renderView(state: UiState): string {
  if (state.view === 'explore') return renderExplore(state);
  if (state.view === 'profile') return renderProfile(state);
  return renderHome(state);
}

function renderHome(state: UiState): string {
  const me = state.snapshot.me;
  const posts = feedPosts(state);
  const eyebrow = me ? `${greeting()}, ${escapeHtml(displayName(me.username))}` : 'Benvenuto su Nebula';

  return `
    <header class="page-head">
      <div>
        <span class="eyebrow">${eyebrow}</span>
        <h1>${me ? 'La tua home' : 'Esplora la community'}</h1>
        <p>${me ? 'Scopri cosa stanno condividendo le persone che segui.' : 'La lettura è libera. Accedi per pubblicare, commentare e mettere like.'}</p>
      </div>
    </header>

    ${me ? renderComposer(state, me) : renderGuestComposer()}

    <div class="feed-toolbar">
      <div class="segmented" role="tablist" aria-label="Filtra la timeline">
        <button class="${state.feedTab === 'all' ? 'is-active' : ''}" data-action="feed-tab" data-tab="all" role="tab" aria-selected="${state.feedTab === 'all'}">Per te</button>
        <button class="${state.feedTab === 'following' ? 'is-active' : ''}" data-action="feed-tab" data-tab="following" role="tab" aria-selected="${state.feedTab === 'following'}">Seguiti</button>
      </div>
      <span class="muted">${posts.length === 1 ? '1 post' : `${posts.length} post`}</span>
    </div>

    <div class="feed" data-feed>
      ${
        posts.length
          ? posts.map((post, index) => renderPostCard(post, state, index)).join('')
          : renderEmptyState(
              'users',
              state.feedTab === 'following' ? 'La tua rete è ancora silenziosa' : 'Ancora nessun post',
              state.feedTab === 'following'
                ? 'Segui qualcuno o pubblica il primo post per riempire questa sezione.'
                : 'Quando qualcuno pubblica, lo vedrai qui. Intanto puoi scoprire nuove persone.',
              `<button class="btn btn-primary btn-sm" data-action="nav" data-view="explore">Scopri persone</button>`,
            )
      }
    </div>
  `;
}

function renderGuestComposer(): string {
  return `
    <div class="guest-composer">
      <span class="guest-composer-icon">${icon('sparkles', 22)}</span>
      <div class="guest-composer-text">
        <strong>Entra nella community</strong>
        <p>Con un account puoi pubblicare, commentare, mettere like e seguire altre persone.</p>
      </div>
      <div class="guest-composer-actions">
        <button class="btn btn-primary btn-sm" data-action="open-auth">Accedi</button>
        <button class="btn btn-ghost btn-sm" data-action="open-auth" data-mode="signup">Crea account</button>
      </div>
    </div>
  `;
}

function renderComposer(state: UiState, me: User): string {
  const draft = state.drafts.get('composer') ?? '';
  const media = state.composerMedia;
  const nearLimit = draft.length > 250;

  return `
    <form class="composer" data-form="post">
      ${avatar(me, 'md')}
      <div class="composer-main">
        <textarea
          class="composer-input"
          name="content"
          data-draft="composer"
          rows="2"
          maxlength="280"
          placeholder="Cosa vuoi condividere, ${escapeHtml(displayName(me.username))}?"
          aria-label="Scrivi un nuovo post"
        >${escapeHtml(draft)}</textarea>

        <div class="composer-preview" data-composer-preview ${media ? '' : 'hidden'}>
          ${renderComposerPreview(media)}
        </div>

        <div class="composer-actions">
          <div class="composer-tools">
            <label class="tool-btn" title="Aggiungi una foto">
              ${icon('image', 19)}
              <input class="sr-only" type="file" accept="image/*" data-file="composer">
            </label>
            <span class="char-counter ${nearLimit ? 'is-near' : ''}" data-counter>${draft.length}/280</span>
          </div>
          <button class="btn btn-primary btn-sm" type="submit" data-post-btn ${draft.trim() ? '' : 'disabled'}>
            Pubblica ${icon('sparkles', 16)}
          </button>
        </div>
      </div>
    </form>
  `;
}

export function renderComposerPreview(media: MediaDraft | null): string {
  if (!media) return '';

  return `
    <img src="${escapeHtml(media.previewUrl)}" alt="Anteprima immagine selezionata">
    <div class="composer-preview-info">
      <span>${escapeHtml(media.file.name)}</span>
      <button type="button" class="icon-btn icon-btn-sm" data-action="clear-composer-media" aria-label="Rimuovi immagine">${icon('x', 15)}</button>
    </div>
  `;
}

/* ------------------------------------------------------------------ */
/* Post e commenti                                                     */
/* ------------------------------------------------------------------ */

export function renderPostCard(post: PostView, state: UiState, index = 0): string {
  const me = state.snapshot.me;
  const mine = me?.id === post.user_id;
  const expanded = state.commentsOpen.has(post.id);
  const media = post.media_url
    ? `<div class="post-media"><img src="${escapeHtml(post.media_url)}" alt="Immagine del post di @${escapeHtml(post.username)}" loading="lazy" decoding="async"></div>`
    : '';

  return `
    <article class="post-card" data-post-id="${post.id}" style="--i:${Math.min(index, 8)}">
      <header class="post-head">
        <button class="avatar-button" data-action="profile" data-username="${escapeHtml(post.username)}" aria-label="Apri il profilo di @${escapeHtml(post.username)}">
          ${avatar(post, 'md')}
        </button>
        <div class="post-by">
          <button class="post-author" data-action="profile" data-username="${escapeHtml(post.username)}">@${escapeHtml(post.username)}</button>
          <span class="post-sub">
            <span title="${escapeHtml(fullDate(post.created_at))}">${timeAgo(post.created_at)}</span>
            <span class="dot-sep">·</span>
            <span class="post-visibility">${icon('globe', 12)} pubblico</span>
          </span>
        </div>
        ${
          mine
            ? `<button class="icon-btn post-delete" data-action="delete-post" data-post="${post.id}" aria-label="Elimina post" title="Elimina post">${icon('trash', 17)}</button>`
            : ''
        }
      </header>

      <div class="post-content">
        <p class="post-text">${renderRichText(post.content)}</p>
        ${media}
      </div>

      <footer class="post-actions">
        <button class="post-action ${post.liked ? 'is-liked' : ''}" data-action="like" data-post="${post.id}" aria-pressed="${Boolean(post.liked)}" aria-label="${post.liked ? 'Togli mi piace' : 'Metti mi piace'}">
          ${icon(post.liked ? 'heartFilled' : 'heart', 20)}
          <span data-like-count>${formatCount(post.like_count)}</span>
        </button>
        <button class="post-action ${expanded ? 'is-active' : ''}" data-action="toggle-comments" data-post="${post.id}" aria-expanded="${expanded}" aria-label="Mostra commenti">
          ${icon('comment', 20)}
          <span data-comment-count>${formatCount(post.comment_count)}</span>
        </button>
        <button class="post-action post-action-share" data-action="share" data-post="${post.id}" aria-label="Condividi post">
          ${icon('share', 19)}
          <span class="action-label">Condividi</span>
        </button>
      </footer>

      ${expanded ? renderComments(post, state) : ''}
    </article>
  `;
}

export function renderComments(post: PostView, state: UiState): string {
  const me = state.snapshot.me;
  const comments = commentsForPost(state, post.id);
  const draft = state.drafts.get(`comment:${post.id}`) ?? '';

  return `
    <section class="comments" data-comments="${post.id}" aria-label="Commenti al post">
      <div class="comments-list">
        ${
          comments.length
            ? comments.map((comment) => renderComment(comment)).join('')
            : `<p class="comments-empty">${me ? 'Nessun commento. Inizia tu.' : 'Nessun commento, per ora.'}</p>`
        }
      </div>
      ${
        me
          ? `<form class="comment-form" data-form="comment" data-post="${post.id}">
              ${avatar(me, 'xs')}
              <input
                type="text"
                name="content"
                data-draft="comment:${post.id}"
                value="${escapeHtml(draft)}"
                maxlength="240"
                autocomplete="off"
                placeholder="Scrivi un commento…"
                aria-label="Scrivi un commento"
              >
              <button class="comment-send" type="submit" aria-label="Invia commento">${icon('send', 17)}</button>
            </form>`
          : `<div class="comment-login">
              <span>${icon('lock', 14)} Accedi per commentare</span>
              <button class="btn btn-ghost btn-xs" data-action="open-auth">Accedi</button>
            </div>`
      }
    </section>
  `;
}

function renderComment(comment: CommentView): string {
  return `
    <div class="comment">
      <button class="comment-avatar" data-action="profile" data-username="${escapeHtml(comment.username)}" aria-label="Profilo di @${escapeHtml(comment.username)}">
        ${avatar(comment, 'xs')}
      </button>
      <div class="comment-bubble">
        <div class="comment-meta">
          <button class="comment-author" data-action="profile" data-username="${escapeHtml(comment.username)}">@${escapeHtml(comment.username)}</button>
          <span title="${escapeHtml(fullDate(comment.created_at))}">${timeAgo(comment.created_at)}</span>
        </div>
        <p>${renderRichText(comment.content)}</p>
      </div>
    </div>
  `;
}

/* ------------------------------------------------------------------ */
/* Esplora                                                             */
/* ------------------------------------------------------------------ */

function renderExplore(state: UiState): string {
  return `
    <header class="page-head">
      <div>
        <span class="eyebrow">Scopri</span>
        <h1>Esplora</h1>
        <p>Trova persone, idee e conversazioni che ti interessano.</p>
      </div>
    </header>

    <div class="search-box">
      ${icon('search', 20)}
      <input
        type="search"
        data-search
        value="${escapeHtml(state.search)}"
        placeholder="Cerca persone, post o hashtag…"
        aria-label="Cerca persone, post o hashtag"
        autocomplete="off"
      >
      <button class="search-clear" data-action="clear-search" aria-label="Cancella ricerca" ${state.search ? '' : 'hidden'}>${icon('x', 16)}</button>
    </div>

    <div id="search-results" class="stack">
      ${renderExploreBody(state)}
    </div>
  `;
}

export function renderExploreBody(state: UiState): string {
  const searchTerm = state.search.trim().toLowerCase();
  const query = searchTerm.replace(/^#+/, '') || searchTerm;

  if (query) {
    const people = state.snapshot.users.filter(
      (user) =>
        user.username.toLowerCase().includes(query) || user.bio.toLowerCase().includes(query),
    );
    const posts = state.snapshot.posts
      .filter((post) => post.content.toLowerCase().includes(query))
      .slice(0, 8);
    const hasResults = people.length > 0 || posts.length > 0;

    return `
      ${
        hasResults
          ? ''
          : renderEmptyState(
              'search',
              'Nessun risultato',
              'Prova con un altro username, una parola della bio o un hashtag.',
            )
      }
      ${
        people.length
          ? `
            <section class="card panel">
              <div class="section-head">
                <div>
                  <span class="eyebrow">Persone</span>
                  <h2>Profili per “${escapeHtml(state.search.trim())}”</h2>
                </div>
                <span class="pill">${people.length}</span>
              </div>
              <div class="user-list">${people.map((user) => renderUserRow(user, state)).join('')}</div>
            </section>
          `
          : ''
      }
      ${
        posts.length
          ? `
            <section class="card panel">
              <div class="section-head">
                <div>
                  <span class="eyebrow">Post</span>
                  <h2>Conversazioni su “${escapeHtml(state.search.trim())}”</h2>
                </div>
                <span class="pill">${posts.length}</span>
              </div>
              <div class="trend-list">${posts.map((post, index) => renderTrendingRow(post, index)).join('')}</div>
            </section>
          `
          : ''
      }
      ${renderTagsCard(state)}
    `;
  }

  const suggestions = suggestedUsers(state, 6);
  const trending = trendingPosts(state, 4);

  return `
    <section class="card panel">
      <div class="section-head">
        <div>
          <span class="eyebrow">Community</span>
          <h2>Persone da scoprire</h2>
        </div>
        <span class="pill">${suggestions.length} suggeriti</span>
      </div>
      ${
        suggestions.length
          ? `<div class="user-grid">${suggestions.map((user) => renderUserCard(user, state)).join('')}</div>`
          : renderEmptyState('check', 'Nessun altro profilo', 'Hai già una rete completa. Prova a cercare altre persone.')
      }
    </section>

    <section class="card panel">
      <div class="section-head">
        <div>
          <span class="eyebrow">In tendenza</span>
          <h2>Post che stanno girando</h2>
        </div>
        <span class="pill">${icon('bolt', 13)} like</span>
      </div>
      ${
        trending.length
          ? `<div class="trend-list">${trending.map((post, index) => renderTrendingRow(post, index)).join('')}</div>`
          : renderEmptyState('sparkles', 'Ancora nessun post', 'Quando la community pubblica, le tendenze compaiono qui.')
      }
    </section>

    ${renderTagsCard(state)}
  `;
}

function renderTrendingRow(post: PostView, index: number): string {
  return `
    <article class="trend-row">
      <span class="trend-rank">${String(index + 1).padStart(2, '0')}</span>
      <button class="trend-main" data-action="profile" data-username="${escapeHtml(post.username)}">
        <span class="trend-meta">@${escapeHtml(post.username)} <span class="dot-sep">·</span> ${timeAgo(post.created_at)}</span>
        <span class="trend-excerpt">${escapeHtml(excerpt(post.content))}</span>
        <span class="trend-stats">
          ${icon('heart', 13)} ${formatCount(post.like_count)}
          <span class="dot-sep">·</span>
          ${icon('comment', 13)} ${formatCount(post.comment_count)}
        </span>
      </button>
    </article>
  `;
}

function renderTagsCard(state: UiState): string {
  const tags = trendingTags(state);
  if (!tags.length) return '';

  return `
    <section class="card panel">
      <div class="section-head compact">
        <div>
          <span class="eyebrow">Hashtag</span>
          <h2>Tendenze</h2>
        </div>
        ${icon('bolt', 18, 'head-icon')}
      </div>
      <div class="tag-list">${tagChips(tags)}</div>
    </section>
  `;
}

function tagChips(tags: TagCount[]): string {
  return tags
    .map(
      (tag) => `
        <button class="tag-chip" data-action="search-tag" data-tag="${escapeHtml(tag.tag)}">
          <span class="tag-hash">#</span>${escapeHtml(tag.tag)}
          <small>${tag.count}</small>
        </button>
      `,
    )
    .join('');
}

/* ------------------------------------------------------------------ */
/* Profilo                                                             */
/* ------------------------------------------------------------------ */

function renderProfile(state: UiState): string {
  const user = profileUser(state);

  if (!user) {
    return renderEmptyState(
      'users',
      'Profilo non trovato',
      'Questa persona non esiste o non è più disponibile.',
      `<button class="btn btn-primary btn-sm" data-action="nav" data-view="home">Torna alla home</button>`,
    );
  }

  const me = state.snapshot.me;
  const isMe = me?.id === user.id;
  const posts = state.snapshot.posts.filter((post) => post.user_id === user.id);
  const following = me ? isFollowing(state, me.id, user.id) : false;

  return `
    <section class="profile-card">
      <div class="profile-avatar-wrap">${avatar(user, 'xl')}</div>

      <div class="profile-info">
        <div class="profile-title">
          <h1>${escapeHtml(displayName(user.username))}</h1>
          <span class="handle">@${escapeHtml(user.username)}</span>
        </div>

        <div class="profile-stats">
          <div><strong data-post-count="${user.id}">${formatCount(posts.length)}</strong><span>post</span></div>
          <div><strong data-follower-count="${user.id}">${formatCount(followerCount(state, user.id))}</strong><span>follower</span></div>
          <div><strong data-following-count="${user.id}">${formatCount(followingCount(state, user.id))}</strong><span>seguiti</span></div>
        </div>

        <p class="profile-bio">${escapeHtml(user.bio || 'Nessuna bio, per ora.')}</p>

        <div class="profile-details">
          <span>${icon('calendar', 14)} Su Nebula da ${monthYear(user.created_at)}</span>
        </div>
      </div>

      <div class="profile-actions">
        ${
          isMe
            ? `<button class="btn btn-ghost btn-sm" data-action="edit-profile">${icon('edit', 15)} Modifica profilo</button>`
            : renderFollowButton(user.id, following)
        }
      </div>
    </section>

    <div class="section-title">
      <h2>${isMe ? 'I tuoi post' : `Post di @${escapeHtml(user.username)}`}</h2>
      <span class="muted">${posts.length === 1 ? '1 post' : `${posts.length} post`}</span>
    </div>

    <div class="feed" data-feed>
      ${
        posts.length
          ? posts.map((post, index) => renderPostCard(post, state, index)).join('')
          : renderEmptyState(
              'sparkles',
              'Ancora nessun post',
              isMe ? 'Pubblica qualcosa: la tua community è pronta ad ascoltarti.' : 'Questa persona non ha ancora pubblicato nulla.',
              isMe
                ? `<button class="btn btn-primary btn-sm" data-action="focus-composer">Scrivi il primo post</button>`
                : '',
            )
      }
    </div>
  `;
}

/* ------------------------------------------------------------------ */
/* Rail destra                                                         */
/* ------------------------------------------------------------------ */

export function renderRail(state: UiState): string {
  const me = state.snapshot.me;
  const suggestions = suggestedUsers(state, 4);
  const tags = trendingTags(state, 5);

  return `
    ${me ? renderRailProfile(state, me) : ''}

    <section class="rail-card">
      <div class="section-head compact">
        <h3>Suggeriti per te</h3>
        ${icon('sparkles', 16, 'head-icon')}
      </div>
      ${
        suggestions.length
          ? `<div class="rail-users">${suggestions.map((user) => renderUserRow(user, state, true)).join('')}</div>`
          : `<p class="muted small">Segui già tutte le persone di Nebula.</p>`
      }
      <button class="rail-link" data-action="nav" data-view="explore">Scopri altre persone ${icon('arrowRight', 14)}</button>
    </section>

    ${
      tags.length
        ? `<section class="rail-card">
            <div class="section-head compact">
              <h3>Tendenze</h3>
              ${icon('bolt', 16, 'head-icon')}
            </div>
            <div class="tag-list">${tagChips(tags)}</div>
          </section>`
        : ''
    }
  `;
}

function renderRailProfile(state: UiState, me: User): string {
  return `
    <section class="rail-card rail-profile">
      <div class="rail-profile-head">
        ${avatar(me, 'md')}
        <div>
          <strong>${escapeHtml(displayName(me.username))}</strong>
          <span class="handle">@${escapeHtml(me.username)}</span>
        </div>
      </div>
      <p class="rail-bio">${escapeHtml(me.bio || 'Nessuna bio, per ora.')}</p>
      <div class="rail-stats">
        <div><strong data-post-count="${me.id}">${formatCount(postCount(state, me.id))}</strong><span>post</span></div>
        <div><strong data-follower-count="${me.id}">${formatCount(followerCount(state, me.id))}</strong><span>follower</span></div>
        <div><strong data-following-count="${me.id}">${formatCount(followingCount(state, me.id))}</strong><span>seguiti</span></div>
      </div>
      <button class="btn btn-ghost btn-sm btn-block" data-action="profile" data-username="${escapeHtml(me.username)}">Vedi profilo</button>
    </section>
  `;
}

/* ------------------------------------------------------------------ */
/* Utenti                                                              */
/* ------------------------------------------------------------------ */

function renderFollowButton(userId: number, following: boolean, size: 'sm' | 'xs' = 'sm'): string {
  return `
    <button class="btn ${size === 'xs' ? 'btn-xs' : 'btn-sm'} ${following ? 'btn-ghost' : 'btn-primary'} follow-btn"
      data-action="follow"
      data-user="${userId}"
      data-following="${following ? '1' : '0'}"
      aria-pressed="${following}"
      title="${following ? 'Smetti di seguire' : 'Segui questo profilo'}">
      ${icon(following ? 'check' : 'plus', 14)}
      <span>${following ? 'Segui già' : 'Segui'}</span>
    </button>
  `;
}

function renderUserRow(user: User, state: UiState, compact = false): string {
  const me = state.snapshot.me;
  const following = me ? isFollowing(state, me.id, user.id) : false;

  return `
    <div class="user-row ${compact ? 'user-row-compact' : ''}">
      <button class="user-row-main" data-action="profile" data-username="${escapeHtml(user.username)}">
        ${avatar(user, compact ? 'sm' : 'md')}
        <span class="user-row-text">
          <strong>${escapeHtml(displayName(user.username))}</strong>
          <span>@${escapeHtml(user.username)} · <span data-follower-count="${user.id}">${formatCount(followerCount(state, user.id))}</span> follower</span>
        </span>
      </button>
      ${renderFollowButton(user.id, following, compact ? 'xs' : 'sm')}
    </div>
  `;
}

function renderUserCard(user: User, state: UiState): string {
  const me = state.snapshot.me;
  const following = me ? isFollowing(state, me.id, user.id) : false;

  return `
    <article class="user-card">
      <button class="user-card-avatar" data-action="profile" data-username="${escapeHtml(user.username)}" aria-label="Profilo di @${escapeHtml(user.username)}">
        ${avatar(user, 'lg')}
      </button>
      <div class="user-card-head">
        <button class="user-card-name" data-action="profile" data-username="${escapeHtml(user.username)}">${escapeHtml(displayName(user.username))}</button>
        <span class="handle">@${escapeHtml(user.username)}</span>
      </div>
      <p class="user-card-bio">${escapeHtml(user.bio || 'Nessuna bio, per ora.')}</p>
      <div class="user-card-footer">
        <span class="user-card-followers">${icon('users', 13)} <span data-follower-count="${user.id}">${formatCount(followerCount(state, user.id))}</span></span>
        ${renderFollowButton(user.id, following)}
      </div>
    </article>
  `;
}

/* ------------------------------------------------------------------ */
/* Modali                                                              */
/* ------------------------------------------------------------------ */

export function renderModal(state: UiState): string {
  if (state.modal === 'auth') return renderAuthModal(state);
  if (state.modal === 'account' && state.snapshot.me) return renderAccountModal(state.snapshot.me);
  if (state.modal === 'edit-profile' && state.snapshot.me) {
    return renderEditProfileModal(state, state.snapshot.me);
  }
  return '';
}

function modalShell(eyebrow: string, title: string, body: string, extraClass = ''): string {
  return `
    <div class="modal-backdrop" data-action="close-modal">
      <div class="modal ${extraClass}" role="dialog" aria-modal="true" aria-labelledby="modal-title" data-action="noop">
        <header class="modal-head">
          <div>
            <span class="eyebrow">${escapeHtml(eyebrow)}</span>
            <h2 id="modal-title">${escapeHtml(title)}</h2>
          </div>
          <button class="icon-btn" data-action="close-modal" aria-label="Chiudi">${icon('x', 19)}</button>
        </header>
        ${body}
      </div>
    </div>
  `;
}

function renderAuthModal(state: UiState): string {
  const isLogin = state.authMode === 'login';
  const busy = state.authBusy;
  const error = state.authError;

  return modalShell(
    isLogin ? 'Bentornato' : 'Unisciti a Nebula',
    isLogin ? 'Accedi' : 'Crea il tuo account',
    `
      <p class="modal-copy">
        ${
          isLogin
            ? 'Accedi per pubblicare, commentare e seguire le persone che ti interessano.'
            : 'Scegli uno username, un’email e una password per iniziare.'
        }
      </p>

      <form class="auth-form" data-form="${isLogin ? 'login' : 'signup'}" novalidate>
        ${
          isLogin
            ? ''
            : `<label class="field">
                <span>Username</span>
                <input
                  type="text"
                  name="username"
                  data-auth-field="username"
                  required
                  minlength="3"
                  maxlength="20"
                  pattern="[A-Za-z0-9_]+"
                  autocomplete="username"
                  placeholder="es. aurora"
                >
                <small>3-20 caratteri: lettere, numeri e underscore.</small>
              </label>`
        }

        <label class="field">
          <span>Email</span>
          <input
            type="email"
            name="email"
            data-auth-field="email"
            required
            autocomplete="email"
            placeholder="tu@esempio.com"
          >
        </label>

        <label class="field">
          <span>Password</span>
          <input
            type="password"
            name="password"
            data-auth-field="password"
            required
            minlength="8"
            autocomplete="${isLogin ? 'current-password' : 'new-password'}"
            placeholder="Almeno 8 caratteri"
          >
        </label>

        <p class="form-error" data-auth-error ${error ? '' : 'hidden'}>
          ${error ? `${icon('alert', 15)} <span>${escapeHtml(error)}</span>` : ''}
        </p>

        <div class="modal-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-action="close-modal" ${busy ? 'disabled' : ''}>
            Continua come ospite
          </button>
          <button type="submit" class="btn btn-primary btn-sm" data-auth-submit ${busy ? 'disabled' : ''}>
            ${busy ? 'Attendi…' : isLogin ? `Accedi ${icon('arrowRight', 15)}` : `Crea account ${icon('sparkles', 15)}`}
          </button>
        </div>
      </form>

      <p class="auth-switch">
        ${isLogin ? 'Non hai ancora un account?' : 'Hai già un account?'}
        <button type="button" data-action="switch-auth" data-mode="${isLogin ? 'signup' : 'login'}">
          ${isLogin ? 'Registrati' : 'Accedi'}
        </button>
      </p>
    `,
    'auth-modal',
  );
}

function renderAccountModal(me: User): string {
  return modalShell(
    'Il tuo account',
    'Gestisci il tuo profilo',
    `
      <div class="account-summary">
        ${avatar(me, 'lg')}
        <div>
          <strong>${escapeHtml(displayName(me.username))}</strong>
          <span class="handle">@${escapeHtml(me.username)}</span>
          <p>${escapeHtml(me.bio || 'Nessuna bio, per ora.')}</p>
        </div>
      </div>

      <div class="modal-actions modal-actions-stack">
        <button class="btn btn-primary btn-sm" data-action="edit-profile">${icon('edit', 15)} Modifica profilo</button>
        <button class="btn btn-danger btn-sm" data-action="logout">${icon('logout', 15)} Esci</button>
      </div>
    `,
    'account-modal',
  );
}

function renderEditProfileModal(state: UiState, me: User): string {
  const bio = state.drafts.get('profile-bio') ?? me.bio;
  const previewUrl = state.avatarDraft?.previewUrl ?? (state.avatarRemove ? '' : me.avatar_url);
  const previewUser = { username: me.username, avatar_url: previewUrl };
  const canRemove = Boolean(me.avatar_url || state.avatarDraft) && !state.avatarRemove;
  const canRestore = state.avatarRemove && Boolean(me.avatar_url);

  return modalShell(
    'Il tuo profilo',
    'Modifica profilo',
    `
      <form class="profile-form" data-form="profile" novalidate>
        <div class="avatar-editor">
          <div class="avatar-preview" data-avatar-preview>${avatar(previewUser, 'xl')}</div>
          <div class="avatar-editor-actions">
            <label class="btn btn-ghost btn-sm">
              ${icon('image', 15)} Cambia foto
              <input class="sr-only" type="file" accept="image/*" data-file="avatar">
            </label>
            ${
              canRemove
                ? `<button type="button" class="btn btn-ghost btn-xs" data-action="remove-avatar">Rimuovi foto</button>`
                : canRestore
                  ? `<button type="button" class="btn btn-ghost btn-xs" data-action="restore-avatar">Ripristina foto</button>`
                  : ''
            }
          </div>
        </div>

        <label class="field">
          <span>Bio</span>
          <textarea name="bio" data-draft="profile-bio" rows="3" maxlength="160" placeholder="Raccontati in poche righe…">${escapeHtml(bio)}</textarea>
          <small><span data-bio-counter>${bio.length}</span>/160 caratteri</small>
        </label>

        <p class="form-error" data-profile-error hidden></p>

        <div class="modal-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-action="close-modal">Annulla</button>
          <button type="submit" class="btn btn-primary btn-sm" data-profile-submit>${icon('check', 15)} Salva</button>
        </div>
      </form>
    `,
  );
}

/* ------------------------------------------------------------------ */
/* Stati vuoti                                                         */
/* ------------------------------------------------------------------ */

function renderEmptyState(iconName: IconName, title: string, copy: string, action = ''): string {
  return `
    <div class="empty-state">
      <span class="empty-icon">${icon(iconName, 28)}</span>
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(copy)}</p>
      ${action}
    </div>
  `;
}
