import { useState, useCallback, useEffect } from 'react';
import {
  InitResponse,
  SubmitScoreResponse,
  LobbyJoinResponse,
  LobbyStatusResponse,
  UserStats,
  GetDuelResponse,
  CreateDuelResponse,
} from '../../shared/types/api';

export const useGameApi = () => {
  const [stats, setStats] = useState<UserStats | null>(null);
  const [username, setUsername] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const init = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/init');
      const data: InitResponse = await res.json();
      if (data.type === 'init') {
        setStats(data.stats);
        setUsername(data.username);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const submitScore = useCallback(
    async (score: number, mode: 'SOLO' | 'LOBBY' | 'DUEL', result?: 'WIN' | 'LOSS') => {
      try {
        const res = await fetch('/api/submit-score', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ score, mode, result }),
        });
        const data: SubmitScoreResponse = await res.json();
        if (data.success) {
          setStats(data.newStats); // Update local stats
        }
      } catch (e) {
        console.error(e);
      }
    },
    []
  );

  const joinLobby = async (): Promise<LobbyJoinResponse | null> => {
    try {
      const res = await fetch('/api/lobby/join', { method: 'POST' });
      return await res.json();
    } catch (e) {
      return null;
    }
  };

  const checkLobby = async (): Promise<LobbyStatusResponse | null> => {
    try {
      const res = await fetch('/api/lobby/status');
      return await res.json();
    } catch (e) {
      return null;
    }
  };

  const createDuel = async (category: string): Promise<CreateDuelResponse | null> => {
    try {
      const res = await fetch('/api/duel/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category }),
      });
      return await res.json();
    } catch (e) {
      return null;
    }
  };

  const saveDuel = async (code: string, player1Score: number, category: string) => {
    await fetch('/api/save-duel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, player1Score, category }),
    });
  };

  const getDuel = async (code: string): Promise<GetDuelResponse | null> => {
    try {
      const res = await fetch('/api/get-duel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      return await res.json();
    } catch (e) {
      return null;
    }
  };

  const submitComment = async (score: number, category: string, mode: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/submit-comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ score, category, mode }),
      });
      const data = await res.json();
      return data.success;
    } catch (e) {
      return false;
    }
  };

  useEffect(() => {
    init();
  }, [init]);

  return {
    stats,
    username,
    loading,
    submitScore,
    joinLobby,
    checkLobby,
    createDuel,
    saveDuel,
    getDuel,
    submitComment,
  };
};
