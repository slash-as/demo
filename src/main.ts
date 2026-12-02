import '@fontsource-variable/manrope';
import '@fontsource-variable/space-grotesk';
import './styles.css';

import { apiClient } from './api/client';
import { App } from './ui/app';
import { initTheme } from './ui/theme';

/**
 * Le immagini caricate dall'utente possono essere rotte:
 * le nascondiamo per lasciare visibile l'avatar di fallback.
 */
document.addEventListener(
  'error',
  (event) => {
    if (event.target instanceof HTMLImageElement) {
      event.target.classList.add('is-broken');
    }
  },
  true,
);

initTheme();

function hideBootScreen(): void {
  const boot = document.getElementById('boot');
  if (!boot) return;

  boot.classList.add('is-hidden');
  window.setTimeout(() => boot.remove(), 450);
}

function showBootError(error: unknown): void {
  const boot = document.getElementById('boot');
  if (!boot) return;

  boot.innerHTML = '';

  const orb = document.createElement('div');
  orb.className = 'boot-orb';
  orb.setAttribute('aria-hidden', 'true');

  const title = document.createElement('p');
  title.className = 'boot-name';
  title.textContent = 'Qualcosa è andato storto';

  const copy = document.createElement('p');
  copy.className = 'boot-error';
  copy.textContent =
    error instanceof Error
      ? error.message
      : 'Impossibile caricare la timeline pubblica. Controlla la connessione e riprova.';

  const retry = document.createElement('button');
  retry.className = 'boot-retry';
  retry.type = 'button';
  retry.textContent = 'Riprova';
  retry.addEventListener('click', () => window.location.reload());

  boot.append(orb, title, copy, retry);
}

async function boot(): Promise<void> {
  try {
    // La home è pubblica: lo snapshot contiene già post, commenti e profili.
    // Se c'è una sessione Neon Auth valida, contiene anche `me`.
    const snapshot = await apiClient.loadSnapshot();

    const app = new App(snapshot);
    app.mount();

    window.addEventListener('online', () => {
      app.notify('Connessione ripristinata', 'info');
      void app.refresh();
    });

    window.addEventListener('offline', () => {
      app.notify('Sei offline. Alcune azioni potrebbero non funzionare.', 'info');
    });

    hideBootScreen();

    if (import.meta.env.PROD) {
      void import('virtual:pwa-register')
        .then(({ registerSW }) => {
          registerSW({ immediate: true });
        })
        .catch((error: unknown) => {
          console.error('[Nebula] Registrazione service worker fallita', error);
        });
    }
  } catch (error) {
    console.error('Boot error:', error);
    showBootError(error);
  }
}

void boot().catch((error: unknown) => {
  console.error(error);
  showBootError(error);
});
