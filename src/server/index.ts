import express from 'express';
import {
  InitResponse,
  SubmitScoreRequest,
  SubmitScoreResponse,
  LobbyJoinResponse,
  LobbyStatusResponse,
  LobbyListResponse,
  CreateDuelRequest,
  CreateDuelResponse,
  DuelChallengeRequest,
  DuelChallengeResponse,
  UserStats,
  SaveDuelRequest,
  GetDuelResponse,
  SubmitCommentRequest,
} from '../shared/types/api';
import { redis, realtime, reddit, createServer, context, getServerPort } from '@devvit/web/server';
import { createPost } from './core/post';

const app = express();

app.use(express.json());

const router = express.Router();

// Helper to get user stats
async function getUserStats(username: string): Promise<UserStats> {
  const key = `user:${username}:stats`;
  const data = await redis.get(key);
  if (data) {
    return JSON.parse(data);
  }
  return { wins: 0, losses: 0, highScore: 0 };
}

// Helper to save user stats
async function saveUserStats(username: string, stats: UserStats): Promise<void> {
  const key = `user:${username}:stats`;
  await redis.set(key, JSON.stringify(stats));
}

router.get<{ postId: string }, InitResponse | { status: string; message: string }>(
  '/api/init',
  async (_req, res): Promise<void> => {
    const { postId } = context;

    if (!postId) {
      res.status(400).json({ status: 'error', message: 'postId missing' });
      return;
    }

    try {
      const username = (await reddit.getCurrentUsername()) || 'anonymous';
      const stats = await getUserStats(username);

      res.json({
        type: 'init',
        postId,
        username,
        stats,
      });
    } catch (error) {
      console.error('Init error:', error);
      res.status(500).json({ status: 'error', message: 'Internal Server Error' });
    }
  }
);

router.post<
  { postId: string },
  SubmitScoreResponse | { status: string; message: string },
  SubmitScoreRequest
>('/api/submit-score', async (req, res): Promise<void> => {
  try {
    const username = await reddit.getCurrentUsername();
    if (!username) {
      res.status(401).json({ status: 'error', message: 'Unauthorized' });
      return;
    }

    const { score, result } = req.body;
    const stats = await getUserStats(username);

    // Update basic stats
    if (score > stats.highScore) {
      stats.highScore = score;
    }
    if (result === 'WIN') stats.wins++;
    if (result === 'LOSS') stats.losses++;

    await saveUserStats(username, stats);

    res.json({ success: true, newStats: stats });
  } catch (error) {
    console.error('Submit Score error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to submit score' });
  }
});

// --- LOBBY SYSTEM (Realtime) ---
// Key: lobby:global (JSON containing player list and start time)
router.post('/api/lobby/join', async (_req, res): Promise<void> => {
  try {
    const username = await reddit.getCurrentUsername();
    if (!username) {
      res.status(401).json({ status: 'error', message: 'Unauthorized' });
      return;
    }

    const lobbyKey = 'lobby:global'; // Single global lobby for demo
    const lobbyDataStr = await redis.get(lobbyKey);
    let lobby = lobbyDataStr
      ? JSON.parse(lobbyDataStr)
      : { players: [], status: 'WAITING', startTime: 0 };

    // Clean up if stale
    const now = Date.now();
    if (lobby.status === 'FINISHED' || (lobby.startTime > 0 && now - lobby.startTime > 90000)) {
      lobby = { players: [], status: 'WAITING', startTime: 0 };
    }

    if (!lobby.players.includes(username)) {
      lobby.players.push(username);
      // Emit Realtime Event
      await realtime.send(lobbyKey, {
        type: 'PLAYER_JOINED',
        payload: { username, playerCount: lobby.players.length },
      });
    }

    // Start condition: 3 players
    if (lobby.players.length >= 3 && lobby.status === 'WAITING') {
      lobby.status = 'STARTING';
      lobby.startTime = now + 5000; // Start in 5 seconds

      await realtime.send(lobbyKey, {
        type: 'GAME_START',
        payload: { startTime: lobby.startTime },
      });
    }

    await redis.set(lobbyKey, JSON.stringify(lobby));

    // Add to active lobbies set (for discovery)
    await redis.set('active_lobbies', JSON.stringify(['global'])); // Simplified set behavior for now

    res.json({
      lobbyId: 'global',
      status: lobby.status,
      playerCount: lobby.players.length,
    } as LobbyJoinResponse);
  } catch (error) {
    console.error('Lobby Join Error:', error);
    res.status(500).json({ status: 'error', message: 'Lobby Error' });
  }
});

router.get('/api/lobby/status', async (_req, res): Promise<void> => {
  const lobbyKey = 'lobby:global';
  const lobbyDataStr = await redis.get(lobbyKey);
  const lobby = lobbyDataStr
    ? JSON.parse(lobbyDataStr)
    : { players: [], status: 'WAITING', startTime: 0 };

  res.json({
    lobbyId: 'global',
    status: lobby.status,
    players: lobby.players,
    startTime: lobby.startTime,
  } as LobbyStatusResponse);
});

// --- DUEL SYSTEM (Persistence) ---

router.post('/api/duel/create', async (req, res): Promise<void> => {
  try {
    const username = await reddit.getCurrentUsername();
    if (!username) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { category } = req.body as CreateDuelRequest;
    const code = Math.floor(1000 + Math.random() * 9000).toString();

    await redis.set(
      `duel:${code}`,
      JSON.stringify({
        creator: username,
        category,
        status: 'waiting',
        player1Score: null,
      })
    );

    res.json({
      code,
      shareUrl: `https://www.reddit.com/r/${context.subredditName}/comments/${context.postId}?duelCode=${code}`,
    });
  } catch (error) {
    console.error('Create Duel Error', error);
    res.status(500).json({ error: 'Failed to create duel' });
  }
});

router.post('/api/save-duel', async (req, res): Promise<void> => {
  try {
    const username = await reddit.getCurrentUsername();
    const { code, player1Score, category } = req.body as SaveDuelRequest;

    if (!username) {
      res.status(401).send({ status: 'error', message: 'Unauthorized' });
      return;
    }

    // We fetch existing to preserve creator if needed, or just overwrite/update
    // The requirement says "saves {code, player1Score, category} to Redis"
    // Ideally we update the existing record from 'create' step
    const existing = await redis.get(`duel:${code}`);
    let data = existing ? JSON.parse(existing) : {};

    data.player1 = username;
    data.score = player1Score; // Assuming player1 is the creator who plays first
    data.category = category;
    data.status = 'active';

    await redis.set(`duel:${code}`, JSON.stringify(data));

    res.json({ success: true });
  } catch (error) {
    console.error('Save Duel Error:', error);
    res.status(500).json({ status: 'error', message: 'Save Duel Error' });
  }
});

router.post('/api/get-duel', async (req, res): Promise<void> => {
  try {
    const { code } = req.body as { code: string };
    const data = await redis.get(`duel:${code}`);

    if (data) {
      const parsed = JSON.parse(data);
      res.json({
        found: true,
        score: parsed.score,
        category: parsed.category,
        player1: parsed.player1 || parsed.creator,
      } as GetDuelResponse);
    } else {
      res.json({ found: false } as GetDuelResponse);
    }
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Get Duel Error' });
  }
});

// --- SOCIAL SHARE ---
router.post('/api/submit-comment', async (req, res): Promise<void> => {
  try {
    const { score, category, mode } = req.body as SubmitCommentRequest;
    const username = await reddit.getCurrentUsername();
    const { postId, subredditName } = context;

    if (!username || !postId) {
      res.status(400).json({ status: 'error', message: 'Missing context' });
      return;
    }

    const commentText = `I just scored **${score}** points in **${category}** in RumbleMania (${mode})! 🏆\n\nCan you beat me? Play now!`;

    await reddit.submitComment({
      id: postId,
      text: commentText,
    });

    res.json({ success: true });
  } catch (error) {
    console.error('Comment Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to comment' });
  }
});

// Menu items
router.post('/internal/menu/post-create', async (_req, res): Promise<void> => {
  try {
    const post = await createPost();
    res.json({
      navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
    });
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    res.status(400).json({
      status: 'error',
      message: 'Failed to create post',
    });
  }
});

app.use(router);

const port = getServerPort();
const server = createServer(app);
server.on('error', (err) => console.error(`server error; ${err.stack}`));
server.listen(port);
