import { useEffect, useRef, useState } from 'react'
import { Campus3DManager } from './Campus3DManager.js'
import { soundManager } from './SoundManager.js'

export default function Campus3D({ currentStage, timeOfDay, activeSceneId, onSelectScene, onInit, avatarColor, avatarHat }) {
  const canvasRef = useRef(null)
  const managerRef = useRef(null)
  const [isMuted, setIsMuted] = useState(soundManager.isMuted())

  // 使用 useRef 保存 onSelectScene 回調，確保 3D 初始化時不依賴函數參考的改變
  const onSelectSceneRef = useRef(onSelectScene)
  useEffect(() => {
    onSelectSceneRef.current = onSelectScene
  }, [onSelectScene])

  useEffect(() => {
    if (!canvasRef.current) return

    // 傳入轉發回調，內部調用時總能存取到最新的 onSelectScene
    const manager = new Campus3DManager(canvasRef.current, (sceneId) => {
      onSelectSceneRef.current?.(sceneId)
    })
    managerRef.current = manager
    onInit?.(manager)

    // 嘗試自動初始化或恢復背景音樂
    soundManager.init()

    return () => {
      manager.dispose()
      managerRef.current = null
      soundManager.dispose()
    }
  }, []) // 依賴為空，保證 3D 只會被初始化一次

  useEffect(() => {
    if (managerRef.current) {
      managerRef.current.updateState(currentStage, timeOfDay, activeSceneId)
    }
  }, [currentStage, timeOfDay, activeSceneId])

  useEffect(() => {
    console.log("Campus3D received avatar customization props - color:", avatarColor, "hat:", avatarHat)
    if (managerRef.current) {
      console.log("Applying customization to 3D manager...")
      managerRef.current.updateLocalAvatarPreview(avatarColor, avatarHat)
    } else {
      console.log("3D manager is not initialized yet in Campus3D.")
    }
  }, [avatarColor, avatarHat])

  const toggleMute = (e) => {
    e.stopPropagation()
    const nextMuted = !isMuted
    soundManager.setMuted(nextMuted)
    setIsMuted(nextMuted)
    if (!nextMuted) {
      soundManager.playClick()
    }
  }

  const handleInteraction = () => {
    soundManager.init()
  }

  return (
    <div className="campus-3d-container" onPointerDown={handleInteraction}>
      <canvas ref={canvasRef} className="campus-3d-canvas" />
      
      <button 
        className={`campus-3d-audio-toggle ${isMuted ? 'muted' : 'playing'}`}
        onClick={toggleMute}
        title={isMuted ? "開啟背景音樂與音效" : "靜音背景音樂與音效"}
        aria-label="Toggle Audio"
      >
        {isMuted ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" fillOpacity="0.2"></path>
            <line x1="23" y1="9" x2="17" y2="15"></line>
            <line x1="17" y1="9" x2="23" y2="15"></line>
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" fillOpacity="0.2"></path>
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path>
          </svg>
        )}
      </button>

      <div className="campus-3d-overlay-hint">
        <span>按住滑鼠拖曳旋轉 • 點擊地標切換場景 • 鍵盤 WASD / 方向鍵控制木偶行走</span>
      </div>
    </div>
  )
}


