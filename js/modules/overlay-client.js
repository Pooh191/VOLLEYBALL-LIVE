/**
 * Shared real-time listener for OBS Browser Source Overlays (1920x1080)
 * Resolves matchId from URL ?matchId=... or active broadcastSession.
 */

import { isFirebaseConfigured } from '../core/firebase-config.js';
import { GLOBAL_SESSION_ID } from '../services/broadcast-service.js';
import { subscribeDocument } from '../services/db-service.js';

export function watchOverlayData({ onMatch, onSession, onBranding } = {}) {
  if (!isFirebaseConfigured()) {
    if (onMatch) onMatch(null);
    if (onSession) onSession(null);
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const explicitMatchId = params.get('matchId');
  let unsubMatch = null;
  let boundId = '';

  const bindMatch = (id) => {
    if (!id || id === boundId || !onMatch) return;
    if (unsubMatch) unsubMatch();
    boundId = id;
    subscribeDocument('matches', id, (m) => onMatch(m)).then((u) => {
      unsubMatch = u;
    });
  };

  if (explicitMatchId) bindMatch(explicitMatchId);

  subscribeDocument('broadcastSessions', GLOBAL_SESSION_ID, (s) => {
    if (onSession) onSession(s);
    if (!explicitMatchId && s?.activeMatchId) {
      bindMatch(s.activeMatchId);
    }
  });

  if (onBranding) {
    subscribeDocument('systemSettings', 'branding', (b) => {
      if (!b) return;
      const root = document.documentElement;
      if (b.primary) root.style.setProperty('--brand-primary', b.primary);
      if (b.secondary) root.style.setProperty('--brand-secondary', b.secondary);
      if (b.accent) root.style.setProperty('--brand-accent', b.accent);
      onBranding(b);
    });
  }
}
