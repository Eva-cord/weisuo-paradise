import { useEffect, useMemo, useState, useCallback, useRef } from 'react'
import './App.css'
import { supabase } from './supabaseClient'
import Campus3D from './Campus3D'
import { soundManager } from './SoundManager.js'
import { multiplayerManager } from './MultiplayerManager.js'
import { MiniGameModal } from './MiniGames'
import './MiniGames.css'

import {
  chatReplyScripts,
  interestOptions,
  mockUsers,
  sceneById,
  sceneOrder,
  scenes,
  getKeywordCustomReply,
} from './mockData'

const emptyProfile = {
  nickname: '',
  age: '',
  interest_tags: [],
  bio: '',
  avatar_color: '#E8714A',
  avatar_hat: 'leaf',
  gender: '👤',
}

const authCopy = {
  signIn: {
    title: '登入微縮樂園',
    subtitle: '回到校園劇場，延續你上次停下來的那段相遇。',
    button: '登入',
    switchText: '還沒有帳號？改用邀請碼註冊',
  },
  signUp: {
    title: '邀請碼註冊',
    subtitle: '封閉測試採邀請制，通過邀請碼後才能進入這座微縮校園。',
    button: '註冊',
    switchText: '已經有帳號？直接登入',
  },
}

const stageOrder = ['auth', 'entry', 'profile', 'scene', 'matches', 'character', 'chat']

const sceneEmoji = { cafe: '☕', library: '📖', track: '🏃', courtyard: '🌳', 'music-room': '🎵' }

const stageMeta = {
  auth: { step: 1, label: '登入 / 註冊', title: '進入校園入口' },
  entry: { step: 2, label: '遊戲進入成功', title: '校園大門開啟' },
  profile: { step: 3, label: '填寫個人資料', title: '建立角色卡' },
  scene: { step: 4, label: '選擇機遇地點', title: '挑選相遇場景' },
  matches: { step: 5, label: '興趣推薦配對', title: '查看推薦名單' },
  character: { step: 6, label: '選擇人物再進入配對', title: '確認角色檔案' },
  chat: { step: 7, label: '點擊選擇的人物再開始聊天', title: '開始互動聊天' },
}

function scoreScene(tags = []) {
  return scenes
    .map((scene) => ({
      ...scene,
      score: scene.tags.filter((tag) => tags.includes(tag)).length,
    }))
    .sort((a, b) => b.score - a.score || a.order - b.order)
}

function computeMatch(profile, sceneId) {
  const selectedScene = sceneById[sceneId]

  return [...mockUsers]
    .map((candidate) => {
      const sharedTags = candidate.tags.filter((tag) => profile.interest_tags.includes(tag))
      const sceneBonus = candidate.scenes.includes(sceneId) ? 18 : 0

      return {
        ...candidate,
        sharedTags,
        score: sharedTags.length * 100 + sceneBonus + candidate.chemistry,
        sceneMatch: candidate.scenes.includes(sceneId),
        sceneName: selectedScene.name,
      }
    })
    .sort((a, b) => b.score - a.score || a.age - b.age)
}

function buildIcebreaker(match) {
  const fallbackTag = '聊天'
  const primaryTag = match.sharedTags[0] ?? fallbackTag
  const sourceTag = primaryTag in chatReplyScripts ? primaryTag : fallbackTag
  const prompts =
    sceneById[match.preferredScene].prompts[sourceTag] ??
    sceneById[match.preferredScene].prompts[fallbackTag]

  return {
    question: prompts[0],
    replyScript: chatReplyScripts[sourceTag],
  }
}

function createChatState(match, sceneId) {
  const icebreaker = buildIcebreaker(match)

  return {
    level: 0,
    replyIndex: 1,
    history: [
      {
        id: 'system-intro',
        sender: 'system',
        text: `場景提示：你和 ${match.nickname} 在 ${sceneById[sceneId].name} 相遇。`,
      },
      {
        id: 'match-question',
        sender: 'match',
        text: `破冰問題：${icebreaker.question}`,
      },
      {
        id: 'match-opening',
        sender: 'match',
        text: icebreaker.replyScript[0],
      },
    ],
    options: match.dialogueTree.opening,
  }
}

function buildCustomReply(match, level, input) {
  return getKeywordCustomReply(match, input)
}

function App() {
  const [mode, setMode] = useState('signIn')
  const [session, setSession] = useState(null)
  const [currentStage, setCurrentStage] = useState('auth')
  const [authForm, setAuthForm] = useState({ inviteCode: '', email: '', password: '' })
  const [authMessage, setAuthMessage] = useState('')
  const [authLoading, setAuthLoading] = useState(true)

  const [profile, setProfile] = useState(emptyProfile)
  const [profileStatus, setProfileStatus] = useState('idle')
  const [profileMessage, setProfileMessage] = useState('')

  const [activeSceneId, setActiveSceneId] = useState(sceneOrder[0])
  const [selectedMatchId, setSelectedMatchId] = useState(null)
  const [chatState, setChatState] = useState(null)
  const [customDraft, setCustomDraft] = useState('')
  const [profileStep, setProfileStep] = useState(0)

  // ─── 新增：多人連線與即時資料庫狀態與 Ref ───
  const campus3DManagerRef = useRef(null)
  const [onlinePlayersList, setOnlinePlayersList] = useState({})
  const [realUsers, setRealUsers] = useState([])
  const [customSelectedMatch, setCustomSelectedMatch] = useState(null)

  // ─── 新增：UI 交互狀態 ───
  const [panelCollapsed, setPanelCollapsed] = useState(false) // 面板展開/收折
  const [activeTab, setActiveTab] = useState('explore') // 'explore' (自由探索/聊天) | 'friends' (📖 好友通訊錄)
  const [friends, setFriends] = useState([]) // 持久化儲存的好友名單
  const [proximitySceneId, setProximitySceneId] = useState(null) // 3D 小人當前靠近的場景 ID
  
  // ─── 新增：迷你遊戲狀態 ───
  const [activeGame, setActiveGame] = useState(null)
  const [gameSource, setGameSource] = useState(null) // 'chat' | 'matches' | 'exploring'
  
  // 加好友「卡片交換儀式」Modal 狀態
  const [friendModalOpen, setFriendModalOpen] = useState(false)
  const [currentFriendMatch, setCurrentFriendMatch] = useState(null)
  const [friendStatus, setFriendStatus] = useState('idle') // 'idle' | 'animating' | 'done'
  const [unlockedContact, setUnlockedContact] = useState(null) // 當前解鎖的聯絡人資訊

  // ─── 新增：全域 UI 互動音效自動串接 ───
  useEffect(() => {
    // 首次掛載不播放過場，後續切換 Stage 播放過場琶音
    if (currentStage && currentStage !== 'auth') {
      soundManager.playSceneTransition()
    }
  }, [currentStage])

  useEffect(() => {
    if (activeSceneId) {
      soundManager.playClick()
    }
  }, [activeSceneId])

  useEffect(() => {
    if (activeTab) {
      soundManager.playClick()
    }
  }, [activeTab])

  useEffect(() => {
    if (friendModalOpen) {
      soundManager.playSceneTransition()
    }
  }, [friendModalOpen])

  useEffect(() => {
    let mounted = true

    async function bootstrapSession() {
      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession()

      if (mounted) {
        setSession(currentSession)
        setAuthLoading(false)
        setCurrentStage(currentSession?.user ? 'entry' : 'auth')
      }
    }

    bootstrapSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthLoading(false)
      
      if (nextSession?.user) {
        // 只有當前還處於 'auth' (未登入) 時，才跳轉到 'entry'
        // 如果已經進入遊戲的其他階段（如 scene, matches, chat），切換瀏覽器分頁觸發背景 token 刷新時，絕對不能重置 currentStage！
        setCurrentStage((prev) => {
          if (prev === 'auth') {
            return 'entry'
          }
          return prev
        })
      } else {
        // 沒有 session，強行回登入頁
        setCurrentStage('auth')
      }
    })


    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!session?.user) {
      setProfile(emptyProfile)
      setSelectedMatchId(null)
      setChatState(null)
      return
    }

    async function loadProfile() {
      let { data, error } = await supabase
        .from('profiles')
        .select('nickname, age, interest_tags, bio, avatar_color, avatar_hat, gender')
        .eq('user_id', session.user.id)
        .maybeSingle()

      // Fallback if avatar columns do not exist yet in database
      if (error && (error.message.includes('does not exist') || error.code === 'PGRST204' || error.code === '42703')) {
        console.warn('Database schema not updated. Falling back to basic profile query.');
        const fallbackResult = await supabase
          .from('profiles')
          .select('nickname, age, interest_tags, bio')
          .eq('user_id', session.user.id)
          .maybeSingle()
        
        if (!fallbackResult.error) {
          data = fallbackResult.data
          error = null
          setProfileMessage('⚠️ 偵測到資料庫欄位尚未升級，已啟用相容模式。請在 Supabase 執行 SQL 腳本以解鎖完整多人連線功能。')
        } else {
          error = fallbackResult.error
        }
      }

      if (error) {
        setProfileMessage(`讀取個人資料失敗：${error.message}`)
        return
      }

      if (data) {
        const loadedProfile = {
          nickname: data.nickname ?? '',
          age: data.age ? String(data.age) : '',
          interest_tags: data.interest_tags ?? [],
          bio: data.bio ?? '',
          avatar_color: data.avatar_color ?? '#E8714A',
          avatar_hat: data.avatar_hat ?? 'leaf',
          gender: data.gender ?? '👤',
        }
        setProfile(loadedProfile)

        // 核心優化：如果使用者已經有完整的個人資料，登入後直接跳過 entry / profile 階段，直接進入校園探索 (scene) 階段，立刻呈現 3D 小木偶！
        const hasCompleteProfile = Boolean(
          loadedProfile.nickname &&
          loadedProfile.age &&
          loadedProfile.interest_tags.length > 0 &&
          loadedProfile.bio
        )
        if (hasCompleteProfile) {
          setCurrentStage('scene')
        }
      } else {
        setProfile(emptyProfile)
      }
    }

    loadProfile()
  }, [session])

  // ─── 新增：多人連線初始化、即時聊天推播、即時好友推播與真實資料庫載入 ───
  useEffect(() => {
    if (!session?.user || !profile?.nickname) return

    // 1. 初始化 3D 多人連線與 Presence 追蹤
    multiplayerManager.init(session.user.id, {
      nickname: profile.nickname,
      avatar_color: profile.avatar_color || '#E8714A',
      avatar_hat: profile.avatar_hat || 'leaf',
    }, {
      onPlayerJoin: (id, pres) => {
        setOnlinePlayersList(prev => ({ ...prev, [id]: pres }))
        campus3DManagerRef.current?.spawnOtherPlayer(id, pres.nickname, pres.avatarColor, pres.avatarHat)
      },
      onPlayerLeave: (id) => {
        setOnlinePlayersList(prev => {
          const next = { ...prev }
          delete next[id]
          return next
        })
        campus3DManagerRef.current?.removeOtherPlayer(id)
      },
      onPlayerMove: (id, x, z, rotY) => {
        campus3DManagerRef.current?.updateOtherPlayerPosition(id, x, z, rotY)
      }
    })

    // 2. 訂閱屬於自己的即時聊天 messages 插入事件
    const msgChannel = supabase.channel('chat-msg-channel')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `receiver_id=eq.${session.user.id}`
      }, (payload) => {
        const newMsg = payload.new
        if (!newMsg) return

        // 播放 bubble 啵啵提示音
        soundManager.playClick()

        // 如果當前正在和該發送者對話，即時加入歷史記錄
        setSelectedMatchId(currSelectedId => {
          if (currSelectedId === newMsg.sender_id) {
            setChatState(prev => {
              if (!prev) return prev
              if (prev.history.some(h => h.id === newMsg.id)) return prev
              return {
                ...prev,
                history: [...prev.history, { id: newMsg.id, sender: 'match', text: newMsg.text }]
              }
            })
          }
          return currSelectedId
        })
      })
      .subscribe()

    // 3. 訂閱即時好友 friendships 關係事件 (交換角色卡)
    const friendChannel = supabase.channel('friendships-channel')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'friendships'
      }, async (payload) => {
        const rel = payload.new || payload.old
        if (!rel) return

        // 僅處理狀態為 'accepted' 且包含當前使用者的好友關係
        if (rel.status === 'accepted' && (rel.requester_id === session.user.id || rel.addressee_id === session.user.id)) {
          const friendId = rel.requester_id === session.user.id ? rel.addressee_id : rel.requester_id

          // 避免重複加入
          setFriends(prevFriends => {
            const safePrev = Array.isArray(prevFriends) ? prevFriends : []
            if (safePrev.some(f => f.id === friendId)) return safePrev

            // 異步獲取好友的完整 Profile 以便真實渲染手帳
            supabase.from('profiles')
              .select('*')
              .eq('user_id', friendId)
              .maybeSingle()
              .then(({ data: fProf }) => {
                if (fProf) {
                  const friendMatch = {
                    id: friendId,
                    nickname: fProf.nickname,
                    age: fProf.age,
                    gender: fProf.gender || '👤',
                    bio: fProf.bio || '',
                    interests: fProf.interest_tags || [],
                    traits: ['在線玩家'],
                    personality: fProf.avatar_hat === 'leaf' ? '綠葉帽' : '巫師帽',
                    unlockedScene: activeSceneId,
                    contactType: 'Supabase 連線',
                    contactValue: '即時聊天',
                    addedAt: new Date().toISOString(),
                    isReal: true
                  }

                  setFriends(prev => {
                    const next = [...prev.filter(f => f.id !== friendId), friendMatch]
                    localStorage.setItem(`weisuo_friends_${session.user.id}`, JSON.stringify(next))
                    return next
                  })

                  setCurrentFriendMatch(friendMatch)
                  setFriendStatus('done')
                  setFriendModalOpen(true)
                  soundManager.playSceneTransition()
                }
              })

            return safePrev
          })
        }
      })
      .subscribe()

    return () => {
      multiplayerManager.disconnect()
      supabase.removeChannel(msgChannel)
      supabase.removeChannel(friendChannel)
    }
  }, [session, profile])

  // 4. 從 Supabase 載入其他註冊使用者的 Profile
  useEffect(() => {
    if (!session?.user) return

    async function fetchProfiles() {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .neq('user_id', session.user.id)
        .limit(25)

      if (data) {
        setRealUsers(data)
      }
    }

    fetchProfiles()
  }, [session, activeSceneId])


  const recommendedScenes = useMemo(() => scoreScene(profile.interest_tags), [profile.interest_tags])
  const recommendedScene = recommendedScenes[0]
  const hasProfile = Boolean(profile.nickname && profile.age && profile.interest_tags.length && profile.bio)
  const matches = useMemo(() => {
    // 1. 將 Supabase 的真實在線/註冊玩家轉換為 match 格式
    const convertedReal = realUsers.map(u => {
      const isOnline = Boolean(onlinePlayersList[u.user_id])
      const sharedTags = u.interest_tags ? u.interest_tags.filter(tag => profile.interest_tags.includes(tag)) : []
      // 給予在線玩家極大的分數加成，確保排在最前面
      const score = sharedTags.length * 100 + (isOnline ? 500 : 0)
      
      return {
        id: u.user_id,
        nickname: u.nickname,
        age: u.age,
        gender: u.gender || '👤',
        bio: u.bio || '',
        interests: u.interest_tags || [],
        traits: isOnline ? ['🟢 在線', '即時連線'] : ['離線中'],
        personality: u.avatar_hat === 'leaf' ? '綠葉帽' : '巫師帽',
        firstImpression: '在此地標活動的樂園居民。',
        relationshipStyle: '打字聊天',
        chatStyle: '自由發言',
        sharedTags,
        score,
        sceneMatch: true,
        chemistry: 80,
        isReal: true,
        isOnline
      }
    })

    // 2. 計算靜態模擬對象
    const mockMatched = [...mockUsers].map((candidate) => {
      const sharedTags = candidate.tags.filter((tag) => profile.interest_tags.includes(tag))
      const sceneBonus = candidate.scenes.includes(activeSceneId) ? 18 : 0

      return {
        ...candidate,
        sharedTags,
        score: sharedTags.length * 100 + sceneBonus + candidate.chemistry,
        sceneMatch: candidate.scenes.includes(activeSceneId),
        sceneName: sceneById[activeSceneId]?.name || '',
        isReal: false,
        isOnline: false
      }
    })

    // 3. 混合排序
    return [...convertedReal, ...mockMatched].sort((a, b) => b.score - a.score)
  }, [profile, activeSceneId, realUsers, onlinePlayersList])

  const selectedMatch = useMemo(() => {
    return customSelectedMatch ?? matches.find((item) => item.id === selectedMatchId) ?? null
  }, [customSelectedMatch, matches, selectedMatchId])
  const stageIndex = stageOrder.indexOf(currentStage)

  const timeOfDay = useMemo(() => {
    if (currentStage === 'auth') return 'dusk'
    if (currentStage === 'chat') return 'night'
    return 'day'
  }, [currentStage])

  const sceneState = useMemo(() => {
    if (currentStage === 'auth' || currentStage === 'entry') return 'gate'
    if (currentStage === 'profile') return 'courtyard'
    if (currentStage === 'scene') return 'overview-map'
    if (currentStage === 'matches' || currentStage === 'character' || currentStage === 'chat') return activeSceneId
    return 'gate'
  }, [currentStage, activeSceneId])

  function handleShellMouseMove(event) {
    const { clientX, clientY } = event
    const { innerWidth, innerHeight } = window
    const px = (clientX / innerWidth - 0.5) * 2
    const py = (clientY / innerHeight - 0.5) * 2
    document.documentElement.style.setProperty('--px', px)
    document.documentElement.style.setProperty('--py', py)
  }

  function handleCardMouseMove(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const centerX = rect.width / 2
    const centerY = rect.height / 2
    const rotateX = ((y - centerY) / centerY) * -12
    const rotateY = ((x - centerX) / centerX) * 12

    event.currentTarget.style.setProperty('--rotate-x', `${rotateX}deg`)
    event.currentTarget.style.setProperty('--rotate-y', `${rotateY}deg`)
  }

  function handleCardMouseLeave(event) {
    event.currentTarget.style.setProperty('--rotate-x', '0deg')
    event.currentTarget.style.setProperty('--rotate-y', '0deg')
  }

  useEffect(() => {
    if (recommendedScene?.id) {
      setActiveSceneId(recommendedScene.id)
    }
  }, [recommendedScene?.id])

  async function handleAuthSubmit(event) {
    event.preventDefault()
    setAuthMessage('')
    setAuthLoading(true)

    if (mode === 'signUp') {
      const inviteCode = authForm.inviteCode.trim()

      if (!inviteCode) {
        setAuthMessage('請先輸入邀請碼。')
        setAuthLoading(false)
        return
      }

      const { data: inviteCodeData, error: inviteCodeError } = await supabase
        .from('invite_codes')
        .select('code')
        .eq('code', inviteCode)
        .eq('is_used', false)
        .maybeSingle()

      if (inviteCodeError || !inviteCodeData) {
        setAuthMessage('這組邀請碼無效，或已經被使用。')
        setAuthLoading(false)
        return
      }
    }

    const { data: authData, error: authError } =
      mode === 'signUp'
        ? await supabase.auth.signUp({
            email: authForm.email,
            password: authForm.password,
          })
        : await supabase.auth.signInWithPassword({
            email: authForm.email,
            password: authForm.password,
          })

    if (authError) {
      setAuthMessage(`${mode === 'signUp' ? '註冊' : '登入'}失敗：${authError.message}`)
      setAuthLoading(false)
      return
    }

    if (mode === 'signUp' && authData.user?.id) {
      const { data: updatedInviteRows, error: inviteUpdateError } = await supabase
        .from('invite_codes')
        .update({ is_used: true, used_by: authData.user.id })
        .eq('code', authForm.inviteCode.trim())
        .select('code, is_used, used_by')

      if (inviteUpdateError) {
        setAuthMessage(`註冊成功，但邀請碼更新失敗：${inviteUpdateError.message}`)
        setAuthLoading(false)
        return
      }

      if (!updatedInviteRows?.length) {
        setAuthMessage('註冊成功，但邀請碼沒有被標記為已使用。')
        setAuthLoading(false)
        return
      }
    }

    setAuthMessage(mode === 'signUp' ? '註冊成功，校門已開啟。' : '登入成功，歡迎回到微縮樂園。')
    setCurrentStage('entry')
    setAuthLoading(false)
  }

  async function handleProfileSubmit(event) {
    if (event && event.preventDefault) event.preventDefault()

    if (!session?.user) {
      return
    }

    setProfileStatus('saving')
    setProfileMessage('')

    const payload = {
      user_id: session.user.id,
      nickname: profile.nickname.trim(),
      age: Number(profile.age),
      interest_tags: profile.interest_tags,
      bio: profile.bio.trim(),
      avatar_color: profile.avatar_color || '#E8714A',
      avatar_hat: profile.avatar_hat || 'leaf',
      gender: profile.gender || '👤',
    }

    let { error: profileError } = await supabase
      .from('profiles')
      .upsert(payload, { onConflict: 'user_id' })

    // Fallback if avatar columns do not exist yet in database
    if (profileError && (profileError.message.includes('does not exist') || profileError.code === 'PGRST204' || profileError.code === '42703')) {
      console.warn('Saving fallback: database columns missing. Stripping avatar columns.');
      const { avatar_color, avatar_hat, gender, ...basicPayload } = payload
      const fallbackUpsert = await supabase
        .from('profiles')
        .upsert(basicPayload, { onConflict: 'user_id' })
      
      if (!fallbackUpsert.error) {
        profileError = null
        setProfileMessage('⚠️ 偵測到資料庫欄位尚未升級，外觀資訊未被儲存。請在 Supabase 執行 SQL 腳本以解鎖完整多人外觀自訂！')
      } else {
        profileError = fallbackUpsert.error
      }
    }

    if (profileError) {
      setProfileStatus('error')
      setProfileMessage(`儲存失敗：${profileError.message}`)
      return
    }

    setProfileStatus('saved')
    setProfileMessage('角色卡已儲存完成。')
    setCurrentStage('scene')
  }

  function handleInterestToggle(tag) {
    setProfile((current) => {
      const exists = current.interest_tags.includes(tag)

      return {
        ...current,
        interest_tags: exists
          ? current.interest_tags.filter((item) => item !== tag)
          : [...current.interest_tags, tag],
      }
    })
  }

  // ─── 1. 監聽 3D 小木偶靠近路標事件 ───
  useEffect(() => {
    function handleProximity(e) {
      setProximitySceneId(e.detail.sceneId)
    }
    window.addEventListener('weisuo-proximity-change', handleProximity)
    return () => window.removeEventListener('weisuo-proximity-change', handleProximity)
  }, [])

  // ─── 新增：全域 Escape (Esc) 鍵監聽，用於一鍵離開放大特寫畫面，回歸自由探索 ───
  useEffect(() => {
    function handleGlobalKeyDown(event) {
      if (event.key === 'Escape') {
        // 優先級 1：如果交換角色卡 Modal 開啟，先關閉 Modal
        if (friendModalOpen) {
          setFriendModalOpen(false)
          setUnlockedContact(null)
          return
        }

        // 優先級 2：如果好友手帳分頁開啟，按 Esc 關閉分頁回到主探索介面
        if (activeTab === 'friends') {
          setActiveTab('explore')
          return
        }

        // 優先級 3：如果處於 matches, character, chat 階段（放大地點特寫），則按下 Esc 離開，回到 scene (大地圖探索)
        if (currentStage === 'matches' || currentStage === 'character' || currentStage === 'chat') {
          setCurrentStage('scene')
          setActiveTab('explore') // 確保回到探索分頁
          return
        }

        // 優先級 4：如果已經處於 scene 探索階段，按 Esc 可以一鍵收起/展開左側面板！
        if (currentStage === 'scene') {
          setPanelCollapsed((prev) => !prev)
          soundManager.playClick()
        }
      }
    }

    window.addEventListener('keydown', handleGlobalKeyDown)
    return () => window.removeEventListener('keydown', handleGlobalKeyDown)
  }, [currentStage, friendModalOpen, activeTab])


  // ─── 2. 讀取持久化好友名冊 ───
  useEffect(() => {
    if (session?.user?.id) {
      try {
        const saved = localStorage.getItem(`weisuo_friends_${session.user.id}`)
        if (saved) {
          const parsed = JSON.parse(saved)
          if (Array.isArray(parsed)) {
            setFriends(parsed)
          } else {
            setFriends([])
          }
        } else {
          setFriends([])
        }
      } catch (e) {
        console.error('讀取好友失敗', e)
        setFriends([])
      }
    } else {
      setFriends([])
    }
  }, [session])

  // ─── 3. 切換 Stage 時重置面板為展開狀態 ───
  useEffect(() => {
    setPanelCollapsed(false)
  }, [currentStage])

  // ─── 4. 加好友/交換角色卡實作 ───
  const handleAddFriend = useCallback(async (match, sceneId) => {
    if (!session?.user?.id || !match) return

    const isRealUser = match.isReal || !mockUsers.some(u => u.id === match.id)

    if (isRealUser) {
      // 1. 查詢是否已經存在好友關係
      const { data: existing, error: selectErr } = await supabase
        .from('friendships')
        .select('*')
        .or(`and(requester_id.eq.${session.user.id},addressee_id.eq.${match.id}),and(requester_id.eq.${match.id},addressee_id.eq.${session.user.id})`)
        .maybeSingle()

      if (selectErr) {
        console.error('查詢好友關係失敗:', selectErr.message)
        return
      }

      if (existing) {
        if (existing.status === 'accepted') {
          return
        }

        if (existing.requester_id === session.user.id) {
          alert('已發送交換邀請，正在等待對方確認喔！')
          return
        }

        // 對方已發起邀請，我們現在接受它！
        setFriendStatus('animating')
        setFriendModalOpen(true)
        setCurrentFriendMatch(match)

        const { error: updateErr } = await supabase
          .from('friendships')
          .update({ status: 'accepted' })
          .eq('id', existing.id)

        if (updateErr) {
          console.error('確認好友關係失敗:', updateErr.message)
          setFriendModalOpen(false)
          return
        }
      } else {
        // 還沒有關係，創建 pending 關係
        const { error: insertErr } = await supabase
          .from('friendships')
          .insert({
            requester_id: session.user.id,
            addressee_id: match.id,
            status: 'pending'
          })

        if (insertErr) {
          console.error('建立好友關係邀請失敗:', insertErr.message)
          return
        }

        alert('已成功發送交換邀請！當對方也在對話中點擊交換時，將立即開啟交換儀式！')
      }
    } else {
      // 靜態模擬角色好友邏輯
      const safeFriends = Array.isArray(friends) ? friends : []
      if (safeFriends.some(f => f && f.id === match.id)) {
        return
      }

      setCurrentFriendMatch(match)
      setFriendStatus('animating')
      setFriendModalOpen(true)

      setTimeout(() => {
        if (!session?.user?.id) return

        const randomType = Math.random() > 0.5 ? 'Line ID' : 'IG'
        const randomVal = randomType === 'IG' 
          ? `${match.nickname.toLowerCase()}_${Math.floor(100 + Math.random() * 900)}`
          : `${match.nickname.toLowerCase()}.${Math.floor(1000 + Math.random() * 9000)}`

        setUnlockedContact({ type: randomType, value: randomVal })

        const { dialogueTree, ...matchWithoutDialogueTree } = match
        const newFriend = {
          ...matchWithoutDialogueTree,
          unlockedScene: sceneId,
          contactType: randomType,
          contactValue: randomVal,
          addedAt: new Date().toISOString()
        }

        setFriends((prev) => {
          const safePrev = Array.isArray(prev) ? prev : []
          const next = [...safePrev, newFriend]
          try {
            localStorage.setItem(`weisuo_friends_${session.user.id}`, JSON.stringify(next))
          } catch (e) {
            console.error('儲存好友名冊至 LocalStorage 失敗：', e)
          }
          return next
        })
        setFriendStatus('done')
      }, 2500)
    }
  }, [session, friends, activeSceneId])

  // ─── 5. 用 useCallback 重構傳給 3D 的 callback ───
  const handleSelectSceneFrom3D = useCallback(async (sceneId) => {
    if (sceneId === 'gate') {
      if (currentStage === 'entry' || currentStage === 'auth') {
        setProfileStep(0)
        setCurrentStage('profile')
      } else {
        setProfileStep(0)
        setCurrentStage('profile')
      }
      return
    }

    if (sceneById[sceneId]) {
      // 點擊的是常規 3D 場景地標
      setActiveSceneId(sceneId)
      if (hasProfile) {
        setActiveTab('explore')
        setCurrentStage('matches')
      }
    } else {
      // 點擊的是其他在線玩家的木偶 (UUID)！
      const { data: uProf } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', sceneId)
        .maybeSingle()

      if (uProf) {
        const isOnline = Boolean(onlinePlayersList[sceneId])
        const matchObj = {
          id: uProf.user_id,
          nickname: uProf.nickname,
          age: uProf.age,
          gender: uProf.gender || '👤',
          bio: uProf.bio || '',
          interests: uProf.interest_tags || [],
          traits: isOnline ? ['🟢 在線', '即時連線'] : ['離線中'],
          personality: uProf.avatar_hat === 'leaf' ? '綠葉帽' : '巫師帽',
          firstImpression: '在 3D 校園中巧遇的旅人。',
          relationshipStyle: '即時連線對話',
          chatStyle: '自由打字',
          avatarColor: uProf.avatar_color,
          avatarHat: uProf.avatar_hat,
          isReal: true,
          isOnline
        }
        setSelectedMatchId(sceneId)
        setCustomSelectedMatch(matchObj)
        setActiveTab('explore')
        setCurrentStage('character') // 直接跳轉到角色檔案頁
      }
    }
  }, [currentStage, hasProfile, onlinePlayersList])

  function handleSelectMatch(matchId) {
    setSelectedMatchId(matchId)
    setCustomSelectedMatch(null) // 選擇常規配對時清除自訂選擇
  }

  function goToCharacterStage() {
    if (!selectedMatch) return
    setCurrentStage('character')
  }

  // ─── 6. 開始聊天：真實連線載入歷史，模擬對象載入對話樹 ───
  async function handleConfirmMatch() {
    if (!selectedMatch) return

    const isRealUser = selectedMatch.isReal || !mockUsers.some(u => u.id === selectedMatch.id)

    if (isRealUser) {
      // 載入 Supabase 真實對話記錄
      const { data: pastMsgs } = await supabase
        .from('messages')
        .select('*')
        .or(`and(sender_id.eq.${session.user.id},receiver_id.eq.${selectedMatch.id}),and(sender_id.eq.${selectedMatch.id},receiver_id.eq.${session.user.id})`)
        .order('created_at', { ascending: true })

      const history = [
        {
          id: 'system-intro',
          sender: 'system',
          text: `場景提示：你和 ${selectedMatch.nickname} 在 ${sceneById[activeSceneId]?.name || '校園'} 連線相遇。`,
        }
      ]

      if (pastMsgs) {
        pastMsgs.forEach(msg => {
          history.push({
            id: msg.id,
            sender: msg.sender_id === session.user.id ? 'user' : 'match',
            text: msg.text
          })
        })
      }

      setChatState({
        level: 0,
        history,
        options: [] // 空陣列表示啟用自由打字即時聊天輸入框
      })
      setCustomDraft('')
      setCurrentStage('chat')
    } else {
      // 模擬角色
      setChatState(createChatState(selectedMatch, activeSceneId))
      setCustomDraft('')
      setCurrentStage('chat')
    }
  }

  // ─── 新增：發送真實即時訊息 ───
  async function handleSendRealMessage() {
    if (!customDraft.trim() || !selectedMatch || !session?.user) return

    const msgText = customDraft.trim()
    setCustomDraft('')

    // 寫入 Supabase 資料庫
    const { data, error } = await supabase
      .from('messages')
      .insert({
        sender_id: session.user.id,
        receiver_id: selectedMatch.id,
        text: msgText,
        scene_id: activeSceneId
      })
      .select()

    if (error) {
      console.error('發送訊息失敗:', error.message)
      return
    }

    // 樂觀更新 UI
    setChatState(prev => {
      if (!prev) return prev
      return {
        ...prev,
        history: [
          ...prev.history,
          {
            id: data?.[0]?.id || Date.now().toString(),
            sender: 'user',
            text: msgText
          }
        ]
      }
    })

    soundManager.playClick()
  }

  function handleDialogueOption(option) {
    if (!selectedMatch || !chatState) {
      return
    }

    if (option.type === 'custom') {
      if (!customDraft.trim()) {
        return
      }

      const replyText = buildCustomReply(selectedMatch, chatState.level, customDraft)
      const nextReplies = buildIcebreaker(selectedMatch).replyScript
      const nextReply = nextReplies[chatState.replyIndex % nextReplies.length]

      setChatState((current) => ({
        ...current,
        level: current.level + 1,
        replyIndex: current.replyIndex + 1,
        history: [
          ...current.history,
          { id: `user-custom-${current.level}`, sender: 'user', text: customDraft.trim() },
          { id: `match-custom-${current.level}`, sender: 'match', text: replyText },
          { id: `match-follow-${current.level}`, sender: 'match', text: nextReply },
        ],
      }))
      setCustomDraft('')
      return
    }

    setChatState((current) => ({
      ...current,
      level: current.level + 1,
      history: [
        ...current.history,
        { id: `user-option-${current.level}`, sender: 'user', text: option.label },
        { id: `match-option-${current.level}`, sender: 'match', text: option.reply },
      ],
      options: option.nextOptions ?? selectedMatch.dialogueTree.followup,
    }))
  }

  async function handleSignOut() {
    await supabase.auth.signOut()
    setCurrentStage('auth')
    setSelectedMatchId(null)
    setCustomSelectedMatch(null)
    setChatState(null)
    setProfileStatus('idle')
    setProfileMessage('')
    setAuthMessage('')
    setCustomDraft('')
  }

  // ─── 新增：迷你遊戲控制 ───
  const handleStartGame = useCallback((sceneId, source) => {
    soundManager.playSceneTransition()
    setActiveGame(sceneId)
    setGameSource(source)
  }, [])

  const handleGameComplete = useCallback(async (score, maxScore, grade) => {
    if (gameSource === 'chat' && selectedMatchId) {
      const fullMatch = mockUsers.find(u => u.id === selectedMatchId) || customSelectedMatch
      if (!fullMatch) return

      // 計算親密度增幅
      let boost = 5
      if (grade === 'S') boost = 15
      else if (grade === 'A') boost = 12
      else if (grade === 'B') boost = 8

      const gameName = sceneById[activeGame]?.name || '場景挑戰'
      const systemMsgText = `🎮 互動提示：你和 ${fullMatch.nickname} 共同挑戰了「${gameName}」，獲得了 ${score} 分 (${grade} 級)！你們的默契與親密度提升了 ${boost}！`

      // 根據親密度調整角色話語
      let npcReplyText = ''
      if (activeGame === 'cafe') {
        if (grade === 'S' || grade === 'A') {
          npcReplyText = `「哇！這拉花也太精緻了吧！這顆心形拉花簡直是藝術品，我都捨不得喝了，快拿手機拍張照留念！✨」`
        } else if (grade === 'B') {
          npcReplyText = `「這杯拿鐵喝起來很溫暖呢！奶泡做得很順口，雖然形狀稍微歪了一點點，但這才是手作的靈魂呀～」`
        } else {
          npcReplyText = `「哎呀，牛奶不小心倒太快溢出來了！沒關係沒關係，我拿抹布擦一下就好。下一次我們一定能配合得更好！」`
        }
      } else if (activeGame === 'library') {
        if (grade === 'S' || grade === 'A') {
          npcReplyText = `「你剛剛放書的動作也太精準了吧！書塔疊得這麼穩，簡直像精密的力學模型。跟你一起做事效率真高！」`
        } else if (grade === 'B') {
          npcReplyText = `「呼，剛剛有一瞬間書塔晃得好厲害，真是捏了一把冷汗！幸好最後還是穩住了，太有趣了。」`
        } else {
          npcReplyText = `「嘩啦！書塔倒下來的聲音在安靜的圖書館裡好響亮喔，大家都看過來了（偷笑）。走吧，我們先把書撿起來～」`
        }
      } else if (activeGame === 'track') {
        if (grade === 'S' || grade === 'A') {
          npcReplyText = `「天啊，你也跑太快了吧！剛剛那個跨欄跳躍簡直是教科書等級的帥氣！跟你一起在暮色下跑步真暢快！」`
        } else if (grade === 'B') {
          npcReplyText = `「呼，這段跑道跑起來真過癮。剛才你跳躍的節奏很好喔，雖然稍微碰到了跨欄，但安全抵達終點就是讚！」`
        } else {
          npcReplyText = `「哎呀！剛剛那一摔看起來好痛喔，你沒事吧？（緊張）來，先在旁邊長椅坐一下，我幫你看看有沒有擦傷。」`
        }
      } else if (activeGame === 'music-room') {
        if (grade === 'S' || grade === 'A') {
          npcReplyText = `「天哪！這段節奏切入得太完美了吧！簡直就是靈魂共鳴！我們的合奏配合得天衣無縫，要不要考慮來組個樂團？」`
        } else if (grade === 'B') {
          npcReplyText = `「這個節奏聽起來很舒服呢！我們剛才雖然有一點點搶拍，但整體的律動感非常好，跟你一起玩音樂很開心！」`
        } else {
          npcReplyText = `「哈哈，剛才這段拍子我們好像各彈各的，完全錯開了！不過沒關係，亂彈也是一種即興的樂趣嘛～」`
        }
      } else if (activeGame === 'courtyard') {
        if (grade === 'S' || grade === 'A') {
          npcReplyText = `「叮咚！金幣掉進金碗裡的聲音好清脆喔！天啊，大吉籤耶！看來我們許下的心願，真的很有希望實現喔...（臉紅）」`
        } else if (grade === 'B') {
          npcReplyText = `「中吉籤也很好呀！代表我們的緣分正像許願池的水波一樣，慢慢盪漾、越來越好。謝謝你陪我投幣許願！」`
        } else {
          npcReplyText = `「金幣掉進水裡的漣漪很漂亮呢。雖然沒投進碗裡，但只要是跟你一起許下的願望，我相信誠心一定會靈驗的！」`
        }
      }

      const systemMsg = {
        id: `system-game-${Date.now()}`,
        sender: 'system',
        text: systemMsgText
      }

      const npcMsg = {
        id: `npc-game-reply-${Date.now()}`,
        sender: 'match',
        text: npcReplyText
      }

      // 樂觀更新 UI 聊天記錄
      setChatState(prev => {
        if (!prev) return prev
        return {
          ...prev,
          history: [...prev.history, systemMsg, npcMsg]
        }
      })

      // 如果是真實連線玩家，寫入 Supabase
      const isRealUser = fullMatch.isReal || !mockUsers.some(u => u.id === fullMatch.id)
      if (isRealUser && session?.user) {
        await supabase.from('messages').insert([
          { sender_id: session.user.id, receiver_id: fullMatch.id, text: systemMsgText, scene_id: activeGame },
          { sender_id: fullMatch.id, receiver_id: session.user.id, text: npcReplyText, scene_id: activeGame }
        ])
      }
    }
  }, [gameSource, selectedMatchId, customSelectedMatch, activeGame, session])

  function renderStage() {
    // ─── 新增：如果當前切換到「📖 好友手帳」Tab ───
    if (activeTab === 'friends') {
      return (
        <section className="panel single-stage-panel friends-notebook-panel">
          <div className="panel-tab-bar">
            <button 
              type="button" 
              className="panel-tab-btn"
              onClick={() => setActiveTab('explore')}
            >
              校園探索 ✦
            </button>
            <button 
              type="button" 
              className="panel-tab-btn active"
            >
              📖 好友手帳 ({friends.length})
            </button>
            
            <button
              type="button"
              className="panel-collapse-btn-top"
              onClick={() => setPanelCollapsed(true)}
              title="收起面板以全螢幕探索 3D 校園"
            >
              ◀ 收起面板
            </button>
          </div>

          <div className="notebook-header">
            <h2>我的校園好友名冊</h2>
            <p>在微縮樂園裡與你交換了角色卡、建立牽絆的夥伴們。</p>
          </div>

          {friends.length > 0 ? (
            <div className="friends-list">
              {friends.map((friend) => (
                <article key={friend.id} className="friend-notebook-card">
                  <div className="friend-card-top">
                    <div className="friend-avatar-frame">
                      <span>{friend.nickname[0]}</span>
                    </div>
                    <div className="friend-info">
                      <div className="friend-meta">
                        <strong>{friend.nickname}</strong>
                        <span className="friend-zodiac">{friend.zodiac} ・ {friend.age} 歲</span>
                      </div>
                      <p className="friend-scene-tag">📍 相遇於：{sceneById[friend.unlockedScene]?.name ?? '校園角落'}</p>
                    </div>
                  </div>
                  
                  <button 
                    type="button" 
                    className="friend-chat-btn"
                    onClick={async () => {
                      const isRealUser = friend.isReal || !mockUsers.some(u => u.id === friend.id)
                      setActiveSceneId(friend.unlockedScene || activeSceneId)
                      setSelectedMatchId(friend.id)

                      if (isRealUser) {
                        setCustomSelectedMatch(friend)
                        
                        // 載入 Supabase 對話歷史
                        const { data: pastMsgs } = await supabase
                          .from('messages')
                          .select('*')
                          .or(`and(sender_id.eq.${session.user.id},receiver_id.eq.${friend.id}),and(sender_id.eq.${friend.id},receiver_id.eq.${session.user.id})`)
                          .order('created_at', { ascending: true })

                        const history = [
                          {
                            id: 'system-intro',
                            sender: 'system',
                            text: `場景提示：你和 ${friend.nickname} 在 ${sceneById[friend.unlockedScene]?.name || '校園'} 連線相遇。`,
                          }
                        ]

                        if (pastMsgs) {
                          pastMsgs.forEach(msg => {
                            history.push({
                              id: msg.id,
                              sender: msg.sender_id === session.user.id ? 'user' : 'match',
                              text: msg.text
                            })
                          })
                        }

                        setChatState({
                          level: 0,
                          history,
                          options: []
                        })
                        setCustomDraft('')
                        setCurrentStage('chat')
                        setActiveTab('explore')
                      } else {
                        setCustomSelectedMatch(null)
                        const fullMatch = mockUsers.find(u => u.id === friend.id) || friend
                        setChatState(createChatState(fullMatch, friend.unlockedScene || activeSceneId))
                        setCurrentStage('chat')
                        setActiveTab('explore')
                      }
                    }}
                  >
                    再次對話 💬
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-notebook">
              <div className="empty-notebook-icon">📖</div>
              <strong>名冊上還沒有人喔</strong>
              <p>控制 3D 小木偶在校園裡奔跑，靠近操場、咖啡廳與他人配對聊天，並在聊天時互換角色卡吧！</p>
            </div>
          )}
        </section>
      )
    }

    // ─── 常規探索模式渲染 ───
    if (currentStage === 'auth') {
      return (
        <section className="panel single-stage-panel auth-panel" key={mode}>
          <div className="auth-mode-tabs">
            <button
              type="button"
              className={`auth-tab${mode === 'signIn' ? ' active' : ''}`}
              onClick={() => setMode('signIn')}
            >
              登入
            </button>
            <button
              type="button"
              className={`auth-tab${mode === 'signUp' ? ' active' : ''}`}
              onClick={() => setMode('signUp')}
            >
              邀請碼註冊
            </button>
          </div>

          <p className="auth-subtitle">{authCopy[mode].subtitle}</p>

          <form className="stack-form" onSubmit={handleAuthSubmit}>
            {mode === 'signUp' && (
              <label>
                邀請碼
                <input
                  value={authForm.inviteCode}
                  onChange={(e) => setAuthForm((c) => ({ ...c, inviteCode: e.target.value }))}
                  placeholder="輸入邀請碼"
                  required
                />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                value={authForm.email}
                onChange={(e) => setAuthForm((c) => ({ ...c, email: e.target.value }))}
                placeholder="you@example.com"
                required
              />
            </label>
            <label>
              密碼
              <input
                type="password"
                value={authForm.password}
                onChange={(e) => setAuthForm((c) => ({ ...c, password: e.target.value }))}
                placeholder="至少 6 碼"
                required
              />
            </label>
            <button type="submit" className="primary-button" disabled={authLoading}>
              {authLoading ? '處理中...' : authCopy[mode].button}
            </button>
          </form>

          {authMessage && (
            <p className={`auth-inline-msg${authMessage.includes('失敗') || authMessage.includes('無效') ? ' is-error' : ' is-success'}`}>
              {authMessage}
            </p>
          )}
        </section>
      )
    }

    if (currentStage === 'entry') {
      return (
        <section className="panel single-stage-panel entry-panel unlocked">
          <div className="entry-welcome">
            <div className="entry-gate-visual">
              <span className="gate-pillar-l" />
              <span className="gate-arch-top" />
              <span className="gate-pillar-r" />
              <span className="gate-lantern gl-l" />
              <span className="gate-lantern gl-r" />
            </div>
            <h2>校門已為你敞開</h2>
            <p>歡迎來到微縮樂園。<br />點擊 3D 世界中校門前方的<strong>黃色路標</strong>，開始建立你的角色卡。</p>
          </div>

          <div className="entry-pulse-hint">
            <span className="pulse-ring" />
            <span className="pulse-ring delay-1" />
            <span className="pulse-ring delay-2" />
            <span className="pulse-icon">📍</span>
          </div>

          <button type="button" className="text-button entry-signout" onClick={handleSignOut}>
            不是你？登出
          </button>
        </section>
      )
    }

    if (currentStage === 'profile') {
      const PROFILE_STEPS = [
        { emoji: '👤', question: '你想讓大家叫你什麼名字？', hint: '選一個讓你感覺自在的稱呼' },
        { emoji: '🎂', question: '你幾歲了？', hint: '18 歲以上才能進入微縮樂園' },
        { emoji: '✨', question: '你平常喜歡做什麼？', hint: '選幾個最符合你的標籤（可複選）' },
        { emoji: '💬', question: '用幾句話介紹你自己', hint: '描述日常節奏、喜好，或任何想說的事' },
        { emoji: '👗', question: '設計你的 3D 木偶外貌', hint: '選擇你在微縮世界中的代表色彩與配件' },
      ]

      const step = PROFILE_STEPS[profileStep]

      function canProceed() {
        if (profileStep === 0) return profile.nickname.trim().length > 0
        if (profileStep === 1) return Number(profile.age) >= 18
        if (profileStep === 2) return profile.interest_tags.length > 0
        if (profileStep === 3) return profile.bio.trim().length > 0
        return true
      }

      function handleWizardNext() {
        if (!canProceed()) return
        if (profileStep < 4) {
          setProfileStep((p) => p + 1)
        } else {
          handleProfileSubmit({ preventDefault: () => {} })
        }
      }

      return (
        <section className="panel single-stage-panel profile-panel">
          <div className="wizard-progress">
            {PROFILE_STEPS.map((_, i) => (
              <div
                key={i}
                className={`wizard-dot${i < profileStep ? ' done' : ''}${i === profileStep ? ' active' : ''}`}
              />
            ))}
          </div>

          <div className="wizard-question" key={profileStep}>
            <div className="wizard-emoji">{step.emoji}</div>
            <h2 className="wizard-title">{step.question}</h2>
            <p className="wizard-hint">{step.hint}</p>
          </div>

          <div className="wizard-input-area">
            {profileStep === 0 && (
              <input
                className="wizard-main-input"
                value={profile.nickname}
                onChange={(e) => setProfile((p) => ({ ...p, nickname: e.target.value }))}
                placeholder="輸入暱稱..."
                disabled={!session?.user}
                autoFocus
              />
            )}
            {profileStep === 1 && (
              <div className="age-selector">
                <input
                  className="wizard-main-input age-input"
                  type="number"
                  min="18"
                  max="99"
                  value={profile.age}
                  onChange={(e) => setProfile((p) => ({ ...p, age: e.target.value }))}
                  placeholder="25"
                  disabled={!session?.user}
                  autoFocus
                />
                <span className="age-unit">歲</span>
              </div>
            )}
            {profileStep === 2 && (
              <div className="chip-list">
                {interestOptions.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={`chip${profile.interest_tags.includes(tag) ? ' active' : ''}`}
                    onClick={() => handleInterestToggle(tag)}
                    disabled={!session?.user}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
            {profileStep === 3 && (
              <textarea
                className="wizard-main-input"
                rows="5"
                value={profile.bio}
                onChange={(e) => setProfile((p) => ({ ...p, bio: e.target.value }))}
                placeholder="描述你的日常節奏、喜歡的活動、想認識什麼樣的人..."
                disabled={!session?.user}
                autoFocus
              />
            )}
            {profileStep === 4 && (
              <div className="avatar-customizer-wizard">
                <div className="customizer-section">
                  <h4>🌈 木偶衣著顏色</h4>
                  <div className="color-palette">
                    {[
                      { hex: '#E8714A', name: '暖橘' },
                      { hex: '#3b82f6', name: '晴空藍' },
                      { hex: '#10b981', name: '極光綠' },
                      { hex: '#8b5cf6', name: '薰衣草紫' },
                      { hex: '#ec4899', name: '櫻花粉' }
                    ].map(c => (
                      <button
                        key={c.hex}
                        type="button"
                        className={`color-dot-btn${profile.avatar_color === c.hex ? ' active' : ''}`}
                        style={{ '--dot-color': c.hex }}
                        onClick={() => setProfile(p => ({ ...p, avatar_color: c.hex }))}
                        title={c.name}
                      >
                        <span className="color-dot-check">✓</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="customizer-section">
                  <h4>🎩 造型頭飾</h4>
                  <div className="hat-selector">
                    <button
                      type="button"
                      className={`hat-btn${profile.avatar_hat === 'leaf' ? ' active' : ''}`}
                      onClick={() => setProfile(p => ({ ...p, avatar_hat: 'leaf' }))}
                    >
                      <span className="hat-emoji">🍃</span>
                      <span>萌萌綠葉</span>
                    </button>
                    <button
                      type="button"
                      className={`hat-btn${profile.avatar_hat === 'wizard' ? ' active' : ''}`}
                      onClick={() => setProfile(p => ({ ...p, avatar_hat: 'wizard' }))}
                    >
                      <span className="hat-emoji">🧙</span>
                      <span>魔法巫師帽</span>
                    </button>
                  </div>
                </div>

                <div className="customizer-section">
                  <h4>👤 顯示性別</h4>
                  <div className="gender-selector">
                    {['👤 不透露', '🙋‍♂️ 男生', '🙋‍♀️ 女生'].map(g => (
                      <button
                        key={g}
                        type="button"
                        className={`gender-btn${profile.gender === g ? ' active' : ''}`}
                        onClick={() => setProfile(p => ({ ...p, gender: g }))}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="wizard-actions">
            <button
              type="button"
              className="ghost-button"
              onClick={() =>
                profileStep === 0 ? setCurrentStage('entry') : setProfileStep((p) => p - 1)
              }
            >
              {profileStep === 0 ? '← 返回校門' : '← 上一步'}
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={handleWizardNext}
              disabled={!session?.user || !canProceed()}
            >
              {profileStep < 4
                ? '下一步 →'
                : profileStatus === 'saving'
                  ? '儲存中...'
                  : '進入校園 ✦'}
            </button>
          </div>

          {profileMessage && (
            <p className={`wizard-message${profileStatus === 'error' ? ' is-error' : ''}`}>
              {profileMessage}
            </p>
          )}
        </section>
      )
    }

    if (currentStage === 'scene') {
      return (
        <section className="panel single-stage-panel scene-panel">
          <div className="panel-tab-bar">
            <button 
              type="button" 
              className="panel-tab-btn active"
            >
              校園探索 ✦
            </button>
            <button
              type="button"
              className="panel-collapse-btn-top"
              onClick={() => setPanelCollapsed(true)}
              title="收起面板以全螢幕探索 3D"
            >
              ◀ 收起面板
            </button>
          </div>

          <div className="scene-hud-header">
            <h2>校園探索 ✦ 選擇相遇場景</h2>
            <p>使用鍵盤 <strong>WASD / 方向鍵</strong> 操控發光小木偶在 3D 校園自由奔跑！走近任何建築路標可解鎖該場景的配對。</p>
          </div>

          {/* 3D 操控鍵指示圖 */}
          <div className="keyboard-controls-hint">
            <div className="key-row">
              <span className="key-cap">W</span>
            </div>
            <div className="key-row">
              <span className="key-cap">A</span>
              <span className="key-cap">S</span>
              <span className="key-cap">D</span>
            </div>
            <p className="key-label">操控小木偶自由奔跑（或滑鼠點擊地面）</p>
          </div>

          <div className="scene-select-grid">
            {recommendedScenes.map((scene) => (
              <button
                key={scene.id}
                type="button"
                className={`scene-select-card${activeSceneId === scene.id ? ' active' : ''}${scene.id === recommendedScene?.id ? ' recommended' : ''}`}
                onClick={() => {
                  setActiveSceneId(scene.id)
                  // 在 3D 中也更新一下小人的目標位置 (瞬移或引導)
                }}
              >
                <span className="scene-select-emoji">{sceneEmoji[scene.id]}</span>
                <div className="scene-select-info">
                  <strong>{scene.name}</strong>
                  <span>{scene.mood}</span>
                </div>
                {scene.id === recommendedScene?.id && (
                  <span className="scene-rec-badge">✦ 推薦</span>
                )}
              </button>
            ))}
          </div>

          <div className="wizard-actions">
            <button
              type="button"
              className="ghost-button"
              onClick={() => { setProfileStep(0); setCurrentStage('profile') }}
            >
              修改個人資料
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => setCurrentStage('matches')}
            >
              進入該場景 →
            </button>
          </div>
        </section>
      )
    }

    if (currentStage === 'matches') {
      return (
        <section className="panel single-stage-panel matches-panel">
          <div className="panel-tab-bar">
            <button 
              type="button" 
              className={`panel-tab-btn${activeTab === 'explore' ? ' active' : ''}`}
              onClick={() => setActiveTab('explore')}
            >
              校園探索 ✦
            </button>
            <button 
              type="button" 
              className={`panel-tab-btn${activeTab === 'friends' ? ' active' : ''}`}
              onClick={() => setActiveTab('friends')}
            >
              📖 好友手帳 ({friends.length})
            </button>
            <button
              type="button"
              className="panel-collapse-btn-top"
              onClick={() => setPanelCollapsed(true)}
              title="收起面板以全螢幕探索 3D"
            >
              ◀ 收起面板
            </button>
          </div>

          <div className="matches-scene-bar">
            {recommendedScenes.map((scene) => (
              <button
                key={scene.id}
                type="button"
                className={`scene-mini-tab${activeSceneId === scene.id ? ' active' : ''}`}
                onClick={() => setActiveSceneId(scene.id)}
              >
                {sceneEmoji[scene.id]} {scene.name}
              </button>
            ))}
          </div>

          <div className="matches-heading-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div className="matches-heading" style={{ margin: 0 }}>
              <h2>在 {scenes.find((s) => s.id === activeSceneId)?.name ?? '微縮校園'} 的相遇</h2>
              <p style={{ margin: '4px 0 0 0' }}>今日推薦最契合的配對名單 <span className="esc-hint-text">（按 Esc 返回）</span></p>
            </div>
            <button
              type="button"
              className="mini-game-trigger-btn"
              onClick={() => handleStartGame(activeSceneId, 'matches')}
              style={{
                background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                color: '#fff',
                border: 'none',
                padding: '8px 16px',
                borderRadius: '20px',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                boxShadow: '0 4px 10px rgba(99, 102, 241, 0.3)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                transition: 'all 0.2s'
              }}
            >
              🎮 挑戰本場景遊戲
            </button>
          </div>

          <div className="match-carousel">
            {matches.slice(0, 4).map((match) => (
              <article
                key={match.id}
                className={selectedMatchId === match.id ? 'match-card active' : 'match-card'}
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
              >
                <div className="match-card-top">
                  <div className="portrait-frame">
                    <span>{match.nickname[0]}</span>
                  </div>
                  <div className="match-copy">
                    <div className="match-head">
                      <div>
                        <strong>{match.nickname}</strong>
                        <span className="match-meta-specs">
                          {match.age} 歲{match.zodiac ? ` ・ ${match.zodiac}` : ''}
                        </span>
                      </div>
                      {match.isOnline ? (
                        <span className="badge online">🟢 在線玩家</span>
                      ) : (
                        <span className={match.sceneMatch ? 'badge hot' : 'badge'}>
                          {match.sceneMatch ? '✦ 場景共鳴' : '✦ 興趣相近'}
                        </span>
                      )}
                    </div>
                    <p className="match-bio-text">{match.bio}</p>
                    <p className="tag-line">
                      共鳴：{match.sharedTags.length ? match.sharedTags.join('、') : '等待你主動開場'}
                    </p>
                  </div>
                </div>
                <button type="button" className="match-select-btn" onClick={() => handleSelectMatch(match.id)}>
                  {selectedMatchId === match.id ? '✓ 已選擇此角色' : '選擇這位角色'}
                </button>
              </article>
            ))}
          </div>

          <div className="wizard-actions">
            <button type="button" className="primary-button" onClick={goToCharacterStage} disabled={!selectedMatch}>
              查看角色完整資料 →
            </button>
          </div>
        </section>
      )
    }

    if (currentStage === 'character') {
      return (
        <section className="panel single-stage-panel character-panel">
          <div className="panel-tab-bar">
            <button 
              type="button" 
              className={`panel-tab-btn${activeTab === 'explore' ? ' active' : ''}`}
              onClick={() => setActiveTab('explore')}
            >
              校園探索 ✦
            </button>
            <button 
              type="button" 
              className={`panel-tab-btn${activeTab === 'friends' ? ' active' : ''}`}
              onClick={() => setActiveTab('friends')}
            >
              📖 好友手帳 ({friends.length})
            </button>
            <button
              type="button"
              className="panel-collapse-btn-top"
              onClick={() => setPanelCollapsed(true)}
              title="收起面板以全螢幕探索 3D"
            >
              ◀ 收起面板
            </button>
          </div>

          <div className="notebook-header">
            <h2>✦ 角色檔案確認</h2>
            <p>確認對方的詳細資訊，正式開啟今日的緣分對話。 <span className="esc-hint-text">（按 Esc 返回自由探索）</span></p>
          </div>

          {selectedMatch ? (
            <>
              <div className="character-stage">
                {/* 1. 角色肖像 */}
                <div className="character-hero">
                  <div className="portrait-large">{selectedMatch.nickname[0]}</div>
                  <div className="character-hero-info">
                    <span className="label">✦ 緣分對象</span>
                    <h3>
                      {selectedMatch.nickname}
                    </h3>
                    <p className="personality-tag">「{selectedMatch.personality}」</p>
                  </div>
                </div>

                {/* 2. 緣分印記 & 基本資料 */}
                <div className="character-stats-notebook">
                  <div className="notebook-row">
                    <span className="row-label">基本資料</span>
                    <strong className="row-value">{selectedMatch.gender} ・ {selectedMatch.age} 歲 ・ {selectedMatch.zodiac} 座</strong>
                  </div>
                  
                  {/* 3. 個人特質與愛好 */}
                  <div className="notebook-row">
                    <span className="row-label">日常興趣</span>
                    <div className="char-tags">
                      {selectedMatch.interests.map((t) => <span key={t} className="char-tag">{t}</span>)}
                    </div>
                  </div>
                  <div className="notebook-row">
                    <span className="row-label">性格標籤</span>
                    <div className="char-tags">
                      {selectedMatch.traits.map((t) => <span key={t} className="char-tag">{t}</span>)}
                    </div>
                  </div>
                </div>

                {/* 4. 內心獨白 */}
                <div className="character-notes-notebook">
                  <span className="row-label">關於我</span>
                  <p className="notes-bio">{selectedMatch.bio}</p>
                  <div className="notes-footer">
                    <p className="tag-line">✦ 初始印象：{selectedMatch.firstImpression}</p>
                    <p className="tag-line">✦ 理想相處：{selectedMatch.relationshipStyle}</p>
                  </div>
                </div>
              </div>

              <div className="stage-actions">
                <button type="button" className="ghost-button" onClick={() => setCurrentStage('matches')}>
                  返回推薦名單
                </button>
                <button type="button" className="primary-button" onClick={handleConfirmMatch}>
                  開始和 {selectedMatch.nickname} 聊天
                </button>
              </div>
            </>
          ) : (
            <div className="empty-card">
              <strong>還沒有選擇角色</strong>
              <p>請先回到推薦名單選一位角色，再進入這一步。</p>
            </div>
          )}
        </section>
      )
    }

    return (
      <section className="panel single-stage-panel chat-panel">
        <div className="panel-tab-bar">
          <button 
            type="button" 
            className={`panel-tab-btn${activeTab === 'explore' ? ' active' : ''}`}
            onClick={() => setActiveTab('explore')}
          >
            校園探索 ✦
          </button>
          <button 
            type="button" 
            className={`panel-tab-btn${activeTab === 'friends' ? ' active' : ''}`}
            onClick={() => setActiveTab('friends')}
          >
            📖 好友手帳 ({friends.length})
          </button>
          <button
            type="button"
            className="panel-collapse-btn-top"
            onClick={() => setPanelCollapsed(true)}
            title="收起面板以全螢幕探索 3D"
          >
            ◀ 收起面板
          </button>
        </div>

        <div className="notebook-header">
          <h2>✦ 校園機遇交流</h2>
          <p>與對方的聊天頻道。用心對話，可以申請交換角色卡加為好友！ <span className="esc-hint-text">（按 Esc 返回自由探索）</span></p>
        </div>

        {selectedMatch && chatState ? (
          <>
            <div className="chat-summary">
              <div className="chat-summary-left">
                <strong>{selectedMatch.nickname} ・ {sceneById[activeSceneId].name}</strong>
                <p>對話風格：{selectedMatch.chatStyle} ｜ 相處：{selectedMatch.relationshipStyle}</p>
              </div>
              
              <div className="chat-summary-actions" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="chat-game-btn"
                  onClick={() => handleStartGame(activeSceneId, 'chat')}
                  style={{
                    background: 'rgba(251, 191, 36, 0.15)',
                    border: '1px solid rgba(251, 191, 36, 0.3)',
                    color: '#fbbf24',
                    padding: '6px 12px',
                    borderRadius: '20px',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    transition: 'all 0.2s'
                  }}
                >
                  🎮 邀約玩遊戲
                </button>

                {/* 好友狀態按鈕 */}
                {friends.some(f => f && f.id === selectedMatch.id) ? (
                  <span className="friend-unlocked-badge">✓ 已互加好友</span>
                ) : (
                  <button 
                    type="button" 
                    className="add-friend-btn-sparkle"
                    onClick={() => handleAddFriend(selectedMatch, activeSceneId)}
                  >
                    🤝 交換角色卡
                  </button>
                )}
              </div>
            </div>

            <div className="chat-log">
              {chatState.history.map((message) => (
                <article
                  key={message.id}
                  className={[
                    'chat-bubble',
                    message.sender === 'user'
                      ? 'mine'
                      : message.sender === 'system'
                        ? 'system'
                        : 'theirs',
                  ].join(' ')}
                >
                  <span className="avatar">
                    {message.sender === 'user'
                      ? '你'
                      : message.sender === 'system'
                        ? '場'
                        : selectedMatch.nickname[0]}
                  </span>
                  <div className="bubble-content-wrap">
                    <p>{message.text}</p>
                  </div>
                </article>
              ))}
            </div>

            {chatState.options && chatState.options.length > 0 ? (
              <div className="dialogue-options">
                {chatState.options.map((option) =>
                  option.type === 'custom' ? (
                    <div key={option.id} className="custom-option-card">
                      <strong>{option.label}</strong>
                      <p>在下方輸入自訂的回應，傳達你的真心想法：</p>
                      <div className="custom-option-row-integrated">
                        <input
                          value={customDraft}
                          onChange={(event) => setCustomDraft(event.target.value)}
                          placeholder="想對他說什麼內容..."
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              handleDialogueOption(option)
                            }
                          }}
                        />
                        <button 
                          type="button" 
                          className="custom-send-btn" 
                          onClick={() => handleDialogueOption(option)}
                        >
                          發送
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      key={option.id}
                      className="dialogue-option"
                      onClick={() => handleDialogueOption(option)}
                    >
                      <strong>{option.label}</strong>
                      <span className="tone-indicator">語氣：{option.tone}</span>
                    </button>
                  )
                )}
              </div>
            ) : (
              <div className="realtime-chat-input-area">
                <input
                  value={customDraft}
                  onChange={(e) => setCustomDraft(e.target.value)}
                  placeholder={`給 ${selectedMatch.nickname} 發送即時訊息...`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      handleSendRealMessage()
                    }
                  }}
                />
                <button type="button" className="realtime-send-btn" onClick={handleSendRealMessage}>
                  發送 ⚡
                </button>
              </div>
            )}

            <div className="stage-actions">
              <button type="button" className="ghost-button" onClick={() => setCurrentStage('character')}>
                返回角色檔案
              </button>
              
              {/* 如果還沒加好友，且聊天關係升溫（互動超過一輪），在底部也醒目提示可以交換角色卡 */}
              {!friends.some(f => f && f.id === selectedMatch.id) && (chatState.level >= 1 || chatState.history.length >= 2) && (
                <button 
                  type="button" 
                  className="primary-button add-friend-sparkle-gold"
                  onClick={() => handleAddFriend(selectedMatch, activeSceneId)}
                >
                  ✦ 互換角色卡，加為好友
                </button>
              )}

              <button type="button" className="ghost-button" onClick={() => setCurrentStage('scene')}>
                返回校園地圖 (Esc)
              </button>
            </div>
          </>
        ) : (
          <div className="empty-card">
            <strong>尚未進入聊天</strong>
            <p>請先完成角色確認，才能看到這個聊天畫面。</p>
          </div>
        )}
      </section>
    )
  }


  // Render dedicated full-screen auth layout if not logged in
  if (currentStage === 'auth') {
    return (
      <div className="auth-fullscreen-container" onMouseMove={handleShellMouseMove}>
        <div className="auth-fullscreen-bg" />
        <div className="auth-fullscreen-card">
          <header className="auth-fullscreen-header">
            <h1>微縮樂園</h1>
            <p className="eyebrow">Mini Campus 3D Immersive Web</p>
          </header>
          <main className="auth-fullscreen-main">
            {renderStage()}
          </main>
        </div>
      </div>
    )
  }

  return (
    <div className="shell shell-3d" onMouseMove={handleShellMouseMove}>
      <Campus3D
        currentStage={currentStage}
        timeOfDay={timeOfDay}
        activeSceneId={activeSceneId}
        onSelectScene={handleSelectSceneFrom3D}
        onInit={(manager) => {
          campus3DManagerRef.current = manager
        }}
        avatarColor={profile.avatar_color}
        avatarHat={profile.avatar_hat}
      />

      <header className={`hero-panel-3d ${panelCollapsed ? 'collapsed' : ''}`}>
        <div className="hero-copy-3d">
          <h1>微縮樂園</h1>
          <p className="eyebrow">Mini Campus 3D Immersive Web</p>
          {currentStage !== 'auth' && currentStage !== 'entry' && currentStage !== 'profile' && (
            <div className="header-actions">
              <button type="button" className="header-mini-btn" onClick={() => { setProfileStep(0); setCurrentStage('profile') }}>
                📝 修改資料
              </button>
              <button type="button" className="header-mini-btn ghost" onClick={handleSignOut}>
                🚪 登出
              </button>
            </div>
          )}
        </div>
      </header>

      {/* 1. 當面板收起時，在左側渲染精緻的懸浮展開按鈕 */}
      {panelCollapsed && currentStage !== 'auth' && (
        <button 
          type="button" 
          className="panel-expand-trigger" 
          onClick={() => setPanelCollapsed(false)}
          title="展開控制面板"
        >
          展開選單 ✦
        </button>
      )}

      {/* 2. 自由探索模式下，走近建築時的 Proximity 3D 懸浮交互提示窗 (Sky 光遇感) */}
      {currentStage === 'scene' && proximitySceneId && (
        <div className="proximity-interaction-bubble">
          <span className="proximity-emoji">{sceneEmoji[proximitySceneId]}</span>
          <div className="proximity-text">
            <strong>靠近了 {sceneById[proximitySceneId]?.name}</strong>
            <span>按【Enter】進入或點擊玩遊戲</span>
          </div>
          <div className="proximity-actions" style={{ display: 'flex', gap: '8px' }}>
            <button 
              type="button" 
              className="proximity-enter-btn"
              onClick={() => handleSelectSceneFrom3D(proximitySceneId)}
            >
              進入 ✦
            </button>
            <button 
              type="button" 
              className="proximity-game-btn animate-perfect-glow"
              onClick={() => handleStartGame(proximitySceneId, 'exploring')}
              style={{
                background: 'linear-gradient(135deg, #fbbf24, #d97706)',
                color: '#fff',
                border: 'none',
                padding: '6px 14px',
                borderRadius: '16px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                boxShadow: '0 4px 10px rgba(245, 158, 11, 0.3)',
                transition: 'all 0.2s',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              🎮 玩遊戲
            </button>
          </div>
        </div>
      )}

      {/* 3. 加好友「交換角色卡」金粉 3D 翻轉重合儀式 Modal */}
      {friendModalOpen && currentFriendMatch && (
        <div className="friend-exchange-modal-backdrop">
          <div className={`friend-exchange-modal-card ${friendStatus}`}>
            <div className="exchange-modal-header">
              <h3>✦ 互換角色卡 ✦</h3>
              <p className="exchange-modal-subtitle">Mini Campus Card Exchange</p>
            </div>

            <div className="cards-exchange-arena">
              {/* 玩家角色卡 */}
              <div className="exchange-card player-card">
                <div className="card-inner">
                  <div className="card-avatar">👤</div>
                  <h4>{profile.nickname || '玩家'}</h4>
                  <p>{profile.age || '22'} 歲</p>
                  <span className="card-role">探索者</span>
                </div>
              </div>

              {/* 配對對象角色卡 */}
              <div className="exchange-card match-card-exchange">
                <div className="card-inner">
                  <div className="card-avatar">{currentFriendMatch.nickname[0]}</div>
                  <h4>{currentFriendMatch.nickname}</h4>
                  <p>{currentFriendMatch.age} 歲</p>
                  <span className="card-role">{currentFriendMatch.personality}</span>
                </div>
              </div>
            </div>

            {friendStatus === 'animating' ? (
              <div className="exchange-status-text animate-pulse">
                <span className="sparkle-icon">✨</span> 正在交換微縮角色卡...
              </div>
            ) : (
              <div className="exchange-status-text success">
                <h4>🎉 互加好友成功！</h4>
                <p>你們已交換角色卡，並永久儲存於好友名冊中。</p>
                
                <button 
                  type="button" 
                  className="primary-button exchange-close-btn"
                  onClick={() => {
                    setFriendModalOpen(false)
                    setUnlockedContact(null) // 重置解鎖狀態
                    setActiveTab('friends') // 自動切換到通訊錄分頁
                  }}
                >
                  進入好友手帳名冊 📖
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. 主控制面板，綁定 panelCollapsed 控制 */}
      <main 
        className={`single-stage-layout single-stage-3d stage-${currentStage} ${panelCollapsed ? 'collapsed' : ''}`} 
      >
        {renderStage()}
      </main>

      {/* 5. 迷你遊戲懸浮視窗 */}
      {activeGame && (
        <MiniGameModal
          activeGame={activeGame}
          onClose={() => setActiveGame(null)}
          onComplete={handleGameComplete}
          characterName={
            selectedMatchId
              ? (mockUsers.find(u => u.id === selectedMatchId) || customSelectedMatch)?.nickname
              : null
          }
        />
      )}

    </div>
  )
}

export default App

