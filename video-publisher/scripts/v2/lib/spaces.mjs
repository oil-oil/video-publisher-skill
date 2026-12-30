import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { decodeEgoOutput } from "./ego-output.mjs";
import { isJobLockActive } from "./job-lock.mjs";

export const IN_PROGRESS_STATUSES = ["running", "inspecting", "paused_user", "blocked"];
export const LEGACY_COLLECT_SPACE = "oil-collect-publish";

export function collectJobSpaces(state, platforms) {
  const ids = [];
  const names = [];
  for (const platform of platforms) {
    const item = state.platforms?.[platform];
    if (!item) continue;
    if (item.taskSpaceId != null) ids.push(Number(item.taskSpaceId));
    if (item.taskSpaceName) names.push(item.taskSpaceName);
  }
  return { ids, names };
}

export function collectRetiredSpaces(state) {
  const ids = [];
  const names = [];
  for (const item of state.retiredSpaces || []) {
    if (item?.id != null) ids.push(Number(item.id));
    if (item?.name) names.push(item.name);
  }
  return { ids, names };
}

export function collectCompletedSpaces(stateRoot, exceptJobId = "") {
  const ids = [];
  const names = [];
  if (!stateRoot || !fs.existsSync(stateRoot)) return { ids, names };
  for (const entry of fs.readdirSync(stateRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === exceptJobId) continue;
    const jobDir = path.join(stateRoot, entry.name);
    if (isJobLockActive(jobDir)) continue;
    const statePath = path.join(jobDir, "state.json");
    if (!fs.existsSync(statePath)) continue;
    try {
      const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
      if (state.status !== "ready" && state.status !== "inspected") continue;
      const retired = collectRetiredSpaces(state);
      ids.push(...retired.ids);
      names.push(...retired.names);
      if (state.keepSpace === true) continue;
      const listed = collectJobSpaces(state, Object.keys(state.platforms || {}));
      ids.push(...listed.ids);
      names.push(...listed.names);
    } catch {
      // ignore unreadable leftover state
    }
  }
  return { ids, names };
}

export function collectProtectedSpaces(stateRoot, exceptJobId = "") {
  const ids = [];
  const names = [];
  if (!stateRoot || !fs.existsSync(stateRoot)) return { ids, names };
  for (const entry of fs.readdirSync(stateRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === exceptJobId) continue;
    const jobDir = path.join(stateRoot, entry.name);
    const lockActive = isJobLockActive(jobDir);
    const statePath = path.join(jobDir, "state.json");
    if (!fs.existsSync(statePath)) continue;
    try {
      const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
      const inProgress = lockActive || IN_PROGRESS_STATUSES.includes(state.status);
      const kept = state.keepSpace === true && (state.status === "ready" || state.status === "inspected");
      if (!inProgress && !kept) continue;
      const listed = collectJobSpaces(state, Object.keys(state.platforms || {}));
      ids.push(...listed.ids);
      names.push(...listed.names);
    } catch {
      // ignore unreadable leftover state
    }
  }
  return { ids, names };
}

export function uniqueIds(values) {
  return [...new Set((values || []).map(Number).filter(Number.isFinite))];
}

export function uniqueNames(values) {
  return [...new Set((values || []).map(value => String(value || "").trim()).filter(Boolean))];
}

export function shouldRotateSpaces(args, state) {
  if (args.cleanupOnly) return false;
  if (args.spaceName) return false;
  if (args.forceFreshSpace) return true;
  if (!args.freshSpace) return false;
  if (args.inspectOnly) return false;
  return !IN_PROGRESS_STATUSES.includes(state.status);
}

export function shouldCloseCurrentSpaces(args, state, { complete = false, incomingInProgress = false } = {}) {
  if (incomingInProgress && !args.cleanupOnly) return false;
  if (args.inspectOnly) return !incomingInProgress && args.keepSpace !== true && state.keepSpace !== true;
  if (args.cleanupOnly) {
    return complete === true && !IN_PROGRESS_STATUSES.includes(state.status);
  }
  if (args.keepSpace) return false;
  return complete === true;
}

export function buildSpaceName({ spaceName, spacePrefix, platform, taskSuffix, jobId, stamp }) {
  if (spaceName) return spaceName;
  const unique = stamp ? `-${stamp}` : "";
  return `${spacePrefix} ${platform} ${taskSuffix}-${jobId}${unique}`;
}

export function retireCurrentSpaces(state, platforms, observedAt = new Date().toISOString()) {
  state.retiredSpaces ||= [];
  for (const platform of platforms) {
    const item = state.platforms?.[platform];
    if (!item) continue;
    if (item.taskSpaceId == null && !item.taskSpaceName) continue;
    state.retiredSpaces.push({
      id: item.taskSpaceId ?? null,
      name: item.taskSpaceName || null,
      platform,
      retiredAt: observedAt,
    });
  }
  if (state.retiredSpaces.length > 80) state.retiredSpaces = state.retiredSpaces.slice(-80);
  return state.retiredSpaces;
}

export function spaceShouldClose(space, policy) {
  const name = String(space?.name || "");
  const id = space?.id;
  if (space?.ownership === "user") return false;
  if (policy.keepIds.has(id) || policy.keepNames.has(name)) return false;
  // Ego 会复用数字 ID；关闭操作必须匹配记录的名称。
  if (policy.closeNames.has(name)) return true;
  return (policy.prefixes || []).some(prefix => prefix && (name === prefix || name.startsWith(prefix)));
}

export function selectSpacesToClose(spaces, policy) {
  return (spaces || []).filter(space => spaceShouldClose(space, policy));
}

export function runEgoScript(script, command = process.env.VIDEO_PUBLISHER_V2_EGO_COMMAND || "ego-browser") {
  const isNodeScript = /\.(mjs|cjs|js)$/.test(command);
  const file = isNodeScript ? process.execPath : command;
  const args = isNodeScript ? [command] : ["nodejs"];
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { stdio: ["pipe", "pipe", "pipe"] });
    const stdout = [];
    const stderr = [];
    child.stdout.on("data", chunk => { stdout.push(chunk); });
    child.stderr.on("data", chunk => { stderr.push(chunk); });
    child.on("error", reject);
    child.on("close", code => resolve({ code: code ?? 1, stdout: decodeEgoOutput(stdout), stderr: decodeEgoOutput(stderr) }));
    child.stdin.end(script);
  });
}

export function spaceCleanupScript({ closeNames, keepIds, keepNames, prefixes }) {
  return `
const closeNames = new Set(${JSON.stringify(closeNames)});
const keepIds = new Set(${JSON.stringify(keepIds)});
const keepNames = new Set(${JSON.stringify(keepNames)});
const prefixes = ${JSON.stringify(prefixes)};
const spaces = await listTaskSpaces();
const closed = [];
for (const space of spaces || []) {
  const name = String(space.name || "");
  const id = space.id;
  if (space.ownership === "user") continue;
  if (keepIds.has(id) || keepNames.has(name)) continue;
  const stale = prefixes.some(prefix => prefix && (name === prefix || name.startsWith(prefix)));
  const explicit = closeNames.has(name);
  if (!stale && !explicit) continue;
  try {
    await completeTaskSpace(id, { keep: false });
    closed.push({ id, name });
  } catch (error) {
    closed.push({ id, name, error: String(error && error.message || error) });
  }
}
console.log("VIDEO_PUBLISHER_SPACE_CLEANUP:" + JSON.stringify({ closed }));
`;
}

export function buildCleanupPlan(args, state, { complete, userControl, inputChannelBroken = false, incomingInProgress = false }) {
  if (userControl || inputChannelBroken) return null;
  const selectedPlatforms = (args.platforms && args.platforms.length)
    ? args.platforms
    : Object.keys(state.platforms || {});
  const selectedCurrent = collectJobSpaces(state, selectedPlatforms);
  const allCurrent = collectJobSpaces(state, Object.keys(state.platforms || {}));
  const retired = collectRetiredSpaces(state);
  const stale = args.cleanupStaleSpaces
    ? collectCompletedSpaces(args.stateRoot, state.jobId || "")
    : { ids: [], names: [] };
  const protectedOther = collectProtectedSpaces(args.stateRoot, state.jobId || "");
  const closeCurrent = shouldCloseCurrentSpaces(args, state, { complete, incomingInProgress });
  const selectedIds = new Set(selectedCurrent.ids);
  const selectedNames = new Set(selectedCurrent.names);
  const keepIds = uniqueIds([
    ...allCurrent.ids.filter(id => !closeCurrent || !selectedIds.has(id)),
    ...protectedOther.ids,
  ]);
  const keepNames = uniqueNames([
    ...allCurrent.names.filter(name => !closeCurrent || !selectedNames.has(name)),
    ...protectedOther.names,
  ]);
  const protectedNames = new Set(keepNames);
  const closeNames = uniqueNames([
    ...(closeCurrent ? selectedCurrent.names : []),
    ...retired.names,
    ...stale.names,
    ...(args.cleanupStaleSpaces ? (args.cleanupNames || [LEGACY_COLLECT_SPACE]) : []),
  ]).filter(name => !protectedNames.has(name));
  const prefixes = args.cleanupStaleSpaces ? uniqueNames(args.cleanupPrefixes || []) : [];
  if (!closeNames.length && !prefixes.length) return null;
  return {
    closeNames,
    keepIds,
    keepNames,
    prefixes,
    closeCurrent,
  };
}

export async function cleanupTaskSpaces(options) {
  const result = await runEgoScript(spaceCleanupScript(options));
  const match = `${result.stdout}\n${result.stderr}`.match(/VIDEO_PUBLISHER_SPACE_CLEANUP:(\{.*\})/);
  return {
    ok: result.code === 0,
    closed: match ? JSON.parse(match[1]).closed : [],
    detail: result.stderr.trim().slice(-800),
  };
}

const MANUAL_HANDOFF_HOST_SOURCES = Object.freeze({
  xiaohongshu: "creator\\.xiaohongshu\\.com",
  douyin: "creator\\.douyin\\.com",
  bilibili: "member\\.bilibili\\.com",
  wechat_channels: "channels\\.weixin\\.qq\\.com",
  youtube: "studio\\.youtube\\.com|accounts\\.google\\.com",
});

export function buildManualHandoffTargets(args, state, { userControl = false, inputChannelBroken = false, closeCurrent = false } = {}) {
  if (args.inspectOnly || args.cleanupOnly || userControl || inputChannelBroken || closeCurrent || args.keepSpace !== true) {
    return [];
  }
  const selectedPlatforms = (args.platforms && args.platforms.length)
    ? args.platforms
    : Object.keys(state.platforms || {});
  const targets = [];
  for (const platform of selectedPlatforms) {
    const item = state.platforms?.[platform];
    if (!item || item.verdict?.ready !== true || !item.taskSpaceName) continue;
    targets.push({ platform, name: item.taskSpaceName });
  }
  return targets;
}

export function manualHandoffScript(targets) {
  return `
const targets = ${JSON.stringify(targets)};
const hostSources = ${JSON.stringify(MANUAL_HANDOFF_HOST_SOURCES)};
const releaseOnPage = () => {
  const g = window["__VIDEO_PUBLISHER_FINAL_GUARD__"];
  if (!g) return { ok: true, status: "missing" };
  if (g.armed !== true) return { ok: true, status: "already_disarmed" };
  if (Array.isArray(g.blockedAttempts) && g.blockedAttempts.length > 0) {
    return { ok: false, status: "dirty_guard", blockedAttempts: g.blockedAttempts.length };
  }
  const res = typeof g.releaseForManualHandoff === "function"
    ? g.releaseForManualHandoff()
    : typeof g.releaseForConfirmedPublish === "function"
      ? g.releaseForConfirmedPublish()
      : ((g.armed = false), { ok: true });
  return { ok: Boolean(res && res.ok), status: res && res.ok ? "released" : ((res && res.reason) || "failed") };
};
const spaces = await listTaskSpaces();
const byName = new Map((spaces || []).map(space => [String(space.name || ""), space]));
const released = [];
for (const target of targets) {
  const space = byName.get(String(target.name || ""));
  if (!space) {
    released.push({ platform: target.platform, name: target.name, ok: false, status: "space_not_found" });
    continue;
  }
  if (space.ownership === "user" || space.ownership === "agentDelegatedToUser") {
    released.push({ platform: target.platform, name: target.name, id: space.id ?? space.spaceId ?? null, ok: false, status: "user_control_skipped" });
    continue;
  }
  const hostRe = hostSources[target.platform] ? new RegExp(hostSources[target.platform]) : null;
  try {
    let outcome = { ok: false, status: "tab_not_found" };
    if (typeof useTaskSpace === "function") {
      const task = await useTaskSpace(space.name);
      const pages = typeof task?.pages === "function" ? await task.pages() : [];
      const page = pages.find(p => !hostRe || hostRe.test(String(typeof p.url === "function" ? p.url() : (p.url || ""))));
      if (page && typeof page.evaluate === "function") {
        outcome = await page.evaluate(releaseOnPage);
      }
    } else if (typeof useOrCreateTaskSpace === "function" && typeof listTabs === "function" && typeof js === "function") {
      await useOrCreateTaskSpace(space.name);
      const tabs = await listTabs();
      const tab = (tabs || []).find(t => !hostRe || hostRe.test(String(t.url || "")));
      if (tab) {
        if (typeof switchTab === "function") await switchTab(tab.targetId);
        outcome = await js(\`(\${releaseOnPage.toString()})()\`);
      }
    }
    released.push({ platform: target.platform, name: target.name, id: space.id ?? space.spaceId ?? null, ...outcome });
  } catch (error) {
    released.push({ platform: target.platform, name: target.name, id: space.id ?? space.spaceId ?? null, ok: false, status: "error", error: String(error && error.message || error) });
  }
}
console.log("VIDEO_PUBLISHER_GUARD_HANDOFF:" + JSON.stringify({ released }));
`;
}

export async function releaseReadyFinalGuards(targets) {
  if (!targets || !targets.length) return { ok: true, released: [], detail: "" };
  const result = await runEgoScript(manualHandoffScript(targets));
  const match = `${result.stdout}\n${result.stderr}`.match(/VIDEO_PUBLISHER_GUARD_HANDOFF:(\{.*\})/);
  return {
    ok: result.code === 0,
    released: match ? JSON.parse(match[1]).released : [],
    detail: result.stderr.trim().slice(-800),
  };
}
