import type { Server } from "http";
import { randomBytes, randomInt } from "crypto";
import { WebSocket, WebSocketServer } from "ws";
import {
  SICMIK_AVATARS,
  SICMIK_CODE_LENGTH,
  SICMIK_DEFAULT_SETTINGS,
  SICMIK_FAKE_MAX_LENGTH,
  SICMIK_MAX_PLAYERS,
  SICMIK_MIN_PLAYERS,
  SICMIK_MIXED_CATEGORY_ID,
  SICMIK_NAME_MAX_LENGTH,
  SICMIK_WS_PATH,
  cleanRoomCode,
  cleanText,
  isSicmikAvatar,
  lowercaseTr,
  sicmikRevealMs,
  type SicmikCategoryInfo,
  type SicmikErrorCode,
  type SicmikFinishReason,
  type SicmikOptionView,
  type SicmikPersonRef,
  type SicmikPhase,
  type SicmikPlayerStats,
  type SicmikRoomState,
  type SicmikRoundView,
  type SicmikServerMessage,
  type SicmikSettings,
} from "@shared/sicmik";
import {
  applySettingsPatch,
  buildOptions,
  isSameAnswer,
  isTooCloseToTruth,
  pickQuestions,
  scoreRound,
  type RoundOption,
} from "./game";
import {
  SICMIK_CATEGORIES,
  SICMIK_QUESTIONS,
  type SicmikCategory,
  type SicmikQuestion,
} from "./questions";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOBBY_GRACE_MS = 30_000;
const GAME_GRACE_MS = 120_000;
/** Answers auto-sent by the client as its visible timer hits zero still count. */
const LATE_ANSWER_GRACE_MS = 600;
const HEARTBEAT_MS = 20_000;
const MAX_ROOMS = 500;

const ERROR_MESSAGES: Record<SicmikErrorCode, string> = {
  ROOM_NOT_FOUND: "Bu kodla bir oda bulunamadı. Kodu kontrol et.",
  ROOM_FULL: `Oda dolu (en fazla ${SICMIK_MAX_PLAYERS} oyuncu).`,
  GAME_IN_PROGRESS: "Bu odada oyun devam ediyor. Oyun bitince tekrar dene.",
  NAME_REQUIRED: "Önce bir kullanıcı adı seç.",
  SESSION_EXPIRED: "Önceki odana tekrar bağlanılamadı; oda kapanmış olabilir.",
  SESSION_REPLACED: "Bu oyun başka bir sekmede açıldı.",
  NOT_HOST: "Bunu sadece oda sahibi yapabilir.",
  NOT_ENOUGH_PLAYERS: `Başlamak için en az ${SICMIK_MIN_PLAYERS} oyuncu gerekli.`,
  PLAYERS_NOT_READY: "Herkes hazır olmadan oyun başlatılamaz.",
  NO_QUESTIONS: "Bu kategoride henüz soru yok.",
  ANSWER_TOO_CLOSE: "Cevabı buldun ;) Başka bir cevapla diğerlerini sıçırt",
  ANSWER_TAKEN: "Bunu yazamazsın",
  EMPTY_ANSWER: "Boş cevap gönderilemez.",
  OWN_ANSWER: "Kendi cevabını seçemezsin.",
  INVALID: "Geçersiz istek.",
  SERVER_BUSY: "Sunucu şu an çok yoğun, biraz sonra tekrar dene.",
};

type Timer = ReturnType<typeof setTimeout>;

interface Player {
  id: string;
  token: string;
  name: string;
  color: number;
  avatar: string;
  ws: WebSocket | null;
  ready: boolean;
  score: number;
  stats: SicmikPlayerStats;
  leaveTimer: Timer | null;
}

interface Round {
  number: number;
  question: SicmikQuestion;
  /** Everyone present when the round began, so players who leave keep their names in the reveal. */
  people: Map<string, SicmikPersonRef>;
  fakes: Map<string, string>;
  options: RoundOption[] | null;
  votes: Map<string, string>;
  deltas: Record<string, number> | null;
}

interface Room {
  code: string;
  hostId: string;
  players: Map<string, Player>;
  settings: SicmikSettings;
  phase: SicmikPhase;
  questions: SicmikQuestion[];
  round: Round | null;
  phaseEndsAt: number | null;
  phaseTotalMs: number | null;
  timer: Timer | null;
  usedQuestionIds: Set<string>;
  finishReason: SicmikFinishReason | null;
}

interface Connection {
  ws: WebSocket;
  roomCode: string | null;
  playerId: string | null;
  alive: boolean;
}

type Message = Record<string, unknown>;

export interface SicmikServerOptions {
  questions?: readonly SicmikQuestion[];
  categories?: readonly SicmikCategory[];
  /** Length of one setting "second"; tests shrink it to run phases quickly. */
  msPerSecond?: number;
}

const emptyStats = (): SicmikPlayerStats => ({ correct: 0, fooledOthers: 0, gotFooled: 0 });

function clearLeaveTimer(player: Player) {
  if (player.leaveTimer) {
    clearTimeout(player.leaveTimer);
    player.leaveTimer = null;
  }
}

class SicmikHub {
  private readonly rooms = new Map<string, Room>();
  private readonly connections = new Map<WebSocket, Connection>();
  private readonly questions: readonly SicmikQuestion[];
  private readonly categories: SicmikCategoryInfo[];
  private readonly categoryIds: string[];
  private readonly msPerSecond: number;
  private readonly heartbeat: ReturnType<typeof setInterval>;

  constructor(options: SicmikServerOptions) {
    this.questions = options.questions ?? SICMIK_QUESTIONS;
    const categories = options.categories ?? SICMIK_CATEGORIES;
    this.categories = [
      {
        id: SICMIK_MIXED_CATEGORY_ID,
        label: "Karışık",
        emoji: "🎲",
        questionCount: this.questions.length,
      },
      ...categories.map((c) => ({
        id: c.id,
        label: c.label,
        emoji: c.emoji,
        questionCount: this.questions.filter((q) => q.category === c.id).length,
      })),
    ];
    this.categoryIds = this.categories.map((c) => c.id);
    this.msPerSecond = options.msPerSecond ?? 1000;
    this.heartbeat = setInterval(() => this.checkHeartbeats(), HEARTBEAT_MS);
    this.heartbeat.unref?.();
  }

  attach(ws: WebSocket) {
    const conn: Connection = { ws, roomCode: null, playerId: null, alive: true };
    this.connections.set(ws, conn);
    ws.on("pong", () => {
      conn.alive = true;
    });
    ws.on("message", (raw) => this.onMessage(conn, raw.toString()));
    ws.on("close", () => this.onClose(conn));
    ws.on("error", () => ws.terminate());
  }

  dispose() {
    clearInterval(this.heartbeat);
    for (const room of Array.from(this.rooms.values())) this.destroyRoom(room);
    for (const ws of Array.from(this.connections.keys())) ws.terminate();
  }

  // ─── Transport ────────────────────────────────────────────────────────────

  private checkHeartbeats() {
    for (const conn of Array.from(this.connections.values())) {
      if (!conn.alive) {
        conn.ws.terminate();
        continue;
      }
      conn.alive = false;
      try {
        conn.ws.ping();
      } catch {
        conn.ws.terminate();
      }
    }
  }

  private send(ws: WebSocket | null, msg: SicmikServerMessage) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  private error(ws: WebSocket, code: SicmikErrorCode) {
    this.send(ws, { type: "error", code, message: ERROR_MESSAGES[code] });
  }

  private broadcast(room: Room) {
    for (const player of Array.from(room.players.values())) {
      if (player.ws) this.send(player.ws, { type: "state", state: this.viewFor(room, player.id) });
    }
  }

  private onMessage(conn: Connection, raw: string) {
    let msg: Message;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return;
      msg = parsed as Message;
    } catch {
      return;
    }
    conn.alive = true;

    switch (msg.type) {
      case "ping":
        this.send(conn.ws, { type: "pong" });
        return;
      case "create":
        this.handleCreate(conn, msg);
        return;
      case "join":
        this.handleJoin(conn, msg);
        return;
      case "resume":
        this.handleResume(conn, msg);
        return;
      case "leave":
        this.detach(conn);
        this.send(conn.ws, { type: "left" });
        return;
    }

    const ctx = this.context(conn);
    if (!ctx) return;
    const { room, player } = ctx;
    switch (msg.type) {
      case "update_settings":
        this.handleSettings(room, player, msg);
        return;
      case "set_ready":
        if (room.phase !== "lobby" || room.hostId === player.id) return;
        player.ready = msg.ready === true;
        this.broadcast(room);
        return;
      case "start":
        this.handleStart(room, player);
        return;
      case "submit_fake":
        this.handleFake(room, player, msg);
        return;
      case "vote":
        this.handleVote(room, player, msg);
        return;
      case "next":
        if (room.hostId !== player.id) return this.error(player.ws!, "NOT_HOST");
        if (room.phase === "reveal") this.afterReveal(room);
        return;
      case "back_to_lobby":
        this.handleBackToLobby(room, player);
        return;
    }
  }

  private onClose(conn: Connection) {
    this.connections.delete(conn.ws);
    const ctx = this.context(conn);
    if (!ctx) return;
    const { room, player } = ctx;
    player.ws = null;
    clearLeaveTimer(player);
    const grace =
      room.phase === "lobby" || room.phase === "finished" ? LOBBY_GRACE_MS : GAME_GRACE_MS;
    player.leaveTimer = setTimeout(() => {
      player.leaveTimer = null;
      this.removePlayer(room, player.id);
    }, grace);
    if (!this.checkProgress(room)) this.broadcast(room);
  }

  /** The room and player this socket currently speaks for, if any. */
  private context(conn: Connection): { room: Room; player: Player } | null {
    if (!conn.roomCode || !conn.playerId) return null;
    const room = this.rooms.get(conn.roomCode);
    const player = room?.players.get(conn.playerId);
    if (!room || !player || player.ws !== conn.ws) return null;
    return { room, player };
  }

  /** Leaves whatever room the socket is in, immediately. */
  private detach(conn: Connection) {
    const ctx = this.context(conn);
    conn.roomCode = null;
    conn.playerId = null;
    if (ctx) this.removePlayer(ctx.room, ctx.player.id);
  }

  // ─── Lobby ────────────────────────────────────────────────────────────────

  private makeCode(): string {
    let code = "";
    do {
      code = Array.from(
        { length: SICMIK_CODE_LENGTH },
        () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
      ).join("");
    } while (this.rooms.has(code));
    return code;
  }

  private addPlayer(room: Room, conn: Connection, name: string, avatar: unknown): Player {
    const others = Array.from(room.players.values());
    const usedColors = new Set(others.map((p) => p.color));
    let color = 0;
    while (usedColors.has(color)) color++;
    const freeAvatars = SICMIK_AVATARS.filter((a) => !others.some((p) => p.avatar === a));
    const player: Player = {
      id: randomBytes(6).toString("hex"),
      token: randomBytes(16).toString("hex"),
      name,
      color,
      avatar: isSicmikAvatar(avatar) ? avatar : freeAvatars[randomInt(freeAvatars.length)],
      ws: conn.ws,
      ready: false,
      score: 0,
      stats: emptyStats(),
      leaveTimer: null,
    };
    room.players.set(player.id, player);
    conn.roomCode = room.code;
    conn.playerId = player.id;
    this.send(conn.ws, {
      type: "session",
      code: room.code,
      playerId: player.id,
      token: player.token,
    });
    return player;
  }

  private handleCreate(conn: Connection, msg: Message) {
    const name = cleanText(msg.name, SICMIK_NAME_MAX_LENGTH);
    if (!name) return this.error(conn.ws, "NAME_REQUIRED");
    if (this.rooms.size >= MAX_ROOMS) return this.error(conn.ws, "SERVER_BUSY");
    this.detach(conn);

    const room: Room = {
      code: this.makeCode(),
      hostId: "",
      players: new Map(),
      settings: { ...SICMIK_DEFAULT_SETTINGS },
      phase: "lobby",
      questions: [],
      round: null,
      phaseEndsAt: null,
      phaseTotalMs: null,
      timer: null,
      usedQuestionIds: new Set(),
      finishReason: null,
    };
    this.rooms.set(room.code, room);
    const host = this.addPlayer(room, conn, name, msg.avatar);
    room.hostId = host.id;
    host.ready = true;
    this.broadcast(room);
  }

  private handleJoin(conn: Connection, msg: Message) {
    const name = cleanText(msg.name, SICMIK_NAME_MAX_LENGTH);
    if (!name) return this.error(conn.ws, "NAME_REQUIRED");
    const room = this.rooms.get(cleanRoomCode(msg.code));
    if (!room) return this.error(conn.ws, "ROOM_NOT_FOUND");
    const current = this.context(conn);
    if (current?.room === room) return this.broadcast(room);
    if (room.phase !== "lobby") return this.error(conn.ws, "GAME_IN_PROGRESS");
    if (room.players.size >= SICMIK_MAX_PLAYERS) return this.error(conn.ws, "ROOM_FULL");
    this.detach(conn);
    this.addPlayer(room, conn, name, msg.avatar);
    this.broadcast(room);
  }

  private handleResume(conn: Connection, msg: Message) {
    const room = this.rooms.get(cleanRoomCode(msg.code));
    const player = room?.players.get(String(msg.playerId ?? ""));
    if (!room || !player || typeof msg.token !== "string" || player.token !== msg.token) {
      return this.error(conn.ws, "SESSION_EXPIRED");
    }
    if (conn.playerId !== player.id) this.detach(conn);

    const previous = player.ws;
    if (previous && previous !== conn.ws) {
      const previousConn = this.connections.get(previous);
      if (previousConn) {
        previousConn.roomCode = null;
        previousConn.playerId = null;
      }
      this.error(previous, "SESSION_REPLACED");
    }
    clearLeaveTimer(player);
    player.ws = conn.ws;
    conn.roomCode = room.code;
    conn.playerId = player.id;
    if (!this.checkProgress(room)) this.broadcast(room);
  }

  private handleSettings(room: Room, player: Player, msg: Message) {
    if (room.hostId !== player.id) return this.error(player.ws!, "NOT_HOST");
    if (room.phase !== "lobby") return;
    room.settings = applySettingsPatch(room.settings, msg.settings, this.categoryIds);
    this.broadcast(room);
  }

  private handleStart(room: Room, player: Player) {
    const ws = player.ws!;
    if (room.hostId !== player.id) return this.error(ws, "NOT_HOST");
    if (room.phase !== "lobby") return;
    const players = Array.from(room.players.values());
    if (players.length < SICMIK_MIN_PLAYERS) return this.error(ws, "NOT_ENOUGH_PLAYERS");
    if (players.some((p) => p.id !== room.hostId && !p.ready)) {
      return this.error(ws, "PLAYERS_NOT_READY");
    }

    const { categoryId, rounds } = room.settings;
    const pool =
      categoryId === SICMIK_MIXED_CATEGORY_ID
        ? this.questions
        : this.questions.filter((q) => q.category === categoryId);
    if (pool.length === 0) return this.error(ws, "NO_QUESTIONS");
    if (pool.every((q) => room.usedQuestionIds.has(q.id))) {
      for (const q of pool) room.usedQuestionIds.delete(q.id);
    }
    room.questions = pickQuestions(pool, rounds, room.usedQuestionIds);
    for (const q of room.questions) room.usedQuestionIds.add(q.id);

    room.finishReason = null;
    for (const p of players) {
      p.score = 0;
      p.stats = emptyStats();
    }
    this.startRound(room, 1);
  }

  private handleBackToLobby(room: Room, player: Player) {
    if (room.hostId !== player.id) return this.error(player.ws!, "NOT_HOST");
    if (room.phase !== "finished") return;
    this.clearTimer(room);
    room.phase = "lobby";
    room.round = null;
    room.questions = [];
    room.finishReason = null;
    room.phaseEndsAt = null;
    room.phaseTotalMs = null;
    for (const p of Array.from(room.players.values())) {
      p.score = 0;
      p.stats = emptyStats();
      p.ready = p.id === room.hostId;
    }
    this.broadcast(room);
  }

  private removePlayer(room: Room, playerId: string) {
    if (this.rooms.get(room.code) !== room) return;
    const player = room.players.get(playerId);
    if (!player) return;
    clearLeaveTimer(player);
    room.players.delete(playerId);
    if (room.players.size === 0) return this.destroyRoom(room);

    if (room.hostId === playerId) {
      const remaining = Array.from(room.players.values());
      const nextHost = remaining.find((p) => p.ws) ?? remaining[0];
      room.hostId = nextHost.id;
      nextHost.ready = true;
    }

    const midGame = room.phase === "writing" || room.phase === "voting" || room.phase === "reveal";
    if (midGame && room.players.size < SICMIK_MIN_PLAYERS) {
      return this.finish(room, "not_enough_players");
    }
    if (!this.checkProgress(room)) this.broadcast(room);
  }

  private destroyRoom(room: Room) {
    this.clearTimer(room);
    for (const player of Array.from(room.players.values())) clearLeaveTimer(player);
    this.rooms.delete(room.code);
  }

  // ─── Game flow ────────────────────────────────────────────────────────────

  private isLive(room: Room) {
    return this.rooms.get(room.code) === room;
  }

  private clearTimer(room: Room) {
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
  }

  private setPhase(
    room: Room,
    phase: SicmikPhase,
    durationMs: number,
    onEnd: () => void,
    graceMs = 0,
  ) {
    this.clearTimer(room);
    room.phase = phase;
    room.phaseEndsAt = Date.now() + durationMs;
    room.phaseTotalMs = durationMs;
    room.timer = setTimeout(() => {
      room.timer = null;
      onEnd();
    }, durationMs + graceMs);
    this.broadcast(room);
  }

  private startRound(room: Room, number: number) {
    const people = new Map<string, SicmikPersonRef>();
    for (const p of Array.from(room.players.values())) {
      people.set(p.id, { id: p.id, name: p.name, color: p.color, avatar: p.avatar });
    }
    room.round = {
      number,
      question: room.questions[number - 1],
      people,
      fakes: new Map(),
      options: null,
      votes: new Map(),
      deltas: null,
    };
    this.setPhase(
      room,
      "writing",
      room.settings.writeSeconds * this.msPerSecond,
      () => this.endWriting(room),
      LATE_ANSWER_GRACE_MS,
    );
  }

  private endWriting(room: Room) {
    const round = room.round;
    if (!this.isLive(room) || room.phase !== "writing" || !round) return;
    round.options = buildOptions({
      answer: round.question.answer,
      fakes: Array.from(round.fakes, ([playerId, text]) => ({ playerId, text })),
    });
    if (round.fakes.size === 0) return this.reveal(room, round);
    this.setPhase(
      room,
      "voting",
      room.settings.voteSeconds * this.msPerSecond,
      () => this.endVoting(room),
      LATE_ANSWER_GRACE_MS,
    );
  }

  private endVoting(room: Room) {
    const round = room.round;
    if (!this.isLive(room) || room.phase !== "voting" || !round) return;
    this.reveal(room, round);
  }

  private reveal(room: Room, round: Round) {
    const result = scoreRound(round.options ?? [], round.votes);
    for (const [playerId, delta] of Object.entries(result.deltas)) {
      const player = room.players.get(playerId);
      if (player) player.score += delta;
    }
    for (const voterId of Array.from(round.votes.keys())) {
      const voter = room.players.get(voterId);
      if (!voter) continue;
      if (result.correctVoterIds.includes(voterId)) voter.stats.correct++;
      else voter.stats.gotFooled++;
    }
    for (const { authorId } of result.fooled) {
      const author = room.players.get(authorId);
      if (author) author.stats.fooledOthers++;
    }
    round.deltas = result.deltas;
    const picked = new Set(round.votes.values());
    const fooledOptions = (round.options ?? []).filter((o) => !o.correct && picked.has(o.id)).length;
    this.setPhase(
      room,
      "reveal",
      (sicmikRevealMs(fooledOptions) * this.msPerSecond) / 1000,
      () => this.afterReveal(room),
    );
  }

  private afterReveal(room: Room) {
    const round = room.round;
    if (!this.isLive(room) || room.phase !== "reveal" || !round) return;
    if (round.number >= room.questions.length) this.finish(room, "completed");
    else this.startRound(room, round.number + 1);
  }

  private finish(room: Room, reason: SicmikFinishReason) {
    this.clearTimer(room);
    room.phase = "finished";
    room.finishReason = reason;
    room.phaseEndsAt = null;
    room.phaseTotalMs = null;
    this.broadcast(room);
  }

  /** Ends writing/voting early once every connected player is done. */
  private checkProgress(room: Room): boolean {
    const round = room.round;
    if (!round || (room.phase !== "writing" && room.phase !== "voting")) return false;
    const active = Array.from(room.players.values()).filter((p) => p.ws);
    if (active.length === 0) return false;
    if (room.phase === "writing" && active.every((p) => round.fakes.has(p.id))) {
      this.endWriting(room);
      return true;
    }
    if (room.phase === "voting" && active.every((p) => round.votes.has(p.id))) {
      this.endVoting(room);
      return true;
    }
    return false;
  }

  private handleFake(room: Room, player: Player, msg: Message) {
    const round = room.round;
    if (room.phase !== "writing" || !round || round.fakes.has(player.id)) return;
    const ws = player.ws!;
    const text = lowercaseTr(cleanText(msg.text, SICMIK_FAKE_MAX_LENGTH));
    if (!text) return this.error(ws, "EMPTY_ANSWER");
    const truths = [round.question.answer, ...(round.question.alternatives ?? [])];
    if (isTooCloseToTruth(text, truths)) return this.error(ws, "ANSWER_TOO_CLOSE");
    if (Array.from(round.fakes.values()).some((other) => isSameAnswer(text, other))) {
      return this.error(ws, "ANSWER_TAKEN");
    }
    round.fakes.set(player.id, text);
    if (!this.checkProgress(room)) this.broadcast(room);
  }

  private handleVote(room: Room, player: Player, msg: Message) {
    const round = room.round;
    if (room.phase !== "voting" || !round?.options || round.votes.has(player.id)) return;
    const option = round.options.find((o) => o.id === msg.optionId);
    if (!option) return this.error(player.ws!, "INVALID");
    if (option.authorIds.includes(player.id)) return this.error(player.ws!, "OWN_ANSWER");
    round.votes.set(player.id, option.id);
    if (!this.checkProgress(room)) this.broadcast(room);
  }

  // ─── Views ────────────────────────────────────────────────────────────────

  private viewFor(room: Room, viewerId: string): SicmikRoomState {
    const inRound =
      room.phase === "writing" || room.phase === "voting" || room.phase === "reveal";
    const round = inRound ? room.round : null;
    return {
      code: room.code,
      youId: viewerId,
      hostId: room.hostId,
      phase: room.phase,
      settings: { ...room.settings },
      categories: this.categories,
      players: Array.from(room.players.values(), (p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        avatar: p.avatar,
        isHost: p.id === room.hostId,
        ready: p.id === room.hostId || p.ready,
        connected: p.ws !== null,
        score: p.score,
        submitted: round?.fakes.has(p.id) ?? false,
        voted: round?.votes.has(p.id) ?? false,
        stats: { ...p.stats },
      })),
      timer:
        room.phaseEndsAt !== null && room.phaseTotalMs !== null
          ? {
              remainingMs: Math.max(0, room.phaseEndsAt - Date.now()),
              totalMs: room.phaseTotalMs,
            }
          : null,
      round: round ? this.roundView(room, round, viewerId) : null,
      finishReason: room.finishReason,
    };
  }

  private roundView(room: Room, round: Round, viewerId: string): SicmikRoundView {
    const revealed = room.phase === "reveal";
    const person = (id: string): SicmikPersonRef =>
      round.people.get(id) ?? { id, name: "Ayrılan oyuncu", color: 0, avatar: "👻" };
    const votes = Array.from(round.votes);
    const options = round.options?.map((o): SicmikOptionView => {
      const view: SicmikOptionView = { id: o.id, text: o.text, mine: o.authorIds.includes(viewerId) };
      if (!revealed) return view;
      return {
        ...view,
        correct: o.correct,
        authors: o.authorIds.map(person),
        voters: votes.filter(([, optionId]) => optionId === o.id).map(([id]) => person(id)),
      };
    });
    return {
      number: round.number,
      total: room.questions.length,
      prompt: round.question.prompt,
      categoryId: round.question.category,
      yourFake: round.fakes.get(viewerId) ?? null,
      yourVote: round.votes.get(viewerId) ?? null,
      options: options ?? null,
      answer: revealed ? lowercaseTr(round.question.answer) : null,
      deltas: revealed ? { ...(round.deltas ?? {}) } : null,
    };
  }
}

export function setupSicmik(server: Server, options: SicmikServerOptions = {}) {
  const hub = new SicmikHub(options);
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 4096 });
  server.on("upgrade", (request, socket, head) => {
    if (request.url?.split("?")[0] !== SICMIK_WS_PATH) return;
    wss.handleUpgrade(request, socket, head, (ws) => hub.attach(ws));
  });
  return {
    close() {
      hub.dispose();
      wss.close();
    },
  };
}
