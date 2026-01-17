import React, { useState, useEffect, useRef } from 'react';
import { useGameApi } from '../hooks/useGameApi';
import { getQuestions } from './utils';
import { DinoMascot } from './DinoMascot';
import './../index.css';

// --- Types ---
type GameMode = 'MENU' | 'CATEGORY_SELECT' | 'LOBBY_WAIT' | 'DUEL_menu' | 'DUEL_ENTER_CODE' | 'DUEL_GENERATE' | 'DUEL_WAITING_ROOM' | 'PLAYING' | 'GAME_OVER' | 'DUEL_RESULT';
type QuestionType = 'QUAD_TAP' | 'BINARY' | 'DRAG_DROP';

interface Question {
  id: number;
  category: string;
  type: QuestionType;
  question: string;
  options: string[];
  answer: string | string[];
  explanation: string;
}

// --- Icons ---
const IconTrophy = () => <span>🏆</span>;
const IconClock = () => <span>⏱️</span>;
const IconUsers = () => <span>👥</span>;
const IconSwords = () => <span>⚔️</span>;
const IconFlask = () => <span>🧪</span>;
const IconCode = () => <span>💻</span>;
const IconPop = () => <span>🍿</span>;

export const App = () => {
  const { 
    stats, username, submitScore, 
    joinLobby, checkLobby, 
    createDuel, saveDuel, getDuel, submitComment 
  } = useGameApi();
  
  // Game State
  const [mode, setMode] = useState<GameMode>('MENU');
  const [subMode, setSubMode] = useState<'SOLO' | 'LOBBY' | 'DUEL'>('SOLO');
  const [selectedCategory, setSelectedCategory] = useState<string>('SCIENCE');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  
  // Gameplay State
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [feedback, setFeedback] = useState<'CORRECT' | 'WRONG' | null>(null);
  const [sortOrder, setSortOrder] = useState<string[]>([]);
  
  // Lobby/Duel Specific
  const [lobbyPlayers, setLobbyPlayers] = useState<string[]>([]);
  const [duelCode, setDuelCode] = useState('');
  const [duelInput, setDuelInput] = useState('');
  const [duelShareUrl, setDuelShareUrl] = useState('');
  const [duelOpponentScore, setDuelOpponentScore] = useState<number | null>(null);
  const [duelOpponentName, setDuelOpponentName] = useState<string>('');

  // Mascot State
  const [mascotState, setMascotState] = useState<'IDLE' | 'HAPPY' | 'SAD'>('IDLE');

  // Refs
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // --- Helpers ---

  const showToast = (msg: string) => {
      setToastMessage(msg);
      setTimeout(() => setToastMessage(null), 3000);
  };

  const startGame = (gameMode: 'SOLO' | 'LOBBY' | 'DUEL', category: string, seed?: number) => {
    setSubMode(gameMode);
    setSelectedCategory(category); 
    setScore(0);
    setTimeLeft(60);
    setQIndex(0);
    
    // For lobby "ALL" means mixed, or we pick one. Let's say mixed for Lobby.
    const actualCategory = category === 'ALL' ? undefined : category;
    setQuestions(getQuestions(10, actualCategory, seed) as Question[]);
    
    setMode('PLAYING');
    setFeedback(null);
    setMascotState('IDLE');

    // Start Timer
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
            if (prev <= 1) {
                endGame(); // We need to break the loop here safely
                return 0;
            }
            return prev - 1;
        });
    }, 1000);
  };

  const endGame = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setMascotState('HAPPY'); // Always happy at end?
    
    if (subMode === 'DUEL' && duelOpponentScore !== null) {
        setMode('DUEL_RESULT');
        submitScore(score, subMode, score > duelOpponentScore ? 'WIN' : 'LOSS');
    } else {
        setMode('GAME_OVER');
        submitScore(score, subMode, 'WIN');
        
        // If we generated a duel (we are creator), save the result now
        if (subMode === 'DUEL' && duelCode) {
            saveDuel(duelCode, score, selectedCategory);
        }
    }
  };

  // Safe endGame wrapper for interval
  useEffect(() => {
     if (timeLeft === 0 && mode === 'PLAYING') {
         endGame();
     }
  }, [timeLeft, mode]);

  const handleAnswer = (ans: string | string[]) => {
    if (feedback) return;

    const currentQ = questions[qIndex];
    if (!currentQ) return;

    let isCorrect = false;
    if (Array.isArray(currentQ.answer)) {
        isCorrect = JSON.stringify(ans) === JSON.stringify(currentQ.answer);
    } else {
        isCorrect = ans === currentQ.answer;
    }

    setFeedback(isCorrect ? 'CORRECT' : 'WRONG');
    setMascotState(isCorrect ? 'HAPPY' : 'SAD');

    if (isCorrect) setScore((s) => s + 100 + (timeLeft * 2));

    setTimeout(() => {
        setFeedback(null);
        setMascotState('IDLE');
        if (qIndex < questions.length - 1) {
            setQIndex(qIndex + 1);
            setSortOrder([]);
        } else {
            endGame();
        }
    }, 1500);
  };

  // Lobby Polling
  useEffect(() => {
    if (mode === 'LOBBY_WAIT') {
        const poll = setInterval(async () => {
            const status = await checkLobby();
            if (status) {
                setLobbyPlayers(status.players);
                if (status.status === 'STARTING' || status.status === 'IN_GAME') {
                    startGame('LOBBY', 'ALL', status.startTime); 
                }
            }
        }, 1000);
        return () => { 
            clearInterval(poll);
        };
    }
  }, [mode]);


  // --- Renderers ---

  const renderToast = () => (
      toastMessage && (
          <div className="fixed px-6 py-3 text-white transform -translate-x-1/2 bg-gray-900 shadow-xl top-4 left-1/2 rounded-xl animate-bounce z-50">
              ✅ {toastMessage}
          </div>
      )
  );

  const renderMainMenu = () => (
    <div className="flex flex-col items-center justify-center w-full min-h-screen p-4 space-y-6 bg-blue-50">
         <div className="absolute top-4 left-4">
             <DinoMascot state="IDLE" />
         </div>

         <h1 className="text-5xl font-black text-center text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-yellow-500 drop-shadow-md transform -rotate-2">
            RUMBLE<br/>MANIA
        </h1>

        <div className="w-full max-w-sm p-4 bg-white bubbly-container">
            <div className="flex justify-between mb-4 font-bold text-gray-700">
                 <span className="flex items-center gap-2"><IconTrophy/> {stats?.wins || 0} Wins</span>
                 <span>HI: {stats?.highScore || 0}</span>
            </div>
            
            <div className="space-y-4">
                <button onClick={() => setMode('CATEGORY_SELECT')} 
                    className="w-full py-4 text-xl font-black text-white bg-blue-500 border-b-8 border-blue-700 rounded-xl squish-btn hover:bg-blue-400">
                    SOLO SPRINT 🏃
                </button>
                <button onClick={async () => {
                    setMode('LOBBY_WAIT');
                    await joinLobby();
                }} 
                    className="w-full py-4 text-xl font-black text-white bg-purple-500 border-b-8 border-purple-700 rounded-xl squish-btn hover:bg-purple-400">
                    LIVE LOBBY <IconUsers/>
                </button>
                <button onClick={() => setMode('DUEL_menu')} 
                    className="w-full py-4 text-xl font-black text-white bg-red-500 border-b-8 border-red-700 rounded-xl squish-btn hover:bg-red-400">
                    SOCIAL DUEL <IconSwords/>
                </button>
            </div>
        </div>
    </div>
  );

  const renderCategorySelect = () => (
      <div className="flex flex-col items-center justify-center w-full min-h-screen p-4 bg-blue-100">
          <div className="w-full max-w-sm p-6 bg-white bubbly-container">
              <h2 className="mb-6 text-2xl font-black text-center text-blue-600">SELECT CATEGORY</h2>
              <div className="space-y-3">
                  <button onClick={() => startGame('SOLO', 'SCIENCE')} className="flex items-center justify-center w-full gap-2 py-4 text-lg font-black text-white bg-green-500 border-b-8 border-green-700 rounded-xl squish-btn">
                      <IconFlask/> SCIENCE & NATURE
                  </button>
                  <button onClick={() => startGame('SOLO', 'CODING')} className="flex items-center justify-center w-full gap-2 py-4 text-lg font-black text-white bg-gray-800 border-b-8 border-black rounded-xl squish-btn">
                      <IconCode/> CODE & TECH
                  </button>
                  <button onClick={() => startGame('SOLO', 'POP_CULTURE')} className="flex items-center justify-center w-full gap-2 py-4 text-lg font-black text-white bg-pink-500 border-b-8 border-pink-700 rounded-xl squish-btn">
                      <IconPop/> POP CULTURE
                  </button>
              </div>
              <button onClick={() => setMode('MENU')} className="w-full mt-6 font-bold text-gray-400 underline">Back</button>
          </div>
      </div>
  );

  const renderDuelMenu = () => (
    <div className="flex flex-col items-center justify-center w-full min-h-screen p-4 bg-red-100">
        <div className="w-full max-w-sm p-6 bg-white bubbly-container">
            <h2 className="mb-6 text-3xl font-black text-center text-red-600">DUEL ZONE</h2>
            <div className="space-y-4">
                 <button onClick={() => setMode('DUEL_ENTER_CODE')} 
                    className="w-full py-4 text-xl font-black text-white bg-black border-b-8 border-gray-800 rounded-xl squish-btn">
                    ENTER CODE
                </button>
                <div className="flex items-center justify-center gap-2 opacity-50"><hr className="w-full"/><span>OR</span><hr className="w-full"/></div>
                <button onClick={() => setMode('DUEL_GENERATE')} 
                    className="w-full py-4 text-xl font-black text-white bg-red-500 border-b-8 border-red-700 rounded-xl squish-btn">
                    CREATE CHALLENGE
                </button>
            </div>
            <button onClick={() => setMode('MENU')} className="w-full mt-6 font-bold text-gray-400 underline">Back</button>
        </div>
    </div>
  );

  const renderDuelEnterCode = () => (
    <div className="flex flex-col items-center justify-center w-full min-h-screen p-4 bg-red-100">
         <div className="w-full max-w-sm p-6 bg-white bubbly-container">
            <h2 className="mb-2 text-2xl font-black text-center text-red-600">ENTER CODE</h2>
            <p className="mb-4 text-sm text-center text-gray-500">Enter the 4-digit code to fight!</p>
            
            <input 
                type="text" 
                maxLength={4}
                value={duelInput}
                onChange={(e) => setDuelInput(e.target.value)}
                className="w-full p-4 mb-4 text-3xl font-black text-center tracking-[10px] border-4 border-black rounded-xl focus:outline-none focus:border-red-500"
                placeholder="0000"
            />

            <button onClick={async () => {
                const res = await getDuel(duelInput);
                if (res && res.found) {
                    setDuelOpponentScore(res.score!);
                    setDuelOpponentName(res.player1!);
                    // Start game with same category
                    startGame('DUEL', res.category!, parseInt(duelInput));
                } else {
                    alert('Invalid Code!');
                }
            }} 
            disabled={duelInput.length !== 4}
            className="w-full py-3 font-black text-white bg-red-600 rounded-lg squish-btn disabled:opacity-50">
                FIND FIGHT
            </button>
            <button onClick={() => setMode('DUEL_menu')} className="w-full mt-6 font-bold text-gray-400 underline">Back</button>
         </div>
    </div>
  );

  const renderDuelGenerate = () => (
      <div className="flex flex-col items-center justify-center w-full min-h-screen p-4 bg-red-100">
          <div className="w-full max-w-sm p-6 bg-white bubbly-container">
              <h2 className="mb-4 text-xl font-black text-center text-red-600">PICK CATEGORY</h2>
               <div className="space-y-3">
                  {['SCIENCE', 'CODING', 'POP_CULTURE'].map(cat => (
                      <button key={cat} onClick={async () => {
                           const res = await createDuel(cat);
                           if (res) {
                               setDuelCode(res.code);
                               setDuelShareUrl(res.shareUrl);
                               setSelectedCategory(cat);
                               setMode('DUEL_WAITING_ROOM');
                           }
                      }} className="w-full py-3 font-bold text-white bg-red-500 border-b-4 border-red-700 rounded-xl squish-btn">
                          {cat}
                      </button>
                  ))}
               </div>
               <button onClick={() => setMode('DUEL_menu')} className="w-full mt-6 font-bold text-gray-400 underline">Back</button>
          </div>
      </div>
  );
  
  const renderDuelWaitingRoom = () => (
       <div className="flex flex-col items-center justify-center w-full min-h-screen p-4 bg-red-50">
            <h2 className="mb-6 text-2xl font-black text-center text-red-600">CHALLENGE READY</h2>
            <div className="w-full max-w-sm p-8 text-center bg-white bubbly-container">
                <p className="text-sm font-bold text-gray-400 uppercase">Your Code</p>
                <div className="py-4 text-6xl font-black text-gray-900 tracking-[10px]">{duelCode}</div>
                
                <div className="p-4 my-4 bg-gray-100 rounded-lg">
                    <p className="mb-2 text-xs text-gray-500">Share this link to challenge friends:</p>
                    <input readOnly value={duelShareUrl} className="w-full p-2 text-xs bg-white border border-gray-300 rounded"/>
                    <button 
                        onClick={() => {
                            navigator.clipboard.writeText(duelShareUrl);
                            showToast("Link Copied!");
                        }}
                        className="w-full py-2 mt-2 text-sm font-bold text-white bg-gray-800 rounded squish-btn"
                    >
                        COPY LINK
                    </button>
                </div>

                <div className="my-6 border-b-2 border-gray-100"></div>

                <button 
                    onClick={() => startGame('DUEL', selectedCategory, parseInt(duelCode))} // Creator plays seed
                    className="w-full py-4 text-xl font-black text-white bg-red-600 border-b-8 border-red-800 rounded-xl squish-btn"
                >
                    START MY ATTEMPT
                </button>
            </div>
       </div>
  );

  const renderLobbyWait = () => (
    <div className="flex flex-col items-center justify-center w-full min-h-screen p-4 bg-purple-100">
        <div className="w-full max-w-sm p-8 text-center bg-white bubbly-container">
            <h2 className="mb-4 text-2xl font-black animate-pulse">LOBBY WAITING...</h2>
            <div className="flex flex-wrap justify-center gap-2 mb-6">
                {lobbyPlayers.length === 0 && <span className="text-gray-400">Scanning frequency...</span>}
                {lobbyPlayers.map((p, i) => (
                    <span key={i} className="px-3 py-1 font-bold text-white bg-purple-500 rounded-full">{p}</span>
                ))}
            </div>
            <p className="font-mono text-xs text-gray-500">Need 3 players to start.</p>
            <button onClick={() => setMode('MENU')} className="mt-6 font-bold text-gray-400 underline">Cancel</button>
        </div>
    </div>
  );

  const renderGame = () => {
    const q = questions[qIndex];
    if (!q) return <div className="p-10 text-center font-black text-white bg-black">LOADING DATA...</div>;

    return (
        <div className="flex flex-col w-full min-h-screen bg-gray-100">
            {/* HUD */}
            <div className="flex items-center justify-between p-4 text-white bg-black shadow-lg">
                <div className="flex items-center gap-2 font-mono text-xl font-bold text-yellow-400">
                    <IconClock/> {timeLeft}s
                </div>
                <div className="text-2xl font-black tracking-widest text-center text-white">
                    {score}
                </div>
            </div>

            {/* Content */}
             <div className="flex-1 p-4 overflow-y-auto">
                 {/* Duel Info Banner */}
                 {subMode === 'DUEL' && duelOpponentScore !== null && (
                     <div className="p-2 mb-4 text-center text-white bg-red-600 rounded-lg">
                         BEAT {duelOpponentName}: {duelOpponentScore} PTS
                     </div>
                 )}

                 <div className="p-6 mb-6 text-center bg-white bubbly-container min-h-[200px] flex flex-col justify-center items-center relative overflow-visible">
                     
                     {/* Mascot Reaction */}
                     <div className="absolute -top-16 -right-4 z-30 transform scale-75">
                         <DinoMascot state={mascotState} />
                     </div>
                     
                     {/* Feedback Overlays */}
                    {feedback === 'CORRECT' && <div className="absolute z-20 font-black text-green-500 transform -rotate-12 bg-white border-4 border-black shadow-lg text-7xl rounded-3xl p-4">NICE!</div>}
                    {feedback === 'WRONG' && <div className="absolute z-20 font-black text-red-500 transform rotate-12 bg-white border-4 border-black shadow-lg text-7xl rounded-3xl p-4">OOPS!</div>}
                    
                    <span className="mb-2 text-xs font-bold tracking-widest text-gray-400 uppercase">{q.category.replace('_', ' ')}</span>
                    <h3 className="text-xl font-black leading-tight text-gray-800 md:text-2xl">{q.question}</h3>
                 </div>

                 <div className="grid w-full gap-3 pb-8">
                    {q.type === 'QUAD_TAP' && q.options.map((opt) => (
                        <button 
                            key={opt}
                            disabled={!!feedback}
                            onClick={() => handleAnswer(opt)}
                            className={`p-4 text-lg font-bold text-center border-b-4 rounded-xl squish-btn transition-colors
                                ${feedback && opt === q.answer ? 'bg-green-500 text-white border-green-700' : 
                                  feedback && opt !== q.answer ? 'bg-gray-300 text-gray-500 border-gray-400' : 
                                  'bg-white text-gray-800 border-gray-300 hover:border-gray-400'}
                            `}
                        >
                            {opt}
                        </button>
                    ))}
                    
                    {q.type === 'BINARY' && (
                        <div className="flex gap-4">
                            {q.options.map((opt) => (
                             <button 
                                key={opt}
                                disabled={!!feedback}
                                onClick={() => handleAnswer(opt)}
                                className={`flex-1 p-8 text-2xl font-black border-b-8 rounded-2xl squish-btn
                                    ${opt === 'True' || opt === 'Real' ? 'bg-green-500 border-green-700 text-white' : 'bg-red-500 border-red-700 text-white'}
                                `}
                             >
                                {opt}
                             </button>
                            ))}
                        </div>
                    )}
                    
                     {q.type === 'DRAG_DROP' && (
                        <div className="space-y-2">
                             <p className="mb-2 text-sm font-bold text-center text-gray-500">Tap options in the correct order:</p>
                             <div className="flex flex-wrap gap-2 mb-4 min-h-[50px]">
                                {sortOrder.map(item => (
                                    <span key={item} 
                                        className="px-3 py-1 font-bold text-white bg-blue-600 rounded-full cursor-pointer animate-pulse"
                                        onClick={() => setSortOrder(s => s.filter(i => i !== item))}
                                    >
                                        {item}
                                    </span>
                                ))}
                             </div>
                             {q.options.filter(o => !sortOrder.includes(o)).map(opt => (
                                 <button
                                    key={opt}
                                    onClick={() => {
                                        const newOrder = [...sortOrder, opt];
                                        setSortOrder(newOrder);
                                        if (newOrder.length === q.options.length) {
                                            handleAnswer(newOrder); // Auto-submit
                                        }
                                    }}
                                    className="w-full p-3 font-bold text-left bg-white border-2 border-gray-200 shadow-sm rounded-xl active:bg-blue-50"
                                >
                                    {sortOrder.length + 1}. {opt}
                                </button>
                             ))}
                        </div>
                    )}
                 </div>
            </div>
        </div>
    );
  };

  const renderDuelResult = () => {
    const isWinner = score > (duelOpponentScore || 0);

    return (
      <div className="flex flex-col items-center justify-center w-full min-h-screen p-4 bg-red-50">
           <h1 className="mb-2 text-5xl font-black text-center text-red-600">
               {isWinner ? 'VICTORY!' : 'DEFEATED'}
           </h1>
           <div className="w-full max-w-sm p-6 text-center bg-white bubbly-container">
               <div className="flex justify-between px-8 mb-6">
                   <div className="text-center">
                       <p className="text-xs text-gray-400">YOU</p>
                       <p className="text-4xl font-black">{score}</p>
                   </div>
                   <div className="text-center">
                        <p className="text-xs text-gray-400">{duelOpponentName}</p>
                        <p className="text-4xl font-black">{duelOpponentScore}</p>
                   </div>
               </div>
               
               <button onClick={async () => {
                  const success = await submitComment(score, selectedCategory, 'DUEL');
                  if (success) showToast('Result Shared!');
               }} className="w-full py-3 mb-3 font-bold text-white bg-blue-500 rounded-lg squish-btn">
                      SHARE RESULT
               </button>
               <button onClick={() => setMode('MENU')} className="w-full py-3 font-bold text-gray-500 hover:underline">
                   MAIN MENU
               </button>
           </div>
      </div>
    );
  };

  const renderGameOver = () => (
      <div className="flex flex-col items-center justify-center w-full min-h-screen p-4 bg-white">
          <h1 className="mb-2 text-6xl font-black text-center text-transparent bg-clip-text bg-gradient-to-tr from-yellow-400 to-orange-500 decoration-slice">
              GAME OVER
          </h1>
          <div className="p-8 mt-6 text-center bg-gray-50 bubbly-container w-80">
              <p className="text-gray-500 uppercase font-mono text-sm mb-2">Final Score</p>
              <p className="text-6xl font-black text-gray-900">{score}</p>

              {subMode === 'DUEL' && duelCode && (
                  <div className="p-3 my-4 bg-yellow-100 border-2 border-yellow-400 rounded-lg">
                      <p className="text-xs font-bold text-yellow-800">CHALLENGE CODE:</p>
                      <p className="text-3xl font-mono font-black">{duelCode}</p>
                  </div>
              )}
              
              <div className="mt-8 space-y-3">
                  <button onClick={() => setMode('MENU')} className="w-full py-3 font-bold text-white bg-gray-900 rounded-lg squish-btn">
                      MAIN MENU
                  </button>
                  <button onClick={async () => {
                     const success = await submitComment(score, selectedCategory, subMode);
                     if (success) showToast('Score Shared!');
                  }} className="w-full py-3 font-bold text-black border-2 border-black rounded-lg bg-yellow-400 squish-btn">
                      SHARE TO THREAD
                  </button>
              </div>
          </div>
      </div>
  );

  return (
      <>
          {renderToast()}
          {mode === 'MENU' && renderMainMenu()}
          {mode === 'CATEGORY_SELECT' && renderCategorySelect()}
          {mode === 'LOBBY_WAIT' && renderLobbyWait()}
          {mode === 'DUEL_menu' && renderDuelMenu()}
          {mode === 'DUEL_ENTER_CODE' && renderDuelEnterCode()}
          {mode === 'DUEL_GENERATE' && renderDuelGenerate()}
          {mode === 'DUEL_WAITING_ROOM' && renderDuelWaitingRoom()}
          {mode === 'DUEL_RESULT' && renderDuelResult()}
          {mode === 'PLAYING' && renderGame()}
          {mode === 'GAME_OVER' && renderGameOver()}
      </>
  );
};
