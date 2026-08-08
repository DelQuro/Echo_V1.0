#!/usr/bin/env node
// echo-bridge — connects the Echo web UI (running at http://localhost:3000) to
// your real IMAP/Exchange server.
//
// What it does:
//   1. Connects to your IMAP host (Gmail, Outlook, Fastmail, Yahoo, iCloud, etc.)
//   2. Pulls new messages from INBOX (and optional folder like Junk)
//   3. POSTs them to your local Echo server's /api/inbox/ingest
//      (the same local AI classifier that powers the UI scores them)
//   4. Polls /api/inbox/actions for things you do in the UI
//      (BlackHole, snooze, mark as News, etc.) and applies them to IMAP
//   5. Reports back via /api/inbox/ack so the UI knows what was applied
//
// Run it once with --config to create the config file, then `node bridge.mjs`.
//
// IMPORTANT: this is a real network client. It will connect to whatever IMAP
// server you point it at, with whatever credentials you give it. Read the
// README below before running it for the first time.

import { ImapFlow } from "imapflow";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const VERSION = "1.0.0";
const CONFIG_PATH = path.join(os.homedir(), ".echo-bridge.json");
const ECHO_BASE = process.env.ECHO_BASE || "http://localhost:3000";

function log(...args) { console.log("[echo-bridge]", ...args); }
function err(...args) { console.error("[echo-bridge]", ...args); }

async function loadConfig() {
  if (fs.existsSync(CONFIG_PATH)) {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  }
  return null;
}

async function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  log(`Wrote config to ${CONFIG_PATH} (mode 0600).`);
}

async function configure() {
  const rl = readline.createInterface({ input, output });
  log("Configuring echo-bridge. Press Ctrl-C any time to abort.");
  log("Your password is stored only on this machine, in " + CONFIG_PATH + ", with mode 0600.");
  const host = (await rl.question("IMAP host (e.g. imap.gmail.com, outlook.office365.com): ")).trim();
  const portStr = (await rl.question("IMAP port [993]: ")).trim();
  const port = Number(portStr || "993");
  const user = (await rl.question("IMAP username (your full email address): ")).trim();
  const pass = (await rl.question("IMAP password or app password: "));
  const secure = (port === 993);
  const folder = (await rl.question("Folder to sync [INBOX]: ")).trim() || "INBOX";
  const pollStr = (await rl.question("Poll interval in seconds [60]: ")).trim();
  const pollSeconds = Math.max(15, Number(pollStr || "60"));
  rl.close();
  const cfg = { host, port, user, pass, secure, folder, pollSeconds, createdAt: new Date().toISOString() };
  await saveConfig(cfg);
  log("Done. Run `node bridge.mjs` to start syncing.");
  log("");
  log("Provider notes:");
  log("  Gmail:    enable 2FA, then create an App password at myaccount.google.com/apppasswords");
  log("  Outlook:  use outlook.office365.com:993, account password (or app password if 2FA is on)");
  log("  iCloud:  generate an app-specific password at appleid.apple.com");
  log("  Yahoo:    generate an app password at login.yahoo.com/account/security");
  log("  Fastmail: use your normal app password; host is fastmail.com");
}

async function syncOnce(cfg) {
  const client = new ImapFlow({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure !== false,
    auth: { user: cfg.user, pass: cfg.pass },
    logger: false
  });
  await client.connect();
  const lock = await client.getMailboxLock(cfg.folder || "INBOX");
  try {
    // Last 50 messages by UID (descending)
    const status = await client.status(cfg.folder || "INBOX", { uidNext: true });
    const since = Math.max(1, (status.uidNext || 1) - 50);
    const uids: number[] = [];
    for await (const msg of client.fetch(`${since}:*`, { uid: true, envelope: true, source: true, flags: true, internalDate: true } as any)) {
      uids.push(msg.uid);
      if (uids.length >= 50) break;
    }
    uids.sort((a, b) => b - a);
    const batch: any[] = [];
    for (const uid of uids) {
      const msg = await client.fetchOne(String(uid), { uid: true, envelope: true, source: true, flags: true, internalDate: true } as any);
      if (!msg) continue;
      const env = msg.envelope || {};
      const from = env.from?.[0];
      const fromAddr = from ? `${from.mailbox}@${from.host}` : "unknown@local";
      const fromName = from?.name;
      const subject = env.subject || "(no subject)";
      const date = (msg.internalDate || new Date()).toISOString();
      const source = msg.source?.toString("utf8") || "";
      const body = extractBody(source);
      batch.push({
        id: `imap-${cfg.user}-${msg.uid}`,
        from: fromAddr,
        fromName,
        subject,
        body,
        date
      });
    }
    if (batch.length > 0) {
      const r = await fetch(`${ECHO_BASE}/api/inbox/ingest`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          emails: batch,
          account: cfg.user,
          host: cfg.host,
          user: cfg.user,
          version: VERSION
        })
      });
      const j = await r.json();
      log(`Synced ${batch.length} messages from ${cfg.host} (echo store: ${j.total ?? "?"}).`);
    } else {
      log(`No new messages on ${cfg.host}.`);
    }
  } finally {
    lock.release();
    await client.logout().catch(() => {});
  }
}

function extractBody(raw: string): string {
  if (!raw) return "";
  // Split headers / body
  const idx = raw.indexOf("\r\n\r\n");
  const body = idx >= 0 ? raw.slice(idx + 4) : raw;
  // Very simple body extraction: prefer text/plain
  const parts = body.split(/--[A-Za-z0-9_=-]+/g);
  for (const p of parts) {
    const m = p.match(/Content-Type:\s*text\/plain[^\n]*\r?\n\r?\n([\s\S]*?)(?=\r?\n--|$)/i);
    if (m && m[1]) return m[1].slice(0, 8000).trim();
  }
  // Fallback: strip HTML tags
  return body
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 8000);
}

async function applyActions(cfg) {
  const r = await fetch(`${ECHO_BASE}/api/inbox/actions`);
  const j = await r.json();
  const items: any[] = j.actions || [];
  if (items.length === 0) return;
  const client = new ImapFlow({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure !== false,
    auth: { user: cfg.user, pass: cfg.pass },
    logger: false
  });
  await client.connect();
  const acks: any[] = [];
  try {
    for (const it of items) {
      // id format: imap-<user>-<uid>
      const m = it.id.match(/^imap-(.+)-(\d+)$/);
      if (!m) { acks.push({ id: it.id, action: it.action, status: "error", detail: "id not in bridge format" }); continue; }
      const [, , uidStr] = m;
      const uid = Number(uidStr);
      try {
        if (it.action === "blackhole") {
          const target = it.target || "Echo/BlackHole";
          await ensureFolder(client, target);
          await client.messageMove(String(uid), target, { uid: true });
          acks.push({ id: it.id, action: it.action, status: "ok" });
        } else if (it.action === "move") {
          const target = it.target || "INBOX";
          await ensureFolder(client, target);
          await client.messageMove(String(uid), target, { uid: true });
          acks.push({ id: it.id, action: it.action, status: "ok" });
        } else if (it.action === "read") {
          await client.messageFlagsAdd(String(uid), ["\\Seen"], { uid: true });
          acks.push({ id: it.id, action: it.action, status: "ok" });
        } else if (it.action === "flag") {
          await client.messageFlagsAdd(String(uid), ["\\Flagged"], { uid: true });
          acks.push({ id: it.id, action: it.action, status: "ok" });
        } else {
          acks.push({ id: it.id, action: it.action, status: "error", detail: "unknown action" });
        }
      } catch (e: any) {
        acks.push({ id: it.id, action: it.action, status: "error", detail: String(e?.message || e) });
      }
    }
  } finally {
    await client.logout().catch(() => {});
  }
  if (acks.length > 0) {
    await fetch(`${ECHO_BASE}/api/inbox/ack`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ items: acks })
    });
    log(`Applied ${acks.filter(a => a.status === "ok").length}/${acks.length} actions.`);
  }
}

async function ensureFolder(client: any, name: string) {
  try {
    await client.mailboxOpen(name);
  } catch {
    await client.mailboxCreate(name);
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--config") || args.includes("-c")) {
    await configure();
    return;
  }
  if (args.includes("--help") || args.includes("-h")) {
    log("Usage:");
    log("  node bridge.mjs --config    Create / edit ~/.echo-bridge.json");
    log("  node bridge.mjs             Run the sync loop");
    log("  node bridge.mjs --once      Sync once and exit");
    log("  node bridge.mjs --actions   Apply queued UI actions once and exit");
    return;
  }

  const cfg = await loadConfig();
  if (!cfg) {
    log("No config found. Run `node bridge.mjs --config` first.");
    process.exit(1);
  }
  if (args.includes("--once")) {
    await syncOnce(cfg);
    return;
  }
  if (args.includes("--actions")) {
    await applyActions(cfg);
    return;
  }

  log(`Echo bridge v${VERSION} — syncing ${cfg.user}@${cfg.host} every ${cfg.pollSeconds}s.`);
  log(`Press Ctrl-C to stop.`);
  // Main loop
  const loop = async () => {
    try { await syncOnce(cfg); } catch (e: any) { err("sync error:", e?.message || e); }
    try { await applyActions(cfg); } catch (e: any) { err("action error:", e?.message || e); }
  };
  await loop();
  setInterval(loop, cfg.pollSeconds * 1000);
}

main().catch(e => { err(e); process.exit(1); });
