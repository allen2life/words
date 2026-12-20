import { LoongIdentity } from './LoongIdentity';
import type { PlayerStats } from '../../types/game';

export interface LocalUserProfile {
  /** 仅当本次会话新生成或刚输入口令时在内存中临时存在，绝不持久化到 localStorage */
  kouling: string;
  /** 脱敏展示串（如 lg***.***.***），可安全持久化用于 UI 提示 */
  koulingMasked: string;
  userHash: string;
  syncToken: string;
  nickname: string;
  localVersion: number;
  lastSyncAt: string | null;
}

const STORAGE_KEYS = {
  LEGACY_KOULING: 'loong_kouling',
  USER_HASH: 'loong_user_hash',
  SYNC_TOKEN: 'loong_sync_token',
  KOULING_MASKED: 'loong_kouling_masked',
  NICKNAME: 'loong_nickname',
  VERSION: 'loong_local_version',
  LAST_SYNC: 'loong_last_sync_at'
};

const DEFAULT_NICKNAME = '文脉探求者';

/** 仅驻留内存的当前会话明文口令（刷新页面即清空，遵循 V2 零明文落盘铁律） */
let sessionKouling = '';

/**
 * 获取或自动创建本地龙族身份凭证（SPEC_IDENTITY v2：零明文落盘）
 */
export function getOrCreateLocalProfile(): LocalUserProfile {
  const legacyKouling = localStorage.getItem(STORAGE_KEYS.LEGACY_KOULING);
  if (legacyKouling) {
    if (LoongIdentity.isValid(legacyKouling)) {
      localStorage.setItem(STORAGE_KEYS.USER_HASH, LoongIdentity.deriveUserHash(legacyKouling));
      localStorage.setItem(STORAGE_KEYS.SYNC_TOKEN, LoongIdentity.deriveSyncToken(legacyKouling));
      localStorage.setItem(STORAGE_KEYS.KOULING_MASKED, LoongIdentity.mask(legacyKouling));
      sessionKouling = legacyKouling;
    }
    localStorage.removeItem(STORAGE_KEYS.LEGACY_KOULING);
  }

  let userHash = localStorage.getItem(STORAGE_KEYS.USER_HASH) || '';
  let syncToken = localStorage.getItem(STORAGE_KEYS.SYNC_TOKEN) || '';
  let koulingMasked = localStorage.getItem(STORAGE_KEYS.KOULING_MASKED) || '';
  const nickname = localStorage.getItem(STORAGE_KEYS.NICKNAME) || DEFAULT_NICKNAME;
  const versionRaw = localStorage.getItem(STORAGE_KEYS.VERSION);
  const localVersion = versionRaw ? parseInt(versionRaw, 10) || 1 : 1;
  const lastSyncAt = localStorage.getItem(STORAGE_KEYS.LAST_SYNC);

  const validHex = (s: string) => /^[0-9a-f]{64}$/i.test(s);
  if (!validHex(userHash) || !validHex(syncToken)) {
    const generated = LoongIdentity.generateRandom('lg');
    sessionKouling = generated;
    userHash = LoongIdentity.deriveUserHash(generated);
    syncToken = LoongIdentity.deriveSyncToken(generated);
    koulingMasked = LoongIdentity.mask(generated);
    localStorage.setItem(STORAGE_KEYS.USER_HASH, userHash);
    localStorage.setItem(STORAGE_KEYS.SYNC_TOKEN, syncToken);
    localStorage.setItem(STORAGE_KEYS.KOULING_MASKED, koulingMasked);
    localStorage.setItem(STORAGE_KEYS.NICKNAME, nickname);
    localStorage.setItem(STORAGE_KEYS.VERSION, '1');
  }

  return {
    kouling: sessionKouling,
    koulingMasked: koulingMasked || '***.***.***',
    userHash,
    syncToken,
    nickname,
    localVersion,
    lastSyncAt
  };
}

/**
 * 仅更新本地昵称（不依赖明文口令）
 */
export function updateLocalNickname(nickname: string): LocalUserProfile {
  const current = getOrCreateLocalProfile();
  const cleanNickname = (nickname?.trim() || DEFAULT_NICKNAME).slice(0, 30);
  localStorage.setItem(STORAGE_KEYS.NICKNAME, cleanNickname);
  return {
    ...current,
    nickname: cleanNickname
  };
}

/**
 * 更新用户凭证（切换为已有口令或生成新口令；明文口令绝不写入 localStorage）
 */
export function updateLocalProfile(kouling: string, nickname?: string): LocalUserProfile {
  if (!LoongIdentity.isValid(kouling)) {
    throw new Error('err.kouling_format');
  }

  const cleanKouling = kouling.trim();
  const cleanNickname = (nickname?.trim() || DEFAULT_NICKNAME).slice(0, 30);
  const userHash = LoongIdentity.deriveUserHash(cleanKouling);
  const syncToken = LoongIdentity.deriveSyncToken(cleanKouling);
  const koulingMasked = LoongIdentity.mask(cleanKouling);

  sessionKouling = cleanKouling;
  localStorage.removeItem(STORAGE_KEYS.LEGACY_KOULING);
  localStorage.setItem(STORAGE_KEYS.USER_HASH, userHash);
  localStorage.setItem(STORAGE_KEYS.SYNC_TOKEN, syncToken);
  localStorage.setItem(STORAGE_KEYS.KOULING_MASKED, koulingMasked);
  localStorage.setItem(STORAGE_KEYS.NICKNAME, cleanNickname);

  const versionRaw = localStorage.getItem(STORAGE_KEYS.VERSION);
  const localVersion = versionRaw ? parseInt(versionRaw, 10) || 1 : 1;
  const lastSyncAt = localStorage.getItem(STORAGE_KEYS.LAST_SYNC);

  return {
    kouling: sessionKouling,
    koulingMasked,
    userHash,
    syncToken,
    nickname: cleanNickname,
    localVersion,
    lastSyncAt
  };
}

/**
 * 更新本地乐观锁版本号
 */
export function bumpLocalVersion(newVersion?: number): number {
  const current = getOrCreateLocalProfile().localVersion;
  const next = newVersion !== undefined ? newVersion : current + 1;
  localStorage.setItem(STORAGE_KEYS.VERSION, String(next));
  return next;
}

/**
 * 记录云端同步成功
 */
export function recordSyncSuccess(serverVersion: number, timestamp = new Date().toISOString()): void {
  localStorage.setItem(STORAGE_KEYS.VERSION, String(serverVersion));
  localStorage.setItem(STORAGE_KEYS.LAST_SYNC, timestamp);
}

/**
 * 根据 SPEC_SYNC 规范合并云端快照与本地数据 (CRDT 推荐原则)
 */
export function mergePlayerStats(local: PlayerStats, remote: Partial<PlayerStats>): PlayerStats {
  const unionArray = (a: string[] = [], b: string[] = []) => Array.from(new Set([...a, ...b]));

  const mergedShizangDist = [...(local.shizangGuessDist || [0, 0, 0, 0, 0, 0])];
  if (Array.isArray(remote.shizangGuessDist)) {
    for (let i = 0; i < 6; i++) {
      mergedShizangDist[i] = Math.max(mergedShizangDist[i] || 0, remote.shizangGuessDist[i] || 0);
    }
  }

  return {
    shizangPlayed: Math.max(local.shizangPlayed || 0, remote.shizangPlayed || 0),
    shizangWon: Math.max(local.shizangWon || 0, remote.shizangWon || 0),
    shizangStreak: Math.max(local.shizangStreak || 0, remote.shizangStreak || 0),
    shizangMaxStreak: Math.max(local.shizangMaxStreak || 0, remote.shizangMaxStreak || 0),
    shizangGuessDist: mergedShizangDist,

    wenmaiPlayed: Math.max(local.wenmaiPlayed || 0, remote.wenmaiPlayed || 0),
    wenmaiWon: Math.max(local.wenmaiWon || 0, remote.wenmaiWon || 0),
    wenmaiStreak: Math.max(local.wenmaiStreak || 0, remote.wenmaiStreak || 0),
    wenmaiMaxStreak: Math.max(local.wenmaiMaxStreak || 0, remote.wenmaiMaxStreak || 0),

    solvedShizangIds: unionArray(local.solvedShizangIds, remote.solvedShizangIds),
    solvedWenmaiIds: unionArray(local.solvedWenmaiIds, remote.solvedWenmaiIds),
    collectedAchievements: unionArray(local.collectedAchievements, remote.collectedAchievements)
  };
}
