// ============================================================
// MultiplayerManager.js — Supabase Realtime & Presence Controller
// ============================================================

import { supabase } from './supabaseClient.js'

class MultiplayerManager {
  constructor() {
    this.channel = null
    this.myUserId = null
    this.callbacks = {
      onPlayerJoin: () => {},
      onPlayerLeave: () => {},
      onPlayerMove: () => {},
    }
    this.onlinePlayers = {} // Track other players' states in memory
  }

  // Initialize connection, join channel, and start tracking presence
  init(userId, myProfileState, callbacks) {
    if (this.channel) {
      this.disconnect()
    }

    this.myUserId = userId
    this.callbacks = { ...this.callbacks, ...callbacks }
    this.onlinePlayers = {}

    // 1. Join a global multiplayer channel
    this.channel = supabase.channel('campus-multiplayer', {
      config: {
        presence: {
          key: userId,
        },
      },
    })

    // 2. Set up Presence listeners (tracks who is online)
    this.channel
      .on('presence', { event: 'sync' }, () => {
        const state = this.channel.presenceState()
        this.handlePresenceSync(state)
      })
      .on('presence', { event: 'join' }, ({ key, newPresences }) => {
        // Triggered when a new user logs in
        if (key !== this.myUserId && newPresences && newPresences[0]) {
          const newPlayer = newPresences[0]
          this.onlinePlayers[key] = newPlayer
          this.callbacks.onPlayerJoin(key, newPlayer)
        }
      })
      .on('presence', { event: 'leave' }, ({ key }) => {
        // Triggered when a user logs out or closes the tab
        if (key !== this.myUserId) {
          delete this.onlinePlayers[key]
          this.callbacks.onPlayerLeave(key)
        }
      })

    // 3. Set up Broadcast listener (tracks real-time coordinates movement)
    this.channel.on('broadcast', { event: 'player-move' }, (payload) => {
      const { userId: senderId, x, z, rotY } = payload.payload
      if (senderId !== this.myUserId) {
        this.callbacks.onPlayerMove(senderId, x, z, rotY)
      }
    })

    // 4. Subscribe and start tracking my own presence in database
    this.channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        // Broadcast my profile and initial 3D position
        await this.channel.track({
          userId: this.myUserId,
          nickname: myProfileState.nickname || '探索者',
          avatarColor: myProfileState.avatar_color || '#E8714A',
          avatarHat: myProfileState.avatar_hat || 'leaf',
          x: 0,
          z: 28,
          rotY: Math.PI,
        })
      }
    })
  }

  // Handle mass synchronization of online players (e.g. on initial load)
  handlePresenceSync(presenceState) {
    Object.keys(presenceState).forEach((userId) => {
      if (userId === this.myUserId) return

      const presences = presenceState[userId]
      if (presences && presences[0]) {
        const p = presences[0]
        
        // If not tracked yet, spawn them!
        if (!this.onlinePlayers[userId]) {
          this.onlinePlayers[userId] = p
          this.callbacks.onPlayerJoin(userId, p)
        }
      }
    })

    // Clean up players that are no longer in the sync state
    Object.keys(this.onlinePlayers).forEach((userId) => {
      if (!presenceState[userId]) {
        delete this.onlinePlayers[userId]
        this.callbacks.onPlayerLeave(userId)
      }
    })
  }

  // Broadcast local avatar position to all online players with low latency
  broadcastPosition(x, z, rotY) {
    if (!this.channel || !this.myUserId) return

    this.channel.send({
      type: 'broadcast',
      event: 'player-move',
      payload: {
        userId: this.myUserId,
        x,
        z,
        rotY,
      },
    })
  }

  disconnect() {
    if (this.channel) {
      this.channel.untrack()
      supabase.removeChannel(this.channel)
      this.channel = null
    }
    this.myUserId = null
    this.onlinePlayers = {}
  }
}

export const multiplayerManager = new MultiplayerManager()
export default multiplayerManager
