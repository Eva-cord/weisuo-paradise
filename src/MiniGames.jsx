import React, { useState, useEffect, useRef } from 'react';
import { soundManager } from './SoundManager';

// ─── 遊戲定義資料 ───
const GAME_META = {
  cafe: {
    title: '拿鐵拉花挑戰',
    subtitle: '在陶瓷杯中注入完美比例的溫熱牛奶，拉出心形或鬱金香拉花。',
    emoji: '☕',
    instructions: '按住【INJECT 牛奶】按鈕注入奶泡，在計量條達到綠色 Perfect 區間 (85% - 95%) 時放開！注入期間，可以用滑鼠在咖啡杯中左右快速擺動，或是點擊【晃動拉花杯】按鈕來拉出漂亮圖案。',
    bgGradient: 'linear-gradient(135deg, #2c1b12, #180d07)',
  },
  library: {
    title: '圖書平衡疊疊樂',
    subtitle: '考驗專注度與平衡感，在空廊桌上將厚重圖書疊得高聳平穩。',
    emoji: '📚',
    instructions: '書本會在上方懸空左右晃動。按下【空白鍵】或【點擊畫面】即可釋放書本落下。書本必須疊在下方書本的重心範圍內，否則整疊書會開始傾斜甚至倒塌！目標成功堆疊 6 本書。',
    bgGradient: 'linear-gradient(135deg, #1e293b, #0f172a)',
  },
  track: {
    title: '暮色跨欄障礙跑',
    subtitle: '伴隨夕陽晚風在跑道上奔馳，飛躍一個個橘黃色的跨欄。',
    emoji: '🏃',
    instructions: '你的小木偶會沿著暮色跑道自動往前奔跑。當跨欄靠近時，按下【空白鍵】或【點擊畫面】進行跳躍！撞到跨欄會導致木偶絆倒損失分數。跑完 100 公尺即可到達終點！',
    bgGradient: 'linear-gradient(135deg, #3b0764, #120024)',
  },
  'music-room': {
    title: '音符節奏鼓手',
    subtitle: '在充滿回音的排練室，跟隨輕快節奏敲擊完美的鼓點。',
    emoji: '🥁',
    instructions: '圓形音符會沿著左、中、右三條軌道從上方落下。當音符到達底部的發光判定圈時，按下鍵盤對應的【S】、【D】、【F】鍵（或直接點擊下方發光的圓圈）！完美合拍能獲得 Perfect 評價並累積連擊！',
    bgGradient: 'linear-gradient(135deg, #022c22, #00120b)',
  },
  courtyard: {
    title: '許願池幸運投幣',
    subtitle: '將發光的幸運金幣投向庭院水池中央的銅碗，許下浪漫心願。',
    emoji: '🪙',
    instructions: '調整拋物線投幣！【第一次點擊畫面】鎖定左右擺動的投擲角度，【第二次點擊畫面】鎖定上下起伏的力道並射出金幣。共有 3 枚金幣，成功投進中央碗中 2 次即可獲得上上籤許願獎勵！',
    bgGradient: 'linear-gradient(135deg, #062f4f, #001020)',
  }
};

export function MiniGameModal({ activeGame, onClose, onComplete, characterName }) {
  const [gameState, setGameState] = useState('intro'); // 'intro' | 'playing' | 'results'
  const [score, setScore] = useState(0);
  const [maxScore, setMaxScore] = useState(100);
  const [resultsData, setResultsData] = useState({ grade: 'A', text: '', stats: [] });

  if (!activeGame || !GAME_META[activeGame]) return null;
  const meta = GAME_META[activeGame];

  const handleStartGame = () => {
    soundManager.playClick();
    setGameState('playing');
  };

  const handleFinishGame = (finalScore, finalMax, statsArray, gradeVal, feedbackText) => {
    setScore(finalScore);
    setMaxScore(finalMax);
    setResultsData({
      grade: gradeVal,
      text: feedbackText,
      stats: statsArray
    });

    if (gradeVal === 'S' || gradeVal === 'A' || gradeVal === 'B') {
      soundManager.playGameSuccess();
    } else {
      soundManager.playGameFailure();
    }
    setGameState('results');
  };

  const handleClaimAndClose = () => {
    soundManager.playClick();
    if (onComplete) {
      onComplete(score, maxScore, resultsData.grade);
    }
    onClose();
  };

  return (
    <div className="minigame-modal-backdrop" onClick={(e) => e.target.classList.contains('minigame-modal-backdrop') && onClose()}>
      <div className="minigame-container" style={{ background: meta.bgGradient }}>
        {/* Header */}
        <header className="minigame-header">
          <div className="minigame-title-area">
            <span className="minigame-emoji-icon">{meta.emoji}</span>
            <div>
              <h3>{meta.title}</h3>
              <p>{characterName ? `與 ${characterName} 共同挑戰中` : meta.subtitle}</p>
            </div>
          </div>
          <button type="button" className="minigame-close-btn" onClick={onClose} title="關閉遊戲">✕</button>
        </header>

        {/* Body */}
        <div className="minigame-body">
          {gameState === 'intro' && (
            <div className="minigame-intro">
              <span className="minigame-intro-icon">{meta.emoji}</span>
              <h4>{meta.title}</h4>
              <p>{meta.instructions}</p>
              <button type="button" className="minigame-start-btn" onClick={handleStartGame}>
                開始挑戰 ✦
              </button>
            </div>
          )}

          {gameState === 'playing' && (
            <ActiveGameRenderer
              gameId={activeGame}
              onFinish={handleFinishGame}
              soundManager={soundManager}
            />
          )}

          {gameState === 'results' && (
            <div className="minigame-results">
              <span className="results-grade">{resultsData.grade}</span>
              <h4 className="results-title">{score} / {maxScore} 分</h4>
              <p className="results-desc">{resultsData.text}</p>
              
              <div className="results-stats">
                {resultsData.stats.map((st, idx) => (
                  <div key={idx} className="stat-box">
                    <span className={`stat-val ${st.highlight ? 'highlight' : ''}`}>{st.value}</span>
                    <span className="stat-lbl">{st.label}</span>
                  </div>
                ))}
              </div>

              <div className="results-actions">
                <button type="button" className="secondary-action-btn" onClick={() => setGameState('playing')}>
                  重新挑戰 🔄
                </button>
                <button type="button" className="minigame-start-btn" onClick={handleClaimAndClose}>
                  {characterName ? `增加與 ${characterName} 的親密度 🤝` : '領取評價並返回 ✦'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── 遊戲路由器 ───
function ActiveGameRenderer({ gameId, onFinish }) {
  switch (gameId) {
    case 'cafe':
      return <CafeGame onFinish={onFinish} />;
    case 'library':
      return <LibraryGame onFinish={onFinish} />;
    case 'track':
      return <TrackGame onFinish={onFinish} />;
    case 'music-room':
      return <MusicGame onFinish={onFinish} />;
    case 'courtyard':
      return <CourtyardGame onFinish={onFinish} />;
    default:
      return <div>遊戲加載中...</div>;
  }
}

/* ============================================================
   1. ☕ 玻璃咖啡角：拿鐵拉花挑戰 (Latte Art)
   ============================================================ */
function CafeGame({ onFinish }) {
  const [fillLevel, setFillLevel] = useState(0);
  const [wobbleCount, setWobbleCount] = useState(0);
  const [isPouring, setIsPouring] = useState(false);
  const pourIntervalRef = useRef(null);
  const lastWobbleTimeRef = useRef(0);
  const cupRef = useRef(null);
  const milkDropsRef = useRef([]);
  const canvasRef = useRef(null);

  // 鍵盤或晃動檢測
  const triggerWobble = () => {
    const now = Date.now();
    if (now - lastWobbleTimeRef.current > 100) { // 防抖
      setWobbleCount(c => c + 1);
      lastWobbleTimeRef.current = now;
      soundManager.playClick();
      
      // 產生牛奶晃動拉花點
      if (isPouring) {
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.random() * 40 * (fillLevel / 100);
        milkDropsRef.current.push({
          x: 100 + Math.cos(angle) * dist,
          y: 100 + Math.sin(angle) * dist,
          r: Math.random() * 8 + 4
        });
        drawLatteArt();
      }

      // 杯子震動動畫
      if (cupRef.current) {
        cupRef.current.style.transform = `scale(1.03) translate(${(Math.random()-0.5)*10}px, ${(Math.random()-0.5)*10}px)`;
        setTimeout(() => {
          if (cupRef.current) cupRef.current.style.transform = 'none';
        }, 100);
      }
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === ' ' || e.key === 'd') {
        e.preventDefault();
        triggerWobble();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPouring, fillLevel]);

  const drawLatteArt = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    
    // 清空並重新繪製濃縮咖啡底色
    ctx.clearRect(0, 0, 200, 200);
    ctx.fillStyle = '#451a03'; // 濃縮咖啡深棕
    ctx.fillRect(0, 0, 200, 200);

    // 漸層奶泡底
    const radGrd = ctx.createRadialGradient(100, 100, 5, 100, 100, 95);
    radGrd.addColorStop(0, '#5f371a');
    radGrd.addColorStop(0.7, '#451a03');
    radGrd.addColorStop(1, '#2d1102');
    ctx.fillStyle = radGrd;
    ctx.fillRect(0, 0, 200, 200);

    // 繪製拉花印記
    ctx.fillStyle = '#fffdf6'; // 奶泡白
    milkDropsRef.current.forEach((drop) => {
      ctx.beginPath();
      ctx.arc(drop.x, drop.y, drop.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // 根據搖晃次數和高度動態畫拉花圖案
    if (fillLevel > 20) {
      ctx.fillStyle = 'rgba(255, 253, 246, 0.95)';
      ctx.strokeStyle = 'rgba(255, 253, 246, 0.95)';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';

      if (wobbleCount >= 10) {
        // 鬱金香花瓣
        ctx.beginPath();
        // 底部花瓣
        ctx.arc(100, 120, 25, 0, Math.PI, false);
        // 中部花瓣
        ctx.arc(100, 100, 20, 0, Math.PI, false);
        // 頂部尖端
        ctx.moveTo(100, 130);
        ctx.lineTo(100, 60);
        ctx.stroke();
        
        ctx.beginPath();
        ctx.arc(100, 75, 15, 0, Math.PI, false);
        ctx.fill();
      } else if (wobbleCount >= 4) {
        // 愛心
        ctx.beginPath();
        ctx.moveTo(100, 125);
        ctx.bezierCurveTo(70, 95, 70, 65, 100, 85);
        ctx.bezierCurveTo(130, 65, 130, 95, 100, 125);
        ctx.fill();
      } else {
        // 綠葉或圓形奶泡
        ctx.beginPath();
        ctx.ellipse(100, 100, 15 + wobbleCount * 3, 30 + fillLevel * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  useEffect(() => {
    drawLatteArt();
  }, [fillLevel, wobbleCount]);

  const startPouring = () => {
    soundManager.init();
    setIsPouring(true);
    pourIntervalRef.current = setInterval(() => {
      setFillLevel((level) => {
        const next = level + 1.5;
        if (next >= 100) {
          stopPouring(100);
          return 100;
        }
        
        // 隨著注入，自動往中心增加牛奶點
        milkDropsRef.current.push({
          x: 100 + (Math.random() - 0.5) * 20,
          y: 100 + (Math.random() - 0.5) * 20,
          r: Math.random() * 5 + 3 + next * 0.1
        });

        return next;
      });
    }, 30);
  };

  const stopPouring = (forcedLevel = null) => {
    if (pourIntervalRef.current) {
      clearInterval(pourIntervalRef.current);
      pourIntervalRef.current = null;
    }
    setIsPouring(false);

    const finalLevel = forcedLevel !== null ? forcedLevel : fillLevel;
    evaluateResults(finalLevel, wobbleCount);
  };

  const evaluateResults = (level, wobbles) => {
    let scoreVal = 0;
    let grade = 'C';
    let text = '';
    let pattern = '未成形';

    const isPerfectVolume = level >= 85 && level <= 95;
    
    if (level < 50) {
      scoreVal = Math.round(level * 0.8);
      grade = 'D';
      text = '牛奶倒太少囉！杯子還很空，沒辦法做出漂亮的拉花。';
    } else if (level >= 98) {
      scoreVal = 40;
      grade = 'F';
      text = '慘了！牛奶溢出來灑在桌子上了！拉花徹底失敗。';
      pattern = '咖啡滿溢 (悲劇)';
    } else {
      // 正常倒入量
      const volumeScore = isPerfectVolume ? 50 : 30; // 容量滿分 50
      const wobbleScore = Math.min(wobbles * 5, 50); // 搖晃滿分 50
      scoreVal = volumeScore + wobbleScore;

      if (scoreVal >= 90) {
        grade = 'S';
        pattern = '金牌經典鬱金香 🌷';
        text = '太驚人了！牛奶比例無懈可擊，拉花層次立體分明，這杯拿鐵簡直是殿堂級藝術品！';
      } else if (scoreVal >= 80) {
        grade = 'A';
        pattern = '濃情告白愛心 ❤️';
        text = '非常優秀！注入量控制得恰到好處，愛心飽滿圓潤，讓人看了心跳加速！';
      } else if (scoreVal >= 65) {
        grade = 'B';
        pattern = '暖心萌萌綠葉 🍃';
        text = '做得很不錯！奶泡滑順，樹葉輪廓清晰，是一杯讓人感到溫暖的好咖啡。';
      } else {
        grade = 'C';
        pattern = '太極圓形奶泡 ⚪';
        text = '容量合格，不過拉花稍微缺少了一點搖晃晃動的筆觸。多加練習一定會更熟練！';
      }
    }

    onFinish(scoreVal, 100, [
      { label: '拉花圖案', value: pattern },
      { label: '晃動次數', value: `${wobbles} 次` },
      { label: '注入奶泡量', value: `${Math.round(level)}%`, highlight: isPerfectVolume }
    ], grade, text);
  };

  return (
    <div className="cafe-game-wrap">
      <div className="latte-canvas-container" ref={cupRef}>
        <canvas ref={canvasRef} width="200" height="200" className="latte-canvas-art" />
      </div>

      <div className="cafe-controls">
        <div className="pour-meter-bar">
          <div className="pour-target-zone" />
          <div className="pour-meter-fill" style={{ width: `${fillLevel}%` }} />
        </div>
        
        <p className="wobble-hint-text">
           Perfect 區間：85% - 95% | 晃動次數：{wobbleCount}
        </p>

        <button
          type="button"
          className="pour-btn animate-perfect-glow"
          onMouseDown={startPouring}
          onMouseUp={() => stopPouring()}
          onMouseLeave={() => isPouring && stopPouring()}
          onTouchStart={startPouring}
          onTouchEnd={() => stopPouring()}
        >
          {isPouring ? '注入中... 放開停止' : '按住注入牛奶泡 🥛'}
        </button>

        <button type="button" className="secondary-action-btn" onClick={triggerWobble}>
          👋 晃動拉花杯（或按空白鍵/方向鍵）
        </button>
      </div>
    </div>
  );
}

/* ============================================================
   2. 📚 圖書館窗廊：圖書平衡疊疊樂 (Book Stacker)
   ============================================================ */
function LibraryGame({ onFinish }) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const [stackedCount, setStackedCount] = useState(0);

  // 遊戲實體數據 Ref，避免 React 狀態更新延遲導致 Canvas 掉幀
  const gameStateRef = useRef({
    books: [], // 已經疊上去的書本
    activeBook: null, // 當前擺動的書本
    craneX: 200,
    craneSpeed: 3.5,
    craneDir: 1,
    tableY: 280,
    isGameOver: false,
    tiltAngle: 0,
    totalBooks: 6,
    score: 0
  });

  const activeBookWidth = 90;
  const activeBookHeight = 20;

  const initGame = () => {
    gameStateRef.current = {
      books: [],
      activeBook: {
        x: 200 - activeBookWidth / 2,
        y: 60,
        w: activeBookWidth,
        h: activeBookHeight,
        color: '#3b82f6',
        title: '時間簡史',
        isFalling: false,
        vy: 0
      },
      craneX: 200,
      craneSpeed: 3.5,
      craneDir: 1,
      tableY: 280,
      isGameOver: false,
      tiltAngle: 0,
      totalBooks: 6,
      score: 0
    };
    setStackedCount(0);
  };

  const spawnNextBook = () => {
    const titles = ['百年孤寂', '傲慢與偏見', '小王子', '第二性', '追憶似水年華', '微縮美學'];
    const colors = ['#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444', '#14b8a6'];
    const count = gameStateRef.current.books.length;
    
    if (count >= gameStateRef.current.totalBooks) {
      endGame(true);
      return;
    }

    const speedMultiplier = 1 + count * 0.25;
    gameStateRef.current.craneSpeed = 3.5 * speedMultiplier;
    gameStateRef.current.activeBook = {
      x: gameStateRef.current.craneX - activeBookWidth / 2,
      y: 60,
      w: activeBookWidth,
      h: activeBookHeight,
      color: colors[count % colors.length],
      title: titles[count % titles.length],
      isFalling: false,
      vy: 0
    };
  };

  const handleDrop = () => {
    const state = gameStateRef.current;
    if (state.isGameOver || !state.activeBook || state.activeBook.isFalling) return;
    state.activeBook.isFalling = true;
    state.activeBook.vy = 8; // 下落速度
    soundManager.playClick();
  };

  const endGame = (isSuccess) => {
    const state = gameStateRef.current;
    state.isGameOver = true;
    
    const count = state.books.length;
    let scoreVal = count * 16.6; // 每本 16.6 分，6本滿分 100
    if (isSuccess) scoreVal = 100;
    scoreVal = Math.min(Math.round(scoreVal), 100);

    let grade = 'C';
    let text = '';
    
    if (isSuccess) {
      grade = 'S';
      text = '天生平衡大師！6 本厚重的大部頭鉅著堆疊得紋絲不動，圖書館長都要為你的精準度起立鼓掌！';
    } else if (count >= 4) {
      grade = 'A';
      text = '做得真棒！書塔雖然最後搖晃傾倒了，但你成功疊起了大部分的書籍，平衡感相當敏銳。';
    } else if (count >= 2) {
      grade = 'B';
      text = '還不錯，成功堆疊了幾本書。下次釋放時可以更加注意對齊下方的中軸線喔！';
    } else {
      grade = 'C';
      text = '哎呀，書本剛落下來就失去平衡倒塌了。深呼吸，放鬆心情，重新抓準落下的時機吧！';
    }

    onFinish(scoreVal, 100, [
      { label: '成功堆疊', value: `${count} 本` },
      { label: '極限高度', value: `${count * 20} mm` },
      { label: '書塔狀態', value: isSuccess ? '完美平衡 ⚖️' : '重心偏移倒塌 💥', highlight: isSuccess }
    ], grade, text);
  };

  useEffect(() => {
    initGame();
    let animFrameId;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const updatePhysics = () => {
      const state = gameStateRef.current;
      if (state.isGameOver) return;

      // 1. 吊臂擺動
      if (state.activeBook && !state.activeBook.isFalling) {
        state.craneX += state.craneSpeed * state.craneDir;
        if (state.craneX > 350) {
          state.craneX = 350;
          state.craneDir = -1;
        } else if (state.craneX < 50) {
          state.craneX = 50;
          state.craneDir = 1;
        }
        state.activeBook.x = state.craneX - state.activeBook.w / 2;
      }

      // 2. 書本下落
      if (state.activeBook && state.activeBook.isFalling) {
        state.activeBook.y += state.activeBook.vy;
        
        // 計算判定 Y 值 (桌子或最上面的書)
        let targetY = state.tableY;
        let baseBook = null;

        if (state.books.length > 0) {
          baseBook = state.books[state.books.length - 1];
          targetY = baseBook.y;
        }

        // 碰撞檢測 (落到目標平面)
        if (state.activeBook.y + state.activeBook.h >= targetY) {
          state.activeBook.y = targetY - state.activeBook.h;
          
          // 檢測是否落在下方物體的寬度範圍內
          const bookX = state.activeBook.x;
          const bookW = state.activeBook.w;
          let baseLeft = 0;
          let baseRight = 400;

          if (baseBook) {
            baseLeft = baseBook.x;
            baseRight = baseBook.x + baseBook.w;
          } else {
            // 桌子範圍
            baseLeft = 80;
            baseRight = 320;
          }

          const overlapLeft = Math.max(bookX, baseLeft);
          const overlapRight = Math.min(bookX + bookW, baseRight);
          const overlapW = overlapRight - overlapLeft;

          if (overlapW > 15) { // 有足夠的重疊面積，堆疊成功
            soundManager.playHit();
            
            // 計算重心偏移量
            const bookCenter = bookX + bookW / 2;
            const baseCenter = baseBook ? (baseBook.x + baseBook.w / 2) : 200;
            const offset = bookCenter - baseCenter;
            
            // 重心偏移累加到傾斜角
            state.tiltAngle += offset * 0.04;
            
            // 將當前書加入已堆疊清單
            state.books.push(state.activeBook);
            setStackedCount(state.books.length);

            // 如果傾斜太嚴重，書塔倒塌
            if (Math.abs(state.tiltAngle) > 1.2) {
              endGame(false);
            } else {
              state.activeBook = null;
              setTimeout(() => {
                spawnNextBook();
              }, 400);
            }
          } else {
            // 沒疊上去，摔落
            soundManager.playHit();
            endGame(false);
          }
        }
      }
    };

    const draw = () => {
      const state = gameStateRef.current;
      ctx.clearRect(0, 0, 400, 320);

      // 背景裝飾 (圖書館拱窗與斜光)
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, 400, 320);

      const grad = ctx.createLinearGradient(0, 0, 400, 320);
      grad.addColorStop(0, 'rgba(59, 130, 246, 0.08)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0.9)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 400, 320);

      // 書廊斜光線
      ctx.fillStyle = 'rgba(251, 191, 36, 0.04)';
      ctx.beginPath();
      ctx.moveTo(320, 0);
      ctx.lineTo(400, 0);
      ctx.lineTo(180, 320);
      ctx.lineTo(80, 320);
      ctx.fill();

      // 1. 繪製起重懸掛線與吊臂
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(200, 0);
      ctx.lineTo(state.craneX, 40);
      ctx.stroke();

      ctx.fillStyle = '#4b5563';
      ctx.beginPath();
      ctx.arc(state.craneX, 40, 6, 0, Math.PI * 2);
      ctx.fill();

      if (state.activeBook && !state.activeBook.isFalling) {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.moveTo(state.craneX, 40);
        ctx.lineTo(state.craneX, state.activeBook.y);
        ctx.stroke();
      }

      // 2. 繪製圖書館書桌底座
      ctx.fillStyle = '#854d0e'; // 實木桌
      ctx.fillRect(80, state.tableY, 240, 16);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(80, state.tableY + 16, 240, 24); // 桌腳立體感

      // 3. 繪製已經疊上去的書塔（套用重心傾斜扭曲效果）
      ctx.save();
      // 傾斜旋轉中心設定在桌子中央
      ctx.translate(200, state.tableY);
      ctx.rotate(state.tiltAngle * 0.1);
      ctx.translate(-200, -state.tableY);

      state.books.forEach((book) => {
        ctx.fillStyle = book.color;
        // 畫書本主體
        ctx.fillRect(book.x, book.y, book.w, book.h);
        
        // 書脊金線裝飾
        ctx.fillStyle = 'rgba(251, 191, 36, 0.8)';
        ctx.fillRect(book.x + 4, book.y, 3, book.h);
        ctx.fillRect(book.x + book.w - 7, book.y, 3, book.h);

        // 書名文字
        ctx.fillStyle = '#ffffff';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(book.title, book.x + book.w / 2, book.y + book.h / 2);
      });
      ctx.restore();

      // 4. 繪製正在擺動或下落的書本
      if (state.activeBook) {
        const book = state.activeBook;
        ctx.fillStyle = book.color;
        ctx.fillRect(book.x, book.y, book.w, book.h);

        ctx.fillStyle = 'rgba(251, 191, 36, 0.8)';
        ctx.fillRect(book.x + 4, book.y, 3, book.h);
        ctx.fillRect(book.x + book.w - 7, book.y, 3, book.h);

        ctx.fillStyle = '#ffffff';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(book.title, book.x + book.w / 2, book.y + book.h / 2);
      }
    };

    const loop = () => {
      updatePhysics();
      draw();
      if (!gameStateRef.current.isGameOver) {
        animFrameId = requestAnimationFrame(loop);
      }
    };

    // 開始動畫循環
    animFrameId = requestAnimationFrame(loop);

    const handleKeyDown = (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleDrop();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div className="music-game-wrap" ref={containerRef}>
      <div className="game-canvas-container">
        <div className="game-canvas-hud">
          <span className="hud-item">已疊起：{stackedCount} / 6 本</span>
          <span className="hud-item">傾斜度：{Math.min(Math.round(Math.abs(gameStateRef.current.tiltAngle)*100), 100)}%</span>
        </div>
        <canvas
          ref={canvasRef}
          width="400"
          height="320"
          className="game-canvas"
          onClick={handleDrop}
        />
      </div>
      <p className="wobble-hint-text">點擊畫面或按【空白鍵】釋放書籍，考驗對齊中軸！</p>
    </div>
  );
}

/* ============================================================
   3. 🏃 暮色跑道：暮色跨欄障礙跑 (Track Runner)
   ============================================================ */
function TrackGame({ onFinish }) {
  const canvasRef = useRef(null);
  const [distance, setDistance] = useState(0);

  const gameStateRef = useRef({
    distanceRun: 0,
    targetDistance: 100,
    playerY: 200,
    playerVy: 0,
    isJumping: false,
    gravity: 0.8,
    hurdles: [], // 障礙物列表 { x, w, h, passed }
    spawnTimer: 0,
    collisions: 0,
    isGameOver: false,
    groundY: 200,
    animTime: 0
  });

  const jump = () => {
    const state = gameStateRef.current;
    if (state.isGameOver || state.isJumping) return;
    state.playerVy = -11.5; // 跳躍初速度
    state.isJumping = true;
    soundManager.playJump();
  };

  useEffect(() => {
    let animFrameId;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    gameStateRef.current = {
      distanceRun: 0,
      targetDistance: 100,
      playerY: 200,
      playerVy: 0,
      isJumping: false,
      gravity: 0.8,
      hurdles: [],
      spawnTimer: 30, // 首個障礙延遲
      collisions: 0,
      isGameOver: false,
      groundY: 200,
      animTime: 0
    };

    const update = () => {
      const state = gameStateRef.current;
      if (state.isGameOver) return;

      state.animTime += 1;
      
      // 1. 累加奔跑距離
      state.distanceRun += 0.22;
      setDistance(Math.min(Math.round(state.distanceRun), state.targetDistance));

      if (state.distanceRun >= state.targetDistance) {
        state.isGameOver = true;
        evaluateResults();
        return;
      }

      // 2. 玩家跳躍物理
      if (state.isJumping) {
        state.playerY += state.playerVy;
        state.playerVy += state.gravity;
        
        if (state.playerY >= state.groundY) {
          state.playerY = state.groundY;
          state.isJumping = false;
          state.playerVy = 0;
        }
      }

      // 3. 跨欄生成與移動 (隨著距離靠近終點，停止生成新跨欄)
      if (state.distanceRun < state.targetDistance - 15) {
        state.spawnTimer--;
        if (state.spawnTimer <= 0) {
          state.hurdles.push({
            x: 480,
            w: 12,
            h: 24,
            passed: false
          });
          // 隨機間隔 70 - 130 幀
          state.spawnTimer = 75 + Math.random() * 60;
        }
      }

      // 移動跨欄並進行碰撞檢測
      state.hurdles.forEach((hurdle) => {
        hurdle.x -= 4.8; // 跑道滾動速度

        // 碰撞框 (玩家 X 固定在 80, 寬度 16, 高度 32)
        const playerX = 80;
        const playerW = 16;
        const playerH = 32;

        const isColliding = 
          hurdle.x < playerX + playerW &&
          hurdle.x + hurdle.w > playerX &&
          state.playerY + playerH > state.groundY + 32 - hurdle.h;

        if (isColliding && !hurdle.passed) {
          state.collisions++;
          hurdle.passed = true; // 防止重複扣分
          soundManager.playHit();
          
          // 畫面震動反饋
          if (canvas) {
            canvas.style.transform = 'translateX(-8px)';
            setTimeout(() => canvas.style.transform = 'none', 80);
          }
        }

        // 標記安全通過
        if (hurdle.x + hurdle.w < playerX && !hurdle.passed) {
          hurdle.passed = true;
        }
      });

      // 過濾移出螢幕的障礙物
      state.hurdles = state.hurdles.filter(h => h.x > -20);
    };

    const draw = () => {
      const state = gameStateRef.current;
      ctx.clearRect(0, 0, 480, 280);

      // A. 繪製精緻暮色日落漸層天空
      const skyGrad = ctx.createLinearGradient(0, 0, 0, 200);
      skyGrad.addColorStop(0, '#120024');  // 深紫
      skyGrad.addColorStop(0.4, '#3b0764'); // 魅紫
      skyGrad.addColorStop(0.7, '#a21caf'); // 玫紅
      skyGrad.addColorStop(1, '#f97316');   // 亮橘
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, 480, 200);

      // B. 繪製發光巨大的日落太陽
      const sunGrad = ctx.createRadialGradient(240, 180, 5, 240, 180, 60);
      sunGrad.addColorStop(0, '#fffbeb');
      sunGrad.addColorStop(0.3, '#fef08a');
      sunGrad.addColorStop(0.8, 'rgba(249, 115, 22, 0.15)');
      sunGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(240, 180, 60, 0, Math.PI * 2);
      ctx.fill();

      // C. 繪製遠山剪影
      ctx.fillStyle = '#2e0854';
      ctx.beginPath();
      ctx.moveTo(0, 200);
      ctx.lineTo(80, 160);
      ctx.lineTo(160, 200);
      ctx.lineTo(260, 150);
      ctx.lineTo(340, 200);
      ctx.lineTo(410, 170);
      ctx.lineTo(480, 200);
      ctx.fill();

      // D. 繪製操場跑道 (橘褐色跑道，帶跑道線)
      ctx.fillStyle = '#d97706'; // 塑膠跑道橘褐
      ctx.fillRect(0, 200, 480, 80);

      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 208); ctx.lineTo(480, 208); // 跑道白線 1
      ctx.moveTo(0, 238); ctx.lineTo(480, 238); // 跑道白線 2
      ctx.moveTo(0, 272); ctx.lineTo(480, 272); // 跑道底線
      ctx.stroke();

      // 跑道虛線滾動效果
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 2;
      ctx.setLineDash([15, 20]);
      ctx.beginPath();
      ctx.moveTo(-(state.distanceRun * 24) % 35, 223);
      ctx.lineTo(480, 223);
      ctx.stroke();
      ctx.setLineDash([]); // 重置虛線

      // E. 繪製跨欄 (橘色加白條)
      state.hurdles.forEach((hurdle) => {
        const hY = state.groundY + 32 - hurdle.h;
        ctx.fillStyle = '#ea580c'; // 跨欄橘底
        ctx.fillRect(hurdle.x, hY, hurdle.w, hurdle.h);
        
        // 頂部白橫桿
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(hurdle.x - 2, hY, hurdle.w + 4, 6);
        
        // 腳架
        ctx.fillStyle = '#475569';
        ctx.fillRect(hurdle.x, hY + hurdle.h - 4, hurdle.w, 4);
      });

      // F. 繪製玩家小木偶 (發光霓虹木偶)
      const pX = 80;
      const pY = state.playerY;
      
      // 腳部擺動跑步動畫
      const legSwing = state.isJumping ? 0 : Math.sin(state.animTime * 0.25) * 10;
      
      ctx.save();
      // 投影
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(pX + 8, state.groundY + 32, 12, 4, 0, 0, Math.PI*2);
      ctx.fill();

      // 木偶身體 (發光綠或橘，繼承玩家 avatar 的簡化圓角矩形)
      ctx.fillStyle = '#10b981'; // 極光綠
      ctx.shadowColor = '#10b981';
      ctx.shadowBlur = 10;
      
      // 繪製頭部
      ctx.beginPath();
      ctx.arc(pX + 8, pY + 6, 6, 0, Math.PI*2);
      ctx.fill();

      // 繪製身體
      ctx.fillRect(pX + 4, pY + 12, 8, 14);

      // 繪製奔跑雙腳
      ctx.shadowBlur = 0; // 腳不發光
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      
      // 左腳
      ctx.beginPath();
      ctx.moveTo(pX + 6, pY + 26);
      ctx.lineTo(pX + 4 - legSwing * 0.4, pY + 32);
      ctx.stroke();

      // 右腳
      ctx.beginPath();
      ctx.moveTo(pX + 10, pY + 26);
      ctx.lineTo(pX + 12 + legSwing * 0.4, pY + 32);
      ctx.stroke();

      ctx.restore();
    };

    const evaluateResults = () => {
      const state = gameStateRef.current;
      const collisionCount = state.collisions;
      
      let scoreVal = 100 - collisionCount * 20; // 撞一次扣 20 分
      scoreVal = Math.max(scoreVal, 0);

      let grade = 'C';
      let text = '';

      if (collisionCount === 0) {
        grade = 'S';
        text = '不可思議的神速！全程零失誤、零絆倒，你就像一陣優雅的暮色清風席捲了整條跑道！';
      } else if (collisionCount <= 2) {
        grade = 'A';
        text = '太厲害了！你的反應非常敏銳，大部分的跨欄都輕鬆飛越，展現了強大的運動天賦！';
      } else if (collisionCount <= 4) {
        grade = 'B';
        text = '完成挑戰！雖然過程中有幾次不小心被絆倒，但依然充滿活力地衝過了終點線！';
      } else {
        grade = 'C';
        text = '跌跌撞撞地抵達了終點，身上沾滿了紅泥土。拍拍灰塵，調整一下跳躍的節奏，下次再來！';
      }

      onFinish(scoreVal, 100, [
        { label: '奔跑距離', value: '100 米' },
        { label: '絆倒次數', value: `${collisionCount} 次` },
        { label: '通過率', value: `${Math.max(100 - collisionCount * 20, 0)}%`, highlight: collisionCount === 0 }
      ], grade, text);
    };

    const loop = () => {
      update();
      draw();
      if (!gameStateRef.current.isGameOver) {
        animFrameId = requestAnimationFrame(loop);
      }
    };

    animFrameId = requestAnimationFrame(loop);

    const handleKeyDown = (e) => {
      if (e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        jump();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div className="music-game-wrap">
      <div className="game-canvas-container">
        <div className="game-canvas-hud">
          <span className="hud-item">奔跑進度：{distance} / 100 米</span>
          <span className="hud-item">被絆倒：{gameStateRef.current.collisions} 次</span>
        </div>
        <canvas
          ref={canvasRef}
          width="480"
          height="280"
          className="game-canvas"
          onClick={jump}
        />
      </div>
      <p className="wobble-hint-text">點擊畫面或按【空白鍵】來進行跳躍跨欄！</p>
    </div>
  );
}

/* ============================================================
   4. 🥁 練團教室：音符節奏鼓手 (Rhythm Beats)
   ============================================================ */
function MusicGame({ onFinish }) {
  const canvasRef = useRef(null);
  const [combo, setCombo] = useState(0);
  const [activeKeys, setActiveKeys] = useState({ s: false, d: false, f: false });

  const gameStateRef = useRef({
    notes: [], // 落下的音符 { id, lane, y, hit }
    combo: 0,
    maxCombo: 0,
    score: 0,
    perfects: 0,
    goods: 0,
    misses: 0,
    gameTimer: 30 * 60, // 30 秒 (60fps)
    noteSpawnTimer: 0,
    laneX: [60, 180, 300], // 3條音軌的中心 X 軸
    targetY: 330, // 判定線 Y
    isGameOver: false,
    notesTotal: 30, // 總音符數
    notesSpawned: 0,
    notesChecked: 0
  });

  const triggerLaneHit = (laneIndex) => {
    const state = gameStateRef.current;
    if (state.isGameOver) return;

    // 尋找該軌道最靠近判定線且未被擊中的音符
    const targetNotes = state.notes.filter(n => n.lane === laneIndex && !n.hit);
    if (targetNotes.length === 0) return;

    // 排序，挑選 Y 軸最大的音符
    targetNotes.sort((a, b) => b.y - a.y);
    const closestNote = targetNotes[0];

    // 計算與判定線的距離
    const dist = Math.abs(closestNote.y - state.targetY);

    if (dist < 18) {
      // Perfect
      closestNote.hit = true;
      state.perfects++;
      state.combo++;
      state.score += 100;
      soundManager.playHit();
      triggerVisualPulse();
    } else if (dist < 38) {
      // Good
      closestNote.hit = true;
      state.goods++;
      state.combo++;
      state.score += 60;
      soundManager.playHit();
      triggerVisualPulse();
    } else {
      // Miss
      // 太遠了算空擊，不標記音符 hit，等它自然移出底線觸發 Miss
    }

    state.maxCombo = Math.max(state.maxCombo, state.combo);
    setCombo(state.combo);
  };

  const triggerVisualPulse = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.style.boxShadow = '0 0 15px rgba(99, 102, 241, 0.4)';
      setTimeout(() => canvas.style.boxShadow = 'none', 100);
    }
  };

  useEffect(() => {
    let animFrameId;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    gameStateRef.current = {
      notes: [],
      combo: 0,
      maxCombo: 0,
      score: 0,
      perfects: 0,
      goods: 0,
      misses: 0,
      gameTimer: 30 * 60,
      noteSpawnTimer: 0,
      laneX: [60, 180, 300],
      targetY: 330,
      isGameOver: false,
      notesTotal: 30,
      notesSpawned: 0,
      notesChecked: 0
    };

    const update = () => {
      const state = gameStateRef.current;
      if (state.isGameOver) return;

      // 1. 遊戲時間倒數與音符生成
      if (state.notesSpawned < state.notesTotal) {
        state.noteSpawnTimer--;
        if (state.noteSpawnTimer <= 0) {
          // 隨機在 3 條音軌之一生成音符
          const lane = Math.floor(Math.random() * 3);
          state.notes.push({
            id: Date.now() + Math.random(),
            lane: lane,
            y: 0,
            hit: false
          });
          state.notesSpawned++;
          
          // 音符生成的節奏間距
          state.noteSpawnTimer = 35 + Math.random() * 25;
        }
      }

      // 2. 音符下落
      state.notes.forEach((note) => {
        note.y += 4.5; // 下落速度

        // 自然漏接判定 (超過判定線過多)
        if (note.y > state.targetY + 25 && !note.hit) {
          note.hit = true; // 標記已處理，防止重複 Miss
          state.misses++;
          state.combo = 0; // Combo 中斷
          setCombo(0);
        }
      });

      // 3. 檢查是否所有音符都處理完畢
      const totalProcessed = state.perfects + state.goods + state.misses;
      if (totalProcessed >= state.notesTotal) {
        state.isGameOver = true;
        evaluateResults();
      }
    };

    const draw = () => {
      const state = gameStateRef.current;
      ctx.clearRect(0, 0, 360, 400);

      // A. 繪製炫酷練團室背景
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, 360, 400);

      // 音軌背景漸層
      const trackGrd = ctx.createLinearGradient(0, 0, 0, 400);
      trackGrd.addColorStop(0, 'rgba(99, 102, 241, 0.02)');
      trackGrd.addColorStop(1, 'rgba(99, 102, 241, 0.1)');
      ctx.fillStyle = trackGrd;
      ctx.fillRect(20, 0, 320, 400);

      // B. 繪製三條音軌的縱向白線
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2;
      state.laneX.forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 400);
        ctx.stroke();
      });

      // C. 繪製底部判定線與判定圈
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(20, state.targetY);
      ctx.lineTo(340, state.targetY);
      ctx.stroke();

      state.laneX.forEach((x) => {
        // 判定圈外環
        ctx.strokeStyle = 'rgba(99, 102, 241, 0.6)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, state.targetY, 20, 0, Math.PI * 2);
        ctx.stroke();

        // 內環微光
        ctx.fillStyle = 'rgba(99, 102, 241, 0.15)';
        ctx.beginPath();
        ctx.arc(x, state.targetY, 12, 0, Math.PI * 2);
        ctx.fill();
      });

      // D. 繪製落下的音符 (發光彩色霓虹星球/音符)
      state.notes.forEach((note) => {
        if (note.hit) return; // 擊中或漏接後隱藏

        const x = state.laneX[note.lane];
        
        ctx.save();
        // 發光特效
        ctx.shadowColor = '#818cf8';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#818cf8';
        
        ctx.beginPath();
        ctx.arc(x, note.y, 14, 0, Math.PI * 2);
        ctx.fill();

        // 畫音符符號裝飾
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#090d16';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♫', x, note.y);
        ctx.restore();
      });
    };

    const evaluateResults = () => {
      const state = gameStateRef.current;
      const perfects = state.perfects;
      const goods = state.goods;
      const misses = state.misses;
      const maxCombo = state.maxCombo;
      
      // 計算總得分
      const scoreVal = state.score;
      const scorePercent = Math.round((scoreVal / (state.notesTotal * 100)) * 100);

      let grade = 'C';
      let text = '';

      if (scorePercent >= 92) {
        grade = 'S';
        text = '天籟般的絕妙合奏！神級的節奏掌握度，每一個音符都完美落在了音樂的心跳上！';
      } else if (scorePercent >= 80) {
        grade = 'A';
        text = '太厲害了！節奏非常穩健，Combo 連擊不中斷，排練室的空氣都被你的節拍點燃了！';
      } else if (scorePercent >= 60) {
        grade = 'B';
        text = '非常好的演奏！大部分音符都有精準合拍，順利完成了這首輕快美妙的校園二重奏！';
      } else {
        grade = 'C';
        text = '音符錯過得有點多，節拍有些跟不上了。放鬆手指，閉上雙眼傾聽旋律，下次一定會更好！';
      }

      onFinish(scoreVal, state.notesTotal * 100, [
        { label: 'Perfect 完美', value: `${perfects} 次` },
        { label: 'Good 優秀', value: `${goods} 次` },
        { label: 'Max Combo 連擊', value: `${maxCombo} 次`, highlight: maxCombo > 10 }
      ], grade, text);
    };

    const loop = () => {
      update();
      draw();
      if (!gameStateRef.current.isGameOver) {
        animFrameId = requestAnimationFrame(loop);
      }
    };

    animFrameId = requestAnimationFrame(loop);

    const handleKeyDown = (e) => {
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        setActiveKeys(k => ({ ...k, s: true }));
        triggerLaneHit(0);
      } else if (key === 'd') {
        e.preventDefault();
        setActiveKeys(k => ({ ...k, d: true }));
        triggerLaneHit(1);
      } else if (key === 'f') {
        e.preventDefault();
        setActiveKeys(k => ({ ...k, f: true }));
        triggerLaneHit(2);
      }
    };

    const handleKeyUp = (e) => {
      const key = e.key.toLowerCase();
      if (key === 's') setActiveKeys(k => ({ ...k, s: false }));
      else if (key === 'd') setActiveKeys(k => ({ ...k, d: false }));
      else if (key === 'f') setActiveKeys(k => ({ ...k, f: false }));
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  return (
    <div className="music-game-wrap">
      <div className="game-canvas-container">
        {/* Combo 顯示 */}
        {combo > 2 && (
          <div className="rhythm-combo-hud animate-bounce" style={{
            position: 'absolute',
            top: '40%',
            left: '0',
            right: '0',
            textAlign: 'center',
            color: '#fbbf24',
            fontSize: '32px',
            fontWeight: '900',
            textShadow: '0 0 10px rgba(251,191,36,0.6)',
            pointerEvents: 'none'
          }}>
            {combo} COMBO 🔥
          </div>
        )}
        <div className="game-canvas-hud">
          <span className="hud-item">總分：{gameStateRef.current.score} 分</span>
          <span className="hud-item">進度：{gameStateRef.current.perfects + gameStateRef.current.goods + gameStateRef.current.misses} / 30 音符</span>
        </div>
        <canvas
          ref={canvasRef}
          width="360"
          height="400"
          className="game-canvas"
        />
      </div>

      <div className="rhythm-keys-hint">
        <div className="rhythm-key-cap" onClick={() => { triggerLaneHit(0); setActiveKeys(k => ({ ...k, s: true })); setTimeout(() => setActiveKeys(k => ({ ...k, s: false })), 80); }}>
          <button type="button" className={`key-cap-block ${activeKeys.s ? 'active' : ''}`}>S</button>
          <span>左側音軌</span>
        </div>
        <div className="rhythm-key-cap" onClick={() => { triggerLaneHit(1); setActiveKeys(k => ({ ...k, d: true })); setTimeout(() => setActiveKeys(k => ({ ...k, d: false })), 80); }}>
          <button type="button" className={`key-cap-block ${activeKeys.d ? 'active' : ''}`}>D</button>
          <span>中央音軌</span>
        </div>
        <div className="rhythm-key-cap" onClick={() => { triggerLaneHit(2); setActiveKeys(k => ({ ...k, f: true })); setTimeout(() => setActiveKeys(k => ({ ...k, f: false })), 80); }}>
          <button type="button" className={`key-cap-block ${activeKeys.f ? 'active' : ''}`}>F</button>
          <span>右側音軌</span>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   5. 🪙 風庭草坡：許願池幸運投幣 (Wishing well coin toss)
   ============================================================ */
function CourtyardGame({ onFinish }) {
  const canvasRef = useRef(null);
  const [coinsLeft, setCoinsLeft] = useState(3);
  const [successCount, setSuccessCount] = useState(0);

  const gameStateRef = useRef({
    aimStep: 'angle', // 'angle' | 'power' | 'flight'
    coinX: 50,
    coinY: 270,
    coinVx: 0,
    coinVy: 0,
    angleVal: 45, // 角度 (10 to 80)
    angleSpeed: 1.5,
    angleDir: 1,
    powerVal: 50, // 力道 (0 to 100)
    powerSpeed: 2.5,
    powerDir: 1,
    fountainBowl: { x: 290, y: 220, w: 50, h: 20 }, // 目標金碗
    coinsCount: 3,
    successCount: 0,
    tossedCount: 0,
    isGameOver: false,
    trail: [] // 投擲軌跡
  });

  const handleClick = () => {
    const state = gameStateRef.current;
    if (state.isGameOver) return;

    if (state.aimStep === 'angle') {
      state.aimStep = 'power';
      soundManager.playClick();
    } else if (state.aimStep === 'power') {
      // 鎖定力道，發射！
      state.aimStep = 'flight';
      soundManager.playToss();

      // 計算初速度
      const angleRad = (state.angleVal * Math.PI) / 180;
      // 轉換力道為總速度強度 (約 8 到 18)
      const speed = 7 + (state.powerVal / 100) * 11;
      
      state.coinVx = Math.cos(angleRad) * speed;
      state.coinVy = -Math.sin(angleRad) * speed; // 向上為負 Y
      state.trail = [];
    }
  };

  useEffect(() => {
    let animFrameId;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    gameStateRef.current = {
      aimStep: 'angle',
      coinX: 50,
      coinY: 270,
      coinVx: 0,
      coinVy: 0,
      angleVal: 45,
      angleSpeed: 1.5,
      angleDir: 1,
      powerVal: 50,
      powerSpeed: 2.5,
      powerDir: 1,
      fountainBowl: { x: 290, y: 220, w: 50, h: 20 },
      coinsCount: 3,
      successCount: 0,
      tossedCount: 0,
      isGameOver: false,
      trail: []
    };

    const update = () => {
      const state = gameStateRef.current;
      if (state.isGameOver) return;

      // 1. 調整角度指針擺動
      if (state.aimStep === 'angle') {
        state.angleVal += state.angleSpeed * state.angleDir;
        if (state.angleVal > 80) {
          state.angleVal = 80;
          state.angleDir = -1;
        } else if (state.angleVal < 10) {
          state.angleVal = 10;
          state.angleDir = 1;
        }
      }

      // 2. 調整力道條增減
      if (state.aimStep === 'power') {
        state.powerVal += state.powerSpeed * state.powerDir;
        if (state.powerVal > 100) {
          state.powerVal = 100;
          state.powerDir = -1;
        } else if (state.powerVal < 0) {
          state.powerVal = 0;
          state.powerDir = 1;
        }
      }

      // 3. 金幣飛行物理模擬
      if (state.aimStep === 'flight') {
        // 紀錄軌跡
        state.trail.push({ x: state.coinX, y: state.coinY });
        if (state.trail.length > 25) state.trail.shift();

        // 施加重力
        state.coinVy += 0.35; // 重力加速度
        state.coinX += state.coinVx;
        state.coinY += state.coinVy;

        // 碰撞碗檢測 (碗口 X: 290 to 340, Y: 220)
        const bowl = state.fountainBowl;
        const hitBowlTop = 
          state.coinX > bowl.x && 
          state.coinX < bowl.x + bowl.w && 
          state.coinY >= bowl.y - 4 && 
          state.coinY <= bowl.y + 12 &&
          state.coinVy > 0; // 下落時撞擊

        if (hitBowlTop) {
          // 投中！
          state.successCount++;
          setSuccessCount(state.successCount);
          soundManager.playClick(); // 播放叮咚聲
          resetCoinAfterFlight(true);
        } else if (state.coinY > 280 || state.coinX > 400 || state.coinX < 0) {
          // 落水或出界，投失了
          resetCoinAfterFlight(false);
        }
      }
    };

    const resetCoinAfterFlight = (hitTarget) => {
      const state = gameStateRef.current;
      state.tossedCount++;
      setCoinsLeft(state.coinsCount - state.tossedCount);

      if (state.tossedCount >= state.coinsCount) {
        state.isGameOver = true;
        setTimeout(() => {
          evaluateResults();
        }, 800);
      } else {
        // 準備下一枚金幣
        state.aimStep = 'angle';
        state.coinX = 50;
        state.coinY = 270;
        state.coinVx = 0;
        state.coinVy = 0;
      }
    };

    const draw = () => {
      const state = gameStateRef.current;
      ctx.clearRect(0, 0, 400, 320);

      // A. 繪製微縮草坡與許願池背景
      const skyGrd = ctx.createLinearGradient(0, 0, 0, 200);
      skyGrd.addColorStop(0, '#062f4f');
      skyGrd.addColorStop(1, '#001020');
      ctx.fillStyle = skyGrd;
      ctx.fillRect(0, 0, 400, 320);

      // 漸層草坡
      ctx.fillStyle = '#064e3b';
      ctx.beginPath();
      ctx.ellipse(100, 330, 260, 90, 0, 0, Math.PI * 2);
      ctx.fill();

      // B. 繪製許願大水池 (橢圓)
      ctx.fillStyle = '#1e3a8a';
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(290, 270, 80, 35, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fill();

      // C. 繪製許願噴泉雕像與石底盤
      ctx.fillStyle = '#64748b';
      ctx.fillRect(285, 235, 10, 30); // 柱子
      
      ctx.fillStyle = '#475569'; // 大石碗
      ctx.beginPath();
      ctx.arc(290, 235, 30, 0, Math.PI, true);
      ctx.fill();

      // D. 繪製最上層的幸運碗 (黃金碗 - 目標)
      const bowl = state.fountainBowl;
      ctx.fillStyle = '#fbbf24'; // 黃金碗顏色
      ctx.beginPath();
      ctx.ellipse(bowl.x + bowl.w / 2, bowl.y + bowl.h / 2, bowl.w / 2, bowl.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      
      // 碗口暗色深度
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.ellipse(bowl.x + bowl.w / 2, bowl.y + 4, bowl.w / 2 - 4, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // 噴泉水花波紋 (動態)
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.4)';
      ctx.lineWidth = 2;
      const rippleRadius = (Date.now() / 20) % 25;
      ctx.beginPath();
      ctx.ellipse(290, 230, rippleRadius, rippleRadius * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();

      // E. 繪製投擲軌跡點
      if (state.aimStep === 'flight') {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.3)';
        state.trail.forEach((t) => {
          ctx.beginPath();
          ctx.arc(t.x, t.y, 3, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // F. 繪製金幣
      ctx.save();
      ctx.fillStyle = '#fbbf24'; // 黃金金幣
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = state.aimStep === 'flight' ? 12 : 4;
      ctx.beginPath();
      ctx.arc(state.coinX, state.coinY, 8, 0, Math.PI * 2);
      ctx.fill();
      
      // 金幣內框
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(state.coinX, state.coinY, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // G. 繪製瞄準輔助介面 (力道條與角度指針)
      if (state.aimStep === 'angle' || state.aimStep === 'power') {
        const angleRad = (state.angleVal * Math.PI) / 180;
        const lineLen = 60;
        const targetX = state.coinX + Math.cos(angleRad) * lineLen;
        const targetY = state.coinY - Math.sin(angleRad) * lineLen;

        // 角度虛線
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(state.coinX, state.coinY);
        ctx.lineTo(targetX, targetY);
        ctx.stroke();
        ctx.setLineDash([]);

        // 繪製力道進度環 (在金幣上方)
        if (state.aimStep === 'power') {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
          ctx.fillRect(25, 200, 70, 16);
          
          ctx.fillStyle = '#10b981';
          ctx.fillRect(27, 202, (state.powerVal / 100) * 66, 12);

          ctx.fillStyle = '#fff';
          ctx.font = '10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`力道: ${Math.round(state.powerVal)}`, 60, 212);
        }
      }
    };

    const evaluateResults = () => {
      const state = gameStateRef.current;
      const count = state.successCount;
      
      let scoreVal = count * 33.3; // 中一次 33.3 分，全部命中 100 分
      if (count === 3) scoreVal = 100;
      scoreVal = Math.min(Math.round(scoreVal), 100);

      let grade = 'C';
      let text = '';
      let fortune = '尚無戀愛運勢';

      if (count >= 2) {
        grade = 'S';
        fortune = '大吉籤 💮 緣分天注定，兩情相悅！';
        text = '太幸運了！你連續將多枚金幣精準投入了黃金許願碗中！水池泛起浪漫的金光，你的願望已經被神明聽到了！';
      } else if (count === 1) {
        grade = 'B';
        fortune = '中吉籤 🍃 順其自然，漸入佳境。';
        text = '成功投中了一枚金幣！清脆的落碗聲敲響了幸福的預兆，你的戀愛運勢正在緩緩升溫喔！';
      } else {
        grade = 'C';
        fortune = '末吉籤 💬 心誠則靈，多予陪伴。';
        text = '很遺憾，金幣撲通一聲落進了許願池水裡。不要灰心，這代表你需要用更真誠的主動付出，來拉近彼此的距離！';
      }

      onFinish(scoreVal, 100, [
        { label: '投中金幣', value: `${count} / 3 枚` },
        { label: '獲得籤詩', value: fortune, highlight: count >= 2 },
        { label: '命中機率', value: `${Math.round((count / 3)*100)}%` }
      ], grade, text);
    };

    const loop = () => {
      update();
      draw();
      if (!gameStateRef.current.isGameOver) {
        animFrameId = requestAnimationFrame(loop);
      }
    };

    animFrameId = requestAnimationFrame(loop);

    const handleKeyDown = (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleClick();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div className="music-game-wrap">
      <div className="game-canvas-container">
        <div className="game-canvas-hud">
          <span className="hud-item">剩餘金幣：{coinsLeft} 枚</span>
          <span className="hud-item">成功投進：{successCount} 次</span>
        </div>
        <canvas
          ref={canvasRef}
          width="400"
          height="320"
          className="game-canvas"
          onClick={handleClick}
        />
      </div>
      <p className="wobble-hint-text">
        {gameStateRef.current.aimStep === 'angle' ? '【點擊畫面】鎖定拋射角度 📐' : 
         gameStateRef.current.aimStep === 'power' ? '【再次點擊】鎖定投擲力道 ⚡' : 
         '金幣飛行中，期待奇蹟發生！'}
      </p>
    </div>
  );
}
