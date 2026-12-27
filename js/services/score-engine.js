/**
 * VOLLEYBALL LIVE — Single Source of Truth Score Engine
 * - Atomic Firestore Transactions
 * - Revision Numbers & Unique Event IDs (prevents duplicate/concurrent overwrites)
 * - Append-Only scoreEvents (Undo ALWAYS creates a compensating event; never deletes history)
 */

import { getFirebase } from '../core/firebase.js';
import { getCurrentAuth } from './auth-service.js';

function makeEventId() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return `evt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getDefaultRules(match = {}) {
  return {
    bestOf: Number(match.bestOf) || 5,
    regularSetPoints: Number(match.regularSetPoints) || 25,
    finalSetPoints: Number(match.finalSetPoints) || 15,
    winBy: Number(match.winBy) || 2,
  };
}

export function getSetTarget(currentSet, rules) {
  return currentSet >= rules.bestOf ? rules.finalSetPoints : rules.regularSetPoints;
}

export function computeSetWinState(match) {
  const rules = getDefaultRules(match);
  const currentSet = Number(match.currentSet) || 1;
  const a = Number(match.scoreA) || 0;
  const b = Number(match.scoreB) || 0;
  const target = getSetTarget(currentSet, rules);
  const setsToWin = Math.ceil(rules.bestOf / 2);
  const setsWonA = Number(match.setsWonA) || 0;
  const setsWonB = Number(match.setsWonB) || 0;

  const leadingTeam = a > b ? 'A' : b > a ? 'B' : null;
  const canWinA = a >= target && a - b >= rules.winBy;
  const canWinB = b >= target && b - a >= rules.winBy;
  const setPointA = !canWinA && a >= target - 1 && a >= b && a - b >= rules.winBy - 1;
  const setPointB = !canWinB && b >= target - 1 && b >= a && b - a >= rules.winBy - 1;

  const matchPointA = setPointA && setsWonA === setsToWin - 1;
  const matchPointB = setPointB && setsWonB === setsToWin - 1;

  return {
    rules,
    target,
    setsToWin,
    leadingTeam,
    canWinA,
    canWinB,
    setPointTeam: setPointA ? 'A' : setPointB ? 'B' : null,
    matchPointTeam: matchPointA ? 'A' : matchPointB ? 'B' : null,
  };
}

export async function applyScoreDelta(matchId, team, delta) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured) throw new Error('ยังไม่ได้ตั้งค่า Firebase');
  const user = getCurrentAuth().user;
  if (!user) throw new Error('กรุณาเข้าสู่ระบบก่อนบันทึกคะแนน');

  const eventId = makeEventId();
  const matchRef = sdk.db.doc(db, 'matches', matchId);
  const eventRef = sdk.db.doc(db, 'scoreEvents', eventId);

  return sdk.db.runTransaction(db, async (tx) => {
    const snap = await tx.get(matchRef);
    if (!snap.exists()) throw new Error('ไม่พบข้อมูลแมตช์');

    const m = snap.data();
    if (m.matchStatus === 'completed' || m.matchStatus === 'cancelled') {
      throw new Error('แมตช์นี้จบหรือถูกยกเลิกแล้ว ไม่สามารถแก้คะแนนได้');
    }

    const prevA = Number(m.scoreA) || 0;
    const prevB = Number(m.scoreB) || 0;
    const nextA = team === 'A' ? Math.max(0, prevA + delta) : prevA;
    const nextB = team === 'B' ? Math.max(0, prevB + delta) : prevB;

    if (nextA === prevA && nextB === prevB) {
      return { changed: false, revision: m.scoreRevision || 0 };
    }

    const nextRev = (Number(m.scoreRevision) || 0) + 1;
    tx.update(matchRef, {
      scoreA: nextA,
      scoreB: nextB,
      scoreRevision: nextRev,
      lastEventId: eventId,
      matchStatus: m.matchStatus === 'scheduled' || m.matchStatus === 'preparing' || m.matchStatus === 'ready'
        ? 'ongoing'
        : m.matchStatus,
      updatedAt: sdk.db.serverTimestamp(),
      updatedBy: user.uid,
    });

    tx.set(eventRef, {
      eventId,
      matchId,
      userId: user.uid,
      userEmail: user.email || '',
      eventType: delta > 0 ? 'point_add' : 'point_sub',
      team,
      delta,
      setNumber: Number(m.currentSet) || 1,
      previousScore: { A: prevA, B: prevB },
      newScore: { A: nextA, B: nextB },
      revision: nextRev,
      createdAt: sdk.db.serverTimestamp(),
    });

    return { changed: true, revision: nextRev, eventId, scoreA: nextA, scoreB: nextB };
  });
}

export async function undoLastScoreEvent(matchId) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured) throw new Error('ยังไม่ได้ตั้งค่า Firebase');
  const user = getCurrentAuth().user;
  if (!user) throw new Error('กรุณาเข้าสู่ระบบก่อน Undo');

  // Query by matchId only and sort client-side so Undo works even without composite indexes
  const q = sdk.db.query(
    sdk.db.collection(db, 'scoreEvents'),
    sdk.db.where('matchId', '==', matchId)
  );
  const evSnap = await sdk.db.getDocs(q);
  const events = evSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (Number(b.revision) || 0) - (Number(a.revision) || 0))
    .slice(0, 30);
  const target = events.find((e) => e.eventType === 'point_add' || e.eventType === 'point_sub');
  if (!target) throw new Error('ไม่มีเหตุการณ์คะแนนให้ย้อนกลับ');

  const alreadyUndone = events.some((e) => e.eventType === 'undo' && e.revertedEventId === target.eventId);
  if (alreadyUndone) throw new Error('รายการล่าสุดถูก Undo ไปแล้ว');

  const eventId = makeEventId();
  const matchRef = sdk.db.doc(db, 'matches', matchId);
  const eventRef = sdk.db.doc(db, 'scoreEvents', eventId);

  return sdk.db.runTransaction(db, async (tx) => {
    const snap = await tx.get(matchRef);
    if (!snap.exists()) throw new Error('ไม่พบข้อมูลแมตช์');
    const m = snap.data();

    const prevA = Number(m.scoreA) || 0;
    const prevB = Number(m.scoreB) || 0;
    const nextA = target.previousScore?.A ?? prevA;
    const nextB = target.previousScore?.B ?? prevB;
    const nextRev = (Number(m.scoreRevision) || 0) + 1;

    tx.update(matchRef, {
      scoreA: nextA,
      scoreB: nextB,
      scoreRevision: nextRev,
      lastEventId: eventId,
      updatedAt: sdk.db.serverTimestamp(),
      updatedBy: user.uid,
    });

    // Append compensating event — NEVER delete original event
    tx.set(eventRef, {
      eventId,
      matchId,
      userId: user.uid,
      userEmail: user.email || '',
      eventType: 'undo',
      revertedEventId: target.eventId,
      team: target.team,
      setNumber: Number(m.currentSet) || 1,
      previousScore: { A: prevA, B: prevB },
      newScore: { A: nextA, B: nextB },
      revision: nextRev,
      createdAt: sdk.db.serverTimestamp(),
    });

    return { revision: nextRev, revertedEventId: target.eventId };
  });
}

export async function performSetAction(matchId, action) {
  const { configured, db, sdk } = await getFirebase();
  if (!configured) throw new Error('ยังไม่ได้ตั้งค่า Firebase');
  const user = getCurrentAuth().user;
  if (!user) throw new Error('กรุณาเข้าสู่ระบบก่อนดำเนินการ');

  const eventId = makeEventId();
  const matchRef = sdk.db.doc(db, 'matches', matchId);
  const eventRef = sdk.db.doc(db, 'scoreEvents', eventId);

  return sdk.db.runTransaction(db, async (tx) => {
    const snap = await tx.get(matchRef);
    if (!snap.exists()) throw new Error('ไม่พบข้อมูลแมตช์');
    const m = snap.data();
    const rules = getDefaultRules(m);
    const nextRev = (Number(m.scoreRevision) || 0) + 1;
    const currentSet = Number(m.currentSet) || 1;
    const scoreA = Number(m.scoreA) || 0;
    const scoreB = Number(m.scoreB) || 0;
    const setsWonA = Number(m.setsWonA) || 0;
    const setsWonB = Number(m.setsWonB) || 0;
    const setResults = Array.isArray(m.setResults) ? [...m.setResults] : [];
    let updates = {
      scoreRevision: nextRev,
      lastEventId: eventId,
      updatedAt: sdk.db.serverTimestamp(),
      updatedBy: user.uid,
    };

    if (action === 'start_set') {
      updates.matchStatus = 'ongoing';
    } else if (action === 'swap_sides') {
      updates.sidesSwapped = !m.sidesSwapped;
    } else if (action === 'end_set') {
      if (scoreA === scoreB) throw new Error('ไม่สามารถจบเซตขณะที่คะแนนเสมอกันได้');
      const setWinner = scoreA > scoreB ? 'A' : 'B';
      const newSetsA = setsWonA + (setWinner === 'A' ? 1 : 0);
      const newSetsB = setsWonB + (setWinner === 'B' ? 1 : 0);
      setResults.push({ set: currentSet, scoreA, scoreB, winner: setWinner });

      const setsToWin = Math.ceil(rules.bestOf / 2);
      updates.setResults = setResults;
      updates.setsWonA = newSetsA;
      updates.setsWonB = newSetsB;
      if (newSetsA >= setsToWin || newSetsB >= setsToWin) {
        updates.matchStatus = 'completed';
        updates.winner = newSetsA > newSetsB ? 'A' : 'B';
        updates.winnerName = newSetsA > newSetsB ? (m.teamAName || 'Team A') : (m.teamBName || 'Team B');
      } else {
        updates.matchStatus = 'set_break';
      }
    } else if (action === 'next_set') {
      if (currentSet >= rules.bestOf) throw new Error(`ถึงเซตสุดท้าย (${rules.bestOf}) แล้ว`);
      updates.currentSet = currentSet + 1;
      updates.scoreA = 0;
      updates.scoreB = 0;
      updates.sidesSwapped = !m.sidesSwapped;
      updates.matchStatus = 'ongoing';
    } else if (action === 'finish_match') {
      const winner = setsWonA > setsWonB ? 'A' : setsWonB > setsWonA ? 'B' : scoreA >= scoreB ? 'A' : 'B';
      updates.matchStatus = 'completed';
      updates.winner = winner;
      updates.winnerName = winner === 'A' ? (m.teamAName || 'Team A') : (m.teamBName || 'Team B');
    } else {
      throw new Error('ไม่รู้จักคำสั่งจัดการเซต');
    }

    tx.update(matchRef, updates);
    tx.set(eventRef, {
      eventId,
      matchId,
      userId: user.uid,
      userEmail: user.email || '',
      eventType: action,
      team: 'SYSTEM',
      setNumber: currentSet,
      previousScore: { A: scoreA, B: scoreB },
      newScore: { A: updates.scoreA ?? scoreA, B: updates.scoreB ?? scoreB },
      revision: nextRev,
      createdAt: sdk.db.serverTimestamp(),
    });

    return updates;
  });
}
