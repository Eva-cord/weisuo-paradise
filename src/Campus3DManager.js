import * as THREE from 'three'
import { soundManager } from './SoundManager.js'
import { multiplayerManager } from './MultiplayerManager.js'


export class Campus3DManager {
  constructor(canvas, onSelectScene) {
    this.canvas = canvas
    this.onSelectScene = onSelectScene

    // Core Setup
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0xbae6fd) // Default day sky

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000)
    this.camera.position.set(0, 60, 90)

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true })
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.outputColorSpace = THREE.SRGBColorSpace

    // Camera targets for smooth lerping
    this.targetCamPos = new THREE.Vector3(0, 55, 85)
    this.currentLookAt = new THREE.Vector3(0, 0, 10)
    this.targetLookAt = new THREE.Vector3(0, 0, 10)

    // Orbit controls state (custom drag implementation for seamless lerp integration)
    this.isDragging = false
    this.previousMousePos = { x: 0, y: 0 }
    this.spherical = new THREE.Spherical(100, Math.PI / 3, 0)

    // 精確點擊狀態 (分離拖曳旋轉與點擊)
    this.pointerDownPos = { x: 0, y: 0 }
    this.pointerDownTime = 0

    // 3D 角色與動態屬性
    this.avatarGroup = null
    this.avatarCrown = null
    this.leftLeg = null
    this.rightLeg = null
    this.avatarTargetPos = null
    this.keys = { 
      w: false, a: false, s: false, d: false, 
      arrowup: false, arrowdown: false, arrowleft: false, arrowright: false 
    }
    this.isMoving = false
    this.lastFootstepTime = 0
    this.activeProximityScene = null // 當前靠近的場景 ID
    this.lastProximityScene = null   // 用於偵測靠近邊界觸發音效
    this.otherPlayers = {}           // 儲存其他連線玩家的 3D 模型組

    // --- Dynamic Elements Arrays ---
    this.clouds = []
    this.swayingTrees = []
    this.swingingLanterns = []
    this.stringLights = []
    this.fountainWaterParticles = []
    this.trailParticles = []
    this.envParticles = []
    this.physicsProps = []
    this.streetLights = []

    // Lighting (Warm baked diorama style)
    this.ambientLight = new THREE.AmbientLight(0xdbeafe, 0.8) // Soft bluish ambient to fill shadows
    this.scene.add(this.ambientLight)

    this.dirLight = new THREE.DirectionalLight(0xfffaed, 1.6) // Warm golden main sunlight
    this.dirLight.position.set(60, 85, 45)
    this.dirLight.castShadow = true
    this.dirLight.shadow.mapSize.width = 2048
    this.dirLight.shadow.mapSize.height = 2048
    this.dirLight.shadow.camera.near = 0.5
    this.dirLight.shadow.camera.far = 250
    const d = 75
    this.dirLight.shadow.camera.left = -d
    this.dirLight.shadow.camera.right = d
    this.dirLight.shadow.camera.top = d
    this.dirLight.shadow.camera.bottom = -d
    this.dirLight.shadow.bias = -0.0002 // Fine-tuned to eliminate shadow acne stripes
    this.scene.add(this.dirLight)

    // Warm fill light from opposite angle for volumetric depth
    this.fillLight = new THREE.DirectionalLight(0xffeedd, 0.5)
    this.fillLight.position.set(-60, 40, -40)
    this.scene.add(this.fillLight)

    // Interactive Objects tracking
    this.interactives = []
    this.raycaster = new THREE.Raycaster()
    this.mouse = new THREE.Vector2()
    this.hoveredObject = null

    // Time of Day animation targets
    this.targetBgColor = new THREE.Color(0xbae6fd)
    this.targetDirColor = new THREE.Color(0xfffaed)
    this.targetAmbColor = new THREE.Color(0xdbeafe)
    this.targetDirIntensity = 1.6
    this.targetAmbIntensity = 0.8

    // Build the Diorama World
    this.buildWorld()

    // Event Listeners
    this.onResize = this.onResize.bind(this)
    this.onPointerMove = this.onPointerMove.bind(this)
    this.onPointerDown = this.onPointerDown.bind(this)
    this.onPointerUp = this.onPointerUp.bind(this)
    this.onPointerLeave = this.onPointerLeave.bind(this)
    this.onKeyDown = this.onKeyDown.bind(this)
    this.onKeyUp = this.onKeyUp.bind(this)

    window.addEventListener('resize', this.onResize)
    this.canvas.addEventListener('pointermove', this.onPointerMove)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    this.canvas.addEventListener('pointerup', this.onPointerUp)
    this.canvas.addEventListener('pointerleave', this.onPointerLeave)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)

    // Start Loop
    this.isRunning = true
    this.tick()
  }

  // --- PROCEDURAL TEXTURES ---
  createVolleyballTexture() {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')
    
    ctx.fillStyle = '#ffffff' // White base
    ctx.fillRect(0, 0, 256, 256)

    // Draw yellow and blue curved panels (classic volleyball look)
    ctx.fillStyle = '#fbbf24' // Yellow
    ctx.beginPath()
    ctx.arc(64, 64, 90, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#2563eb' // Blue
    ctx.beginPath()
    ctx.arc(192, 192, 90, 0, Math.PI * 2)
    ctx.fill()

    // Draw panels lines / seams
    ctx.strokeStyle = '#64748b'
    ctx.lineWidth = 4
    ctx.beginPath()
    // Draw horizontal/vertical lines
    ctx.arc(128, 128, 126, 0, Math.PI * 2)
    ctx.moveTo(0, 128)
    ctx.quadraticCurveTo(128, 64, 256, 128)
    ctx.moveTo(0, 128)
    ctx.quadraticCurveTo(128, 192, 256, 128)
    ctx.moveTo(128, 0)
    ctx.quadraticCurveTo(64, 128, 128, 256)
    ctx.moveTo(128, 0)
    ctx.quadraticCurveTo(192, 128, 128, 256)
    ctx.stroke()

    return new THREE.CanvasTexture(canvas)
  }

  createCardboardBoxTexture() {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 256
    const ctx = canvas.getContext('2d')

    // Kraft paper brown background
    ctx.fillStyle = '#b45309'
    ctx.fillRect(0, 0, 256, 256)

    // Subtle cardboard texture stripes
    ctx.fillStyle = '#a16207'
    for (let i = 0; i < 256; i += 8) {
      ctx.fillRect(i, 0, 2, 256)
    }

    // Packing tape (dark brown)
    ctx.fillStyle = '#451a03'
    ctx.fillRect(108, 0, 40, 256)

    // Shipping label (white rectangle)
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(25, 75, 65, 85)

    // Fake text lines on label
    ctx.fillStyle = '#334155'
    ctx.fillRect(35, 90, 45, 5)
    ctx.fillRect(35, 105, 40, 5)
    ctx.fillRect(35, 120, 30, 5)

    // Tiny barcode
    ctx.fillStyle = '#000000'
    for (let i = 0; i < 9; i++) {
      ctx.fillRect(35 + i * 5, 135, i % 3 === 0 ? 3 : 1.5, 15)
    }

    return new THREE.CanvasTexture(canvas)
  }

  getGroundHeight(x, z) {
    // 1. Fountain path base (circular)
    const distToFountain = Math.hypot(x, z - 20)
    if (distToFountain < 8.5) {
      return 0.755
    }

    // 2. Track base (box)
    // Center at 25, -22, size 32, 22
    // x: [9, 41], z: [-33, -11]
    if (x >= 9 && x <= 41 && z >= -33 && z <= -11) {
      return 0.9
    }

    // 3. Pathways (boxes)
    // Main path: x: [-6, 6], z: [5, 45]
    if (x >= -6 && x <= 6 && z >= 5 && z <= 45) {
      return 0.66
    }
    // Horizontal path: x: [-37.5, 37.5], z: [3, 13]
    if (x >= -37.5 && x <= 37.5 && z >= 3 && z <= 13) {
      return 0.658
    }
    // North path: x: [-25, 25], z: [-23, -13]
    // Connecting path: x: [-5, 5], z: [-15, 5]
    if (x >= -5 && x <= 5 && z >= -15 && z <= 5) {
      return 0.654
    }

    // Default grass/lawn height
    return 0.6
  }

  // --- BUILD THE WORLD ---
  buildWorld() {
    // Master Group
    this.worldGroup = new THREE.Group()
    this.scene.add(this.worldGroup)

    // 1. Base Platform (Circular Toy Box / Clay Foundation)
    const baseGeo = new THREE.CylinderGeometry(75, 75, 6, 64)
    const baseMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 })
    const baseMesh = new THREE.Mesh(baseGeo, baseMat)
    baseMesh.position.set(0, -3, 0)
    baseMesh.receiveShadow = true
    this.worldGroup.add(baseMesh)

    // 2. Lush Lawn — two-tone for visual richness
    const lawnGeo = new THREE.CylinderGeometry(72, 72, 0.6, 64)
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x6dd68a, roughness: 0.7 })
    const lawnMesh = new THREE.Mesh(lawnGeo, lawnMat)
    lawnMesh.position.set(0, 0.3, 0)
    lawnMesh.receiveShadow = true
    this.worldGroup.add(lawnMesh)

    // 2b. Campus Boundary Hedge Ring — gives campus a cozy "toy world" enclosed feel
    this.createBoundaryHedges()

    // 3. Roads & Pathways
    this.createPathways()

    // 4. Entrance Gate ('gate')
    this.createGate()

    // 5. Central Courtyard ('courtyard')
    this.createCourtyard()

    // 6. Cafe Corner ('cafe')
    this.createCafe()

    // 7. Library ('library')
    this.createLibrary()

    // 8. Track Stadium ('track')
    this.createTrack()

    // 9. Music Room ('music-room')
    this.createMusicRoom()

    // 10. NEW: Central Teaching Block & Clock Tower (fills the empty north)
    this.createTeachingBlock()


    // 12. NEW: Greenhouse / Botanical Garden (fills center-left gap)
    this.createGreenhouse()

    // 13. NEW: Rose Garden & Sculpture plaza (fills front-right)
    this.createRoseGarden()

    // 14. NEW: Bicycle Shelter (fills front-left)
    this.createBicycleShelter()

    // 15. NEW: Outdoor study nook with umbrella tables (fills left side)
    this.createStudyNook(-38, 18)
    this.createStudyNook(38, 18)

    // 16. NEW: Bulletin board (near gate path)
    this.createBulletinBoard(-8, 40)
    this.createBulletinBoard(8, 40)

    // 17. Interactive Road Signs in front of each key location
    this.createRoadSign('gate', '建立角色卡', 0, 48, 0)
    this.createRoadSign('courtyard', '風庭草坡', 0, 30.5, 0)
    this.createRoadSign('cafe', '玻璃咖啡角', -18, 15, Math.PI / 6)
    this.createRoadSign('library', '圖書館窗廊', 18, 15, -Math.PI / 6)
    this.createRoadSign('track', '暮色跑道', 12, -14, -Math.PI / 4)
    this.createRoadSign('music-room', '練團教室', -12, -14, Math.PI / 4)

    // 18. Trees — now in grove clusters, not scattered lonely singles
    // Cherry blossom grove near library (right side)
    this.createTree(36, 0.6, 28, 1.3, 'cherry')
    this.createTree(38, 0.6, 24, 1.1, 'cherry')
    this.createTree(40, 0.6, 31, 1.4, 'cherry')
    // Maple grove near music room (left side)
    this.createTree(-36, 0.6, 28, 1.2, 'maple')
    this.createTree(-40, 0.6, 24, 1.3, 'maple')
    this.createTree(-38, 0.6, 32, 1.1, 'maple')
    // Pine trees near track (back right)
    this.createTree(46, 0.6, -10, 1.2, 'pine')
    this.createTree(50, 0.6, -18, 1.4, 'pine')
    this.createTree(43, 0.6, -22, 1.1, 'pine')
    // Pines near teaching block (back)
    this.createTree(-10, 0.6, -44, 1.2, 'pine')
    this.createTree(10, 0.6, -44, 1.3, 'pine')
    this.createTree(-20, 0.6, -40, 1.1, 'cherry')
    this.createTree(20, 0.6, -40, 1.2, 'maple')
    // Corner trees
    this.createTree(-50, 0.6, 5, 1.2, 'maple')
    this.createTree(50, 0.6, 5, 1.3, 'cherry')

    // 19. Clouds (Removed per user request)
    // this.createClouds()

    // 20. Create 3D Avatar Puppet
    this.createAvatar()

    // 21. Create Physics-based Interactive Toys
    this.createPhysicsProps()

    // 22. Create Environment Particles
    this.createEnvironmentParticles()
    // 23. Campus Decorations (Vending machines, Food stall, Bicycles, Street lights, Trash cans)
    this.createVendingMachine(6.8, -10.5, -Math.PI / 2, 0x2563eb)
    this.createVendingMachine(6.8, -12.5, -Math.PI / 2, 0xdc2626)
    this.createTrashCan(6.8, -8.5)

    this.createFoodStall(-8, 28, Math.PI)
    this.createTrashCan(-11, 28)

    this.createBicycle(18, 17, -Math.PI / 6, 0x2563eb)
    this.createBicycle(19.5, 17.5, -Math.PI / 6, 0xdc2626)
    this.createBicycle(21, 18, -Math.PI / 6, 0xfacc15)
    this.createBicycle(-20, 16, Math.PI / 4, 0xfacc15)

    // 24. Campus Street Lights (Dynamic warm lighting along paths)
    this.createStreetLight(-8, 30)
    this.createStreetLight(8, 30)
    this.createStreetLight(-18, 12)
    this.createStreetLight(18, 12)
    this.createStreetLight(-6, 14)
    this.createStreetLight(6, 14)
    // Extra lights for new areas
    this.createStreetLight(-10, -6)
    this.createStreetLight(10, -6)
    this.createStreetLight(0, -28)
    this.createStreetLight(-32, 2)
    this.createStreetLight(32, 2)
  }

  // --- NEW: CAMPUS BOUNDARY HEDGES ---
  createBoundaryHedges() {

    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x2d6a2d, roughness: 0.8 })
    const hedgeCount = 40
    for (let i = 0; i < hedgeCount; i++) {
      const angle = (i / hedgeCount) * Math.PI * 2
      const r = 68
      const x = Math.cos(angle) * r
      const z = Math.sin(angle) * r
      const g = new THREE.Group()
      g.position.set(x, 0.6, z)
      // Wide low hedge block
      const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.4, 3.2), hedgeMat)
      base.position.y = 1.2
      base.castShadow = true
      g.add(base)
      // Rounded top puff
      const top = new THREE.Mesh(new THREE.SphereGeometry(2.0, 7, 5), hedgeMat)
      top.position.y = 2.8
      top.scale.set(1.3, 0.6, 0.9)
      g.add(top)
      // Occasional flower bush
      if (i % 4 === 0) {
        const flowerColors = [0xef4444, 0xfbbf24, 0xf472b6, 0xa78bfa]
        const flowerMat = new THREE.MeshStandardMaterial({ color: flowerColors[(i / 4) % flowerColors.length] })
        const flower = new THREE.Mesh(new THREE.SphereGeometry(0.9, 6, 4), flowerMat)
        flower.position.set(0.8, 2.5, 1.0)
        flower.scale.set(1.1, 0.7, 0.8)
        g.add(flower)
      }
      this.worldGroup.add(g)
    }
  }

  // --- NEW: CENTRAL TEACHING BLOCK & CLOCK TOWER ---
  createTeachingBlock() {
    const tbGroup = new THREE.Group()
    tbGroup.position.set(0, 0.6, -36)
    tbGroup.userData = { type: 'decoration-building' }

    const brickMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 })
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.5 })
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.4 })
    const windowGlowMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 0.8, roughness: 0.2 })
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 })

    // Foundation steps
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(28, 0.7, 14), stoneMat)
    step1.position.y = 0.35
    step1.receiveShadow = true
    tbGroup.add(step1)
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(26, 0.7, 12), stoneMat)
    step2.position.y = 1.05
    tbGroup.add(step2)

    // Main building body — 3 storeys
    const body = new THREE.Mesh(new THREE.BoxGeometry(24, 14, 10), brickMat)
    body.position.y = 8.7
    body.castShadow = true
    body.receiveShadow = true
    tbGroup.add(body)

    // Stone window trim strips per floor
    for (let floor = 0; floor < 3; floor++) {
      const floorY = 4.5 + floor * 4.5
      // window row: 4 windows per floor
      for (let w = -4; w <= 4; w += 2.8) {
        // Window frame (stone)
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.6, 0.3), whiteMat)
        frame.position.set(w, floorY, 5.15)
        tbGroup.add(frame)
        // Window glow
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.2), windowGlowMat)
        win.position.set(w, floorY, 5.2)
        tbGroup.add(win)
      }
    }

    // Cornice / decorative top edge
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(24.8, 0.8, 10.8), stoneMat)
    cornice.position.y = 16.1
    cornice.castShadow = true
    tbGroup.add(cornice)

    // Gable roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(25, 1.2, 11.2), roofMat)
    roof.position.y = 16.9
    tbGroup.add(roof)

    // Classic front columns (4 columns)
    for (let cx = -7.5; cx <= 7.5; cx += 5) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 12, 10), whiteMat)
      col.position.set(cx, 7.6, 5.8)
      col.castShadow = true
      tbGroup.add(col)
      // Column capital
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.4), whiteMat)
      cap.position.set(cx, 13.8, 5.8)
      tbGroup.add(cap)
    }

    // Front pediment (triangular)
    const pedGeo = new THREE.ConeGeometry(10, 3.5, 4)
    pedGeo.rotateY(Math.PI / 4)
    const pedMesh = new THREE.Mesh(pedGeo, stoneMat)
    pedMesh.scale.set(0.95, 1, 0.08)
    pedMesh.position.set(0, 14.5, 5.8)
    tbGroup.add(pedMesh)

    // Clock Tower (centered on top)
    const tower = new THREE.Group()
    tower.position.set(0, 17.0, -1)

    const towerBody = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 12, 10), brickMat)
    towerBody.castShadow = true
    tower.add(towerBody)

    // Tower windows
    for (let a = 0; a < 4; a++) {
      const angle = (a / 4) * Math.PI * 2
      const tw = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.0, 0.3), windowGlowMat)
      tw.position.set(Math.cos(angle) * 2.3, 2.5, Math.sin(angle) * 2.3)
      tw.rotation.y = angle
      tower.add(tw)
    }

    // Clock face (4 sides)
    for (let a = 0; a < 4; a++) {
      const angle = (a / 4) * Math.PI * 2
      const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.2, 16), whiteMat)
      clockFace.rotation.x = Math.PI / 2
      clockFace.position.set(Math.cos(angle) * 2.35, 5.5, Math.sin(angle) * 2.35)
      clockFace.rotation.y = angle
      tower.add(clockFace)
      // Clock hands
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 0.08), new THREE.MeshStandardMaterial({ color: 0x1e293b }))
      hand.position.set(Math.cos(angle) * 2.36, 5.9, Math.sin(angle) * 2.36)
      hand.rotation.y = angle
      tower.add(hand)
    }

    // Tower conical roof
    const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 5, 8), roofMat)
    towerRoof.position.y = 9.5
    towerRoof.castShadow = true
    tower.add(towerRoof)

    // Spire on top
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.15, 3.5, 6), new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.8 }))
    spire.position.y = 12.5
    tower.add(spire)

    tbGroup.add(tower)
    this.worldGroup.add(tbGroup)
  }

  // --- NEW: BASKETBALL COURT ---
  createBasketballCourt() {
    const bcGroup = new THREE.Group()
    bcGroup.position.set(9, 0.6, -6)
    bcGroup.userData = { type: 'decoration-building' }

    // Court surface — dark red with two-tone markings
    const courtMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.6 })
    const court = new THREE.Mesh(new THREE.BoxGeometry(18, 0.25, 12), courtMat)
    court.position.y = 0.13
    court.receiveShadow = true
    bcGroup.add(court)

    // Court line paint (white)
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
    // Center circle
    const circle = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.12, 4, 32), lineMat)
    circle.rotation.x = Math.PI / 2
    circle.position.y = 0.27
    bcGroup.add(circle)
    // Half-court line
    const halfLine = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 12), lineMat)
    halfLine.position.y = 0.27
    bcGroup.add(halfLine)
    // Outer boundary lines
    const outline = new THREE.Mesh(new THREE.BoxGeometry(18, 0.05, 0.14), lineMat)
    outline.position.set(0, 0.27, 6)
    bcGroup.add(outline)
    const outline2 = outline.clone()
    outline2.position.set(0, 0.27, -6)
    bcGroup.add(outline2)
    // Three-point arcs (approximate with scaled torus)
    const arc1 = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.12, 4, 32, Math.PI), lineMat)
    arc1.rotation.x = Math.PI / 2
    arc1.position.set(-6, 0.28, 0)
    bcGroup.add(arc1)
    const arc2 = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.12, 4, 32, Math.PI), lineMat)
    arc2.rotation.x = Math.PI / 2
    arc2.rotation.z = Math.PI
    arc2.position.set(6, 0.28, 0)
    bcGroup.add(arc2)

    // Basketball hoops — left and right
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6 })
    const boardMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, transparent: true, opacity: 0.7 })
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.5 })

    for (let side = -1; side <= 1; side += 2) {
      const hoopGroup = new THREE.Group()
      hoopGroup.position.set(side * 9.5, 0, 0)

      // Main pole
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 6.5, 8), poleMat)
      pole.position.set(0, 3.25, side * -1.5)
      pole.castShadow = true
      hoopGroup.add(pole)

      // Backboard
      const board = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.15), boardMat)
      board.position.set(0, 6.5, side * -1.1)
      board.castShadow = true
      hoopGroup.add(board)
      // Board inner rectangle
      const innerBoard = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 0.16), new THREE.MeshStandardMaterial({ color: 0xff4444, transparent: true, opacity: 0.3 }))
      innerBoard.position.set(0, 6.5, side * -1.08)
      hoopGroup.add(innerBoard)

      // Rim
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.06, 6, 24), rimMat)
      rim.rotation.x = Math.PI / 2
      rim.position.set(0, 5.9, side * -0.5)
      hoopGroup.add(rim)

      // Net (thin cylinder segments)
      const netMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
      for (let n = 0; n < 8; n++) {
        const nAngle = (n / 8) * Math.PI * 2
        const netStrand = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.8, 3), netMat)
        netStrand.position.set(Math.cos(nAngle) * 0.5, 5.5, side * -0.5 + Math.sin(nAngle) * 0.5)
        hoopGroup.add(netStrand)
      }

      bcGroup.add(hoopGroup)
    }

    // Low fence border
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.5 })
    for (let fx = -9; fx <= 9; fx += 3) {
      const fp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 0.18), fenceMat)
      fp.position.set(fx, 0.9, 6.3)
      fp.castShadow = true
      bcGroup.add(fp)
      const fp2 = fp.clone()
      fp2.position.z = -6.3
      bcGroup.add(fp2)
    }
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.12, 0.12), fenceMat)
    rail1.position.set(0, 1.35, 6.3)
    bcGroup.add(rail1)
    const rail2 = rail1.clone(); rail2.position.z = -6.3
    bcGroup.add(rail2)

    this.worldGroup.add(bcGroup)
  }

  // --- NEW: GREENHOUSE / BOTANICAL GARDEN ---
  createGreenhouse() {
    const ghGroup = new THREE.Group()
    ghGroup.position.set(-42, 0.6, -22)
    ghGroup.userData = { type: 'decoration-building' }

    const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.6, roughness: 0.2 })
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x86efac, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35
    })
    const plantMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 })
    const darkPlantMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.7 })

    // Stone base
    const base = new THREE.Mesh(new THREE.BoxGeometry(14, 0.8, 10), new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.6 }))
    base.position.y = 0.4
    base.receiveShadow = true
    ghGroup.add(base)

    // Main glass box body
    const glassBox = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 8.5), glassMat)
    glassBox.position.y = 4.3
    glassBox.castShadow = false
    ghGroup.add(glassBox)

    // White frame grid — vertical
    for (let gx = -6; gx <= 6; gx += 3) {
      const vf = new THREE.Mesh(new THREE.BoxGeometry(0.15, 7.5, 0.15), frameMat)
      vf.position.set(gx, 4.3, 4.25)
      ghGroup.add(vf)
      const vfb = vf.clone(); vfb.position.z = -4.25
      ghGroup.add(vfb)
    }
    // Horizontal frames
    for (let gy = 1; gy <= 7; gy += 2) {
      const hf = new THREE.Mesh(new THREE.BoxGeometry(12.3, 0.15, 0.15), frameMat)
      hf.position.set(0, gy, 4.25)
      ghGroup.add(hf)
      const hfb = hf.clone(); hfb.position.z = -4.25
      ghGroup.add(hfb)
    }

    // Arched glass roof
    const roofGlass = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 12.5, 10, 1, false, 0, Math.PI), glassMat)
    roofGlass.rotation.z = Math.PI / 2
    roofGlass.position.y = 7.8
    ghGroup.add(roofGlass)
    // Roof frame ribs
    for (let ri = -5.5; ri <= 5.5; ri += 2.5) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(5, 0.08, 4, 16, Math.PI), frameMat)
      rib.rotation.y = Math.PI / 2
      rib.position.set(ri, 7.8, 0)
      ghGroup.add(rib)
    }

    // Plants inside (visible through glass)
    const plantPositions = [
      { x: -3.5, z: -2, h: 4.5, r: 1.0 },
      { x: 0, z: 1, h: 6.0, r: 1.3 },
      { x: 3, z: -1.5, h: 3.5, r: 0.9 },
      { x: -2, z: 2, h: 2.5, r: 0.7 },
      { x: 2.5, z: 2, h: 5.0, r: 1.1 },
    ]
    plantPositions.forEach(p => {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, p.h, 6), new THREE.MeshStandardMaterial({ color: 0x5c2e0b }))
      stem.position.set(p.x, p.h / 2 + 0.9, p.z)
      ghGroup.add(stem)
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(p.r, 0), p.z > 0 ? darkPlantMat : plantMat)
      crown.position.set(p.x, p.h + 0.9, p.z)
      crown.castShadow = true
      ghGroup.add(crown)
      // Flower pots
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.35, 0.7, 8), new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 }))
      pot.position.set(p.x, 0.95, p.z)
      ghGroup.add(pot)
    })

    // Sign above door
    const signMat = new THREE.MeshStandardMaterial({ color: 0x15803d, emissive: 0x15803d, emissiveIntensity: 0.3 })
    const signboard = new THREE.Mesh(new THREE.BoxGeometry(4, 0.8, 0.2), signMat)
    signboard.position.set(0, 8, 4.35)
    ghGroup.add(signboard)

    this.worldGroup.add(ghGroup)
  }

  // --- NEW: ROSE GARDEN & SCULPTURE PLAZA ---
  createRoseGarden() {
    const rgGroup = new THREE.Group()
    rgGroup.position.set(17, 0.6, 26)
    rgGroup.userData = { type: 'decoration' }

    // Circular stone plaza base
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 0.3, 24), new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.6 }))
    plaza.position.y = 0.15
    plaza.receiveShadow = true
    rgGroup.add(plaza)

    // Circular path ring
    const pathRing = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.8, 4, 24), new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.5 }))
    pathRing.rotation.x = Math.PI / 2
    pathRing.position.y = 0.32
    rgGroup.add(pathRing)

    // Rose bushes around ring
    const roseColors = [0xef4444, 0xfbbf24, 0xf472b6, 0xfca5a5, 0xfde68a]
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2
      const roseGroup = new THREE.Group()
      roseGroup.position.set(Math.cos(angle) * 5.5, 0, Math.sin(angle) * 5.5)

      const bushMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.8 })
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 0), bushMat)
      bush.position.y = 0.9
      bush.scale.set(1.2, 0.8, 1.0)
      roseGroup.add(bush)

      // Rose blooms
      const rMat = new THREE.MeshStandardMaterial({ color: roseColors[i % roseColors.length] })
      for (let r = 0; r < 3; r++) {
        const rose = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 4), rMat)
        rose.position.set((Math.random() - 0.5) * 0.8, 1.3 + Math.random() * 0.3, (Math.random() - 0.5) * 0.8)
        roseGroup.add(rose)
      }
      rgGroup.add(roseGroup)
    }

    // Central modern sculpture
    const sculptGroup = new THREE.Group()
    sculptGroup.position.y = 0.3

    // Pedestal
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 1.5, 6), new THREE.MeshStandardMaterial({ color: 0x475569 }))
    ped.position.y = 0.75
    sculptGroup.add(ped)

    // Abstract sculpture from stacked geometric shapes
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.8, roughness: 0.1 })
    const s1 = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), goldMat)
    s1.position.y = 2.4
    s1.rotation.y = 0.3
    sculptGroup.add(s1)
    const s2 = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.2, 5, 12), goldMat)
    s2.position.y = 3.8
    s2.rotation.x = Math.PI / 3
    sculptGroup.add(s2)
    const s3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), goldMat)
    s3.position.y = 4.8
    sculptGroup.add(s3)

    rgGroup.add(sculptGroup)
    this.worldGroup.add(rgGroup)
  }

  // --- NEW: BICYCLE SHELTER ---
  createBicycleShelter() {
    const bsGroup = new THREE.Group()
    bsGroup.position.set(-18, 0.6, 26)
    bsGroup.userData = { type: 'decoration' }

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.8 })
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.5 })
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.6 })

    // Concrete floor pad
    const pad = new THREE.Mesh(new THREE.BoxGeometry(12, 0.2, 5), new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.7 }))
    pad.position.y = 0.1
    pad.receiveShadow = true
    bsGroup.add(pad)

    // 3 wooden support posts
    for (let px = -4; px <= 4; px += 4) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.5, 0.3), woodMat)
      post.position.set(px, 2.45, 2.2)
      post.castShadow = true
      bsGroup.add(post)
      const postB = post.clone(); postB.position.z = -2.2
      bsGroup.add(postB)
    }

    // Sloped roof panels (3 angled boards)
    for (let rx = -4; rx <= 4; rx += 4) {
      const rPanel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 5.5), roofMat)
      rPanel.position.set(rx, 4.5, 0)
      rPanel.rotation.x = -0.12
      rPanel.castShadow = true
      bsGroup.add(rPanel)
    }

    // Metal bike racks
    for (let bi = -3.5; bi <= 3.5; bi += 2) {
      const rack = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.05, 4, 8, Math.PI), metalMat)
      rack.rotation.x = Math.PI / 2
      rack.position.set(bi, 0.7, 0)
      bsGroup.add(rack)
      rack.castShadow = true
    }

    // 4 bikes in the shelter
    const bikeColors = [0x3b82f6, 0xef4444, 0x10b981, 0xfbbf24]
    for (let bi = 0; bi < 4; bi++) {
      this.createBicycle(-3.5 + bi * 2.3 - 18, 26 - 0.5, 0, bikeColors[bi])
    }

    // Sign
    const sign = new THREE.Mesh(new THREE.BoxGeometry(5, 0.8, 0.2), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, emissive: 0x1e40af, emissiveIntensity: 0.4 }))
    sign.position.set(0, 5.2, 2.3)
    bsGroup.add(sign)

    this.worldGroup.add(bsGroup)
  }

  // --- NEW: OUTDOOR STUDY NOOK ---
  createStudyNook(x, z) {
    const snGroup = new THREE.Group()
    snGroup.position.set(x, 0.6, z)
    snGroup.userData = { type: 'decoration' }

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 })
    const umbrellaColors = [0x3b82f6, 0xef4444]
    const umbrellaColor = x < 0 ? umbrellaColors[0] : umbrellaColors[1]

    // Gravel/stone ground patch
    const patch = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.15, 12), new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.8 }))
    patch.position.y = 0.08
    patch.receiveShadow = true
    snGroup.add(patch)

    // Umbrella pole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5, 8), new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5 }))
    pole.position.y = 2.5
    pole.castShadow = true
    snGroup.add(pole)

    // Umbrella canopy (cone)
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(3.5, 1.5, 8), new THREE.MeshStandardMaterial({ color: umbrellaColor, roughness: 0.6 }))
    canopy.position.y = 5.2
    canopy.castShadow = true
    snGroup.add(canopy)

    // Fringe strips around canopy
    for (let fi = 0; fi < 8; fi++) {
      const fAngle = (fi / 8) * Math.PI * 2
      const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.4, 0.06), new THREE.MeshStandardMaterial({ color: 0xfef08a }))
      fringe.position.set(Math.cos(fAngle) * 3.2, 4.6, Math.sin(fAngle) * 3.2)
      snGroup.add(fringe)
    }

    // Round wooden table
    const table = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.15, 12), woodMat)
    table.position.y = 1.8
    table.castShadow = true
    snGroup.add(table)
    // Table leg
    const tLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.8, 6), woodMat)
    tLeg.position.y = 0.9
    snGroup.add(tLeg)

    // Books on table (3 colorful books)
    const bookColors = [0xef4444, 0x3b82f6, 0x10b981]
    bookColors.forEach((bc, bi) => {
      const book = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.38), new THREE.MeshStandardMaterial({ color: bc }))
      book.position.set(-0.3 + bi * 0.35, 1.94, 0.1 - bi * 0.15)
      book.rotation.y = (bi - 1) * 0.2
      snGroup.add(book)
    })

    // 2 wooden chairs
    for (let ci = -1; ci <= 1; ci += 2) {
      const chair = new THREE.Group()
      chair.position.set(ci * 2, 0, 0)

      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.0), woodMat)
      seat.position.y = 0.9
      chair.add(seat)
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.1), woodMat)
      back.position.set(0, 1.35, -0.45)
      chair.add(back)
      // Legs
      for (let lx = -0.4; lx <= 0.4; lx += 0.8) {
        for (let lz = -0.35; lz <= 0.35; lz += 0.7) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), woodMat)
          leg.position.set(lx, 0.45, lz)
          chair.add(leg)
        }
      }
      chair.rotation.y = ci < 0 ? 0.2 : -0.2
      snGroup.add(chair)
    }

    this.worldGroup.add(snGroup)
  }

  // --- NEW: BULLETIN BOARD ---
  createBulletinBoard(x, z) {
    const bbGroup = new THREE.Group()
    bbGroup.position.set(x, 0.6, z)
    bbGroup.userData = { type: 'decoration' }

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 })

    // Post
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.5, 0.25), woodMat)
    post.position.y = 2.25
    post.castShadow = true
    bbGroup.add(post)

    // Board frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.8, 0.3), woodMat)
    frame.position.y = 4.0
    frame.castShadow = true
    bbGroup.add(frame)

    // Cork board surface (tan)
    const cork = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 0.2), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.9 }))
    cork.position.y = 4.0
    cork.position.z = 0.1
    bbGroup.add(cork)

    // Pinned notices (colorful small cards)
    const cardColors = [0xef4444, 0xfbbf24, 0x3b82f6, 0x10b981, 0xa78bfa]
    const cardPositions = [
      { x: -0.9, y: 4.5 }, { x: 0.1, y: 4.6 }, { x: 0.9, y: 4.3 },
      { x: -0.7, y: 3.7 }, { x: 0.6, y: 3.5 }
    ]
    cardPositions.forEach((cp, ci) => {
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.55, 0.06),
        new THREE.MeshStandardMaterial({ color: cardColors[ci % cardColors.length] })
      )
      card.position.set(cp.x, cp.y, 0.22)
      card.rotation.z = (Math.random() - 0.5) * 0.3
      bbGroup.add(card)
      // Thumbtack (tiny sphere)
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 4), new THREE.MeshStandardMaterial({ color: 0xf43f5e }))
      pin.position.set(cp.x, cp.y + 0.22, 0.26)
      bbGroup.add(pin)
    })

    // Lean forward slightly so it's readable from camera
    bbGroup.rotation.y = x < 0 ? 0.3 : -0.3
    this.worldGroup.add(bbGroup)
  }

  // --- ENVIRONMENT: DRIFTING CLOUDS ---
  createClouds() {
    this.cloudGroup = new THREE.Group()
    this.worldGroup.add(this.cloudGroup)

    const cloudCoords = [
      { x: -40, y: 35, z: -20 },
      { x: 30, y: 38, z: -35 },
      { x: -20, y: 32, z: 30 },
      { x: 40, y: 36, z: 20 }
    ]

    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.1,
      flatShading: true
    })

    cloudCoords.forEach((coord, index) => {
      const singleCloud = new THREE.Group()
      singleCloud.position.set(coord.x, coord.y, coord.z)

      // Create a fluffy cloud out of nested low-poly spheres
      const spheresCount = 4 + Math.floor(Math.random() * 3)
      for (let i = 0; i < spheresCount; i++) {
        const radius = 2.5 + Math.random() * 3.5
        const sphereGeo = new THREE.SphereGeometry(radius, 8, 8)
        const mesh = new THREE.Mesh(sphereGeo, cloudMat)
        mesh.castShadow = false // Clouds don't need to cast shadows on diorama
        
        // Offset puff spheres
        mesh.position.set(
          (i - spheresCount / 2) * 2.8,
          (Math.random() - 0.5) * 1.5,
          (Math.random() - 0.5) * 1.8
        )
        singleCloud.add(mesh)
      }

      this.cloudGroup.add(singleCloud)
      this.clouds.push({
        group: singleCloud,
        speed: 0.015 + Math.random() * 0.02,
        startX: coord.x,
        range: 120 // wrap around
      })
    })
  }

  // --- ENVIRONMENT: NATURAL PARTICLES (櫻花/螢火蟲/花粉) ---
  createEnvironmentParticles() {
    // We will spawn a pool of 60 particles
    const particleCount = 60
    const particleGeo = new THREE.DodecahedronGeometry(0.18, 0)
    const particleMat = new THREE.MeshBasicMaterial({
      color: 0xfbcfe8, // Default cherry pink
      transparent: true,
      opacity: 0.8
    })

    this.particleInstanced = new THREE.Group()
    this.worldGroup.add(this.particleInstanced)

    for (let i = 0; i < particleCount; i++) {
      const mesh = new THREE.Mesh(particleGeo, particleMat.clone())
      
      // Random spread across lawn
      const angle = Math.random() * Math.PI * 2
      const radius = Math.random() * 65
      mesh.position.set(
        Math.cos(angle) * radius,
        3 + Math.random() * 22,
        Math.sin(angle) * radius
      )

      this.particleInstanced.add(mesh)
      this.envParticles.push({
        mesh: mesh,
        speedY: 0.05 + Math.random() * 0.08,
        speedX: (Math.random() - 0.5) * 0.03,
        speedZ: 0.04 + Math.random() * 0.05,
        wobbleSpeed: 0.002 + Math.random() * 0.005,
        wobbleOffset: Math.random() * 100,
        originalY: 25
      })
    }
  }

  // --- ENVIRONMENT: MULTI-SPECIES PROCEDURAL TREES ---
  createTree(x, y, z, scale = 1, species = 'cherry') {
    const treeGroup = new THREE.Group()
    treeGroup.position.set(x, y, z)
    treeGroup.scale.set(scale, scale, scale)

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c2e0b, roughness: 0.8 })
    const trunkGeo = new THREE.CylinderGeometry(0.38, 0.68, 3.8, 10)
    const trunk = new THREE.Mesh(trunkGeo, trunkMat)
    trunk.position.set(0, 1.9, 0)
    trunk.castShadow = true
    trunk.receiveShadow = true
    treeGroup.add(trunk)

    const leavesGroup = new THREE.Group()
    leavesGroup.position.set(0, 4.2, 0)

    if (species === 'cherry') {
      // Pink & white multi-puff sakura crown
      const puffColors = [0xfda4af, 0xfecdd3, 0xfbcfe8, 0xf9a8d4, 0xffffff]
      const crownPuffs = [
        { r: 2.3, x: 0, y: 1.1, z: 0 },
        { r: 1.8, x: -1.2, y: 0.1, z: 0.9 },
        { r: 1.7, x: 1.2, y: 0.3, z: -0.7 },
        { r: 1.5, x: -0.6, y: -0.3, z: -1.2 },
        { r: 1.4, x: 0.9, y: -0.1, z: 1.0 },
        { r: 1.2, x: -1.5, y: 1.0, z: -0.5 },
        { r: 1.1, x: 1.4, y: 0.8, z: 0.8 },
      ]
      crownPuffs.forEach((puff, i) => {
        const mat = new THREE.MeshStandardMaterial({ color: puffColors[i % puffColors.length], roughness: 0.6, flatShading: true })
        const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(puff.r, 0), mat)
        mesh.position.set(puff.x, puff.y, puff.z)
        mesh.castShadow = true
        leavesGroup.add(mesh)
      })
      // Fallen petals on ground
      for (let p = 0; p < 6; p++) {
        const petalMat = new THREE.MeshStandardMaterial({ color: 0xfda4af })
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.14, 5, 3), petalMat)
        petal.scale.y = 0.3
        const pa = Math.random() * Math.PI * 2
        petal.position.set(Math.cos(pa) * (0.8 + Math.random() * 1.5), -4.0, Math.sin(pa) * (0.8 + Math.random() * 1.5))
        leavesGroup.add(petal)
      }
    } else if (species === 'maple') {
      // Autumn maple — red/orange layered crown
      const mapleColors = [0xef4444, 0xf97316, 0xfbbf24, 0xdc2626, 0xfb923c]
      const crownPuffs = [
        { r: 2.4, x: 0, y: 1.0, z: 0 },
        { r: 1.9, x: -1.0, y: 0.2, z: 0.8 },
        { r: 1.6, x: 1.1, y: 0.4, z: -0.5 },
        { r: 1.5, x: -0.4, y: -0.2, z: -1.0 },
        { r: 1.3, x: 0.7, y: 0.1, z: 1.1 },
        { r: 1.2, x: -1.4, y: 0.9, z: 0.2 },
        { r: 1.1, x: 1.3, y: 0.7, z: 0.6 },
      ]
      crownPuffs.forEach((puff, i) => {
        const mat = new THREE.MeshStandardMaterial({ color: mapleColors[i % mapleColors.length], roughness: 0.6, flatShading: true })
        const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(puff.r, 0), mat)
        mesh.position.set(puff.x, puff.y, puff.z)
        mesh.castShadow = true
        leavesGroup.add(mesh)
      })
      // Fallen leaves on ground (flat disks)
      const leafColors = [0xef4444, 0xf97316, 0xfbbf24]
      for (let l = 0; l < 8; l++) {
        const la = Math.random() * Math.PI * 2
        const leaf = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.22, 0.05, 5),
          new THREE.MeshStandardMaterial({ color: leafColors[l % leafColors.length] })
        )
        leaf.position.set(Math.cos(la) * (0.5 + Math.random() * 2.0), -4.05, Math.sin(la) * (0.5 + Math.random() * 2.0))
        leaf.rotation.set(0, Math.random() * Math.PI, 0)
        leavesGroup.add(leaf)
      }
    } else if (species === 'pine') {
      // Conifer — stacked cone layers, dark green
      const pineMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.6, flatShading: true })
      const layers = [
        { r: 2.6, h: 3.2, y: 0 },
        { r: 2.0, h: 2.8, y: 2.0 },
        { r: 1.4, h: 2.4, y: 3.8 },
        { r: 0.8, h: 1.8, y: 5.2 },
        { r: 0.3, h: 1.2, y: 6.4 },
      ]
      layers.forEach(l => {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(l.r, l.h, 8), pineMat)
        cone.position.y = l.y
        cone.castShadow = true
        leavesGroup.add(cone)
      })
      // Small red mushrooms at base
      const shroomMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 })
      const stemMat = new THREE.MeshStandardMaterial({ color: 0xfef08a })
      for (let s = 0; s < 3; s++) {
        const sa = (s / 3) * Math.PI * 2
        const shroomStem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.3, 6), stemMat)
        shroomStem.position.set(Math.cos(sa) * 1.5, -3.8, Math.sin(sa) * 1.5)
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 4), shroomMat)
        cap.position.set(Math.cos(sa) * 1.5, -3.5, Math.sin(sa) * 1.5)
        cap.scale.y = 0.55
        leavesGroup.add(shroomStem)
        leavesGroup.add(cap)
      }
    }

    treeGroup.add(leavesGroup)
    this.swayingTrees.push(leavesGroup)

    // Ground rock at base
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.7 })
    )
    rock.position.set(1.1, 0.1, -0.9)
    rock.rotation.set(0.4, 0.8, 0.2)
    treeGroup.add(rock)

    this.worldGroup.add(treeGroup)
  }

  // --- UPGRADED AVATAR: WOODEN PUPPET ---

  createAvatar() {
    this.avatarGroup = new THREE.Group()
    this.avatarGroup.position.set(0, 0.6, 28) // Starts on center path
    this.avatarGroup.rotation.y = Math.PI // Faces camera
    this.avatarGroup.userData = { type: 'avatar' }

    // 1. Body (Orange clay cylinder)
    const bodyGeo = new THREE.CylinderGeometry(0.68, 0.85, 1.5, 16)
    const bodyMat = new THREE.MeshStandardMaterial({ 
      color: 0xE8714A, 
      roughness: 0.4,
      metalness: 0.05
    })
    const body = new THREE.Mesh(bodyGeo, bodyMat)
    body.position.y = 0.9
    body.castShadow = true
    body.receiveShadow = true
    this.avatarGroup.add(body)
    this.avatarBody = body

    // 2. Head (Cream sphere)
    const headGeo = new THREE.SphereGeometry(0.6, 16, 16)
    const headMat = new THREE.MeshStandardMaterial({ 
      color: 0xfef08a, 
      roughness: 0.5 
    })
    const head = new THREE.Mesh(headGeo, headMat)
    head.position.y = 1.95
    head.castShadow = true
    this.avatarGroup.add(head)

    // 3. Scarf (Moss green cylinder)
    const scarfGeo = new THREE.CylinderGeometry(0.72, 0.72, 0.2, 16)
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0x7BAF6E, roughness: 0.7 })
    const scarf = new THREE.Mesh(scarfGeo, scarfMat)
    scarf.position.y = 1.5
    this.avatarGroup.add(scarf)

    // 4. Backpack (Brown leather-style box)
    const packGeo = new THREE.BoxGeometry(0.5, 0.8, 0.8)
    const packMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 })
    const pack = new THREE.Mesh(packGeo, packMat)
    pack.position.set(-0.55, 0.9, 0)
    pack.castShadow = true
    this.avatarGroup.add(pack)

    // 5. Leaf Hat (Cute green cone with stem)
    const hatGroup = new THREE.Group()
    hatGroup.position.set(0, 2.5, 0)
    
    const stemGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.35, 6)
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x14532d })
    const stem = new THREE.Mesh(stemGeo, stemMat)
    stem.position.y = 0.1
    stem.rotation.z = 0.2
    hatGroup.add(stem)

    const leafGeo = new THREE.ConeGeometry(0.35, 0.15, 4)
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, flatShading: true })
    const leaf = new THREE.Mesh(leafGeo, leafMat)
    leaf.position.set(0.12, 0.25, 0)
    leaf.rotation.z = -Math.PI / 3
    hatGroup.add(leaf)
    this.avatarGroup.add(hatGroup)
    this.avatarHatGroup = hatGroup

    // 6. Left and Right Legs (Cute moving cylinders)
    const legGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.6, 8)
    const legMat = new THREE.MeshStandardMaterial({ color: 0x2e1f0f, roughness: 0.8 })

    this.leftLeg = new THREE.Mesh(legGeo, legMat)
    this.leftLeg.position.set(0.3, 0.18, 0)
    this.leftLeg.castShadow = true
    this.avatarGroup.add(this.leftLeg)

    this.rightLeg = new THREE.Mesh(legGeo, legMat)
    this.rightLeg.position.set(-0.3, 0.18, 0)
    this.rightLeg.castShadow = true
    this.avatarGroup.add(this.rightLeg)

    // 7. Crown (Sky Light-style warm glowing orb)
    const crownGeo = new THREE.SphereGeometry(0.15, 8, 8)
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xfffaed,
      emissive: 0xfffaed,
      emissiveIntensity: 1.8,
      roughness: 0.1
    })
    this.avatarCrown = new THREE.Mesh(crownGeo, crownMat)
    this.avatarCrown.position.y = 2.85
    this.avatarGroup.add(this.avatarCrown)

    // 8. Soft Point Light (Surrounding glow)
    const avatarLight = new THREE.PointLight(0xfff4ee, 1.2, 8)
    avatarLight.position.y = 2.3
    this.avatarGroup.add(avatarLight)

    // 9. Base Drop Shadow (Faux soft round shadow plate)
    const shadowGeo = new THREE.RingGeometry(0.01, 1.0, 32)
    const shadowMat = new THREE.MeshBasicMaterial({ 
      color: 0x1c1917, 
      opacity: 0.35, 
      transparent: true,
      side: THREE.DoubleSide
    })
    const baseShadow = new THREE.Mesh(shadowGeo, shadowMat)
    baseShadow.rotation.x = Math.PI / 2
    baseShadow.position.y = -0.08
    this.avatarGroup.add(baseShadow)

    this.scene.add(this.avatarGroup)
  }

  // --- PHYSICS PROPS: INTERACTIVE VOLLEYBALL & CARDBOARD BOXES ---
  createPhysicsProps() {
    const vballTex = this.createVolleyballTexture()
    const boxTex = this.createCardboardBoxTexture()

    // 1. Volleyball (Sphere)
    const ballGeo = new THREE.SphereGeometry(0.9, 32, 16)
    const ballMat = new THREE.MeshStandardMaterial({
      map: vballTex,
      roughness: 0.3,
      metalness: 0.05
    })
    const ballMesh = new THREE.Mesh(ballGeo, ballMat)
    ballMesh.position.set(8, 1.2, 30) // near entrance pathway
    ballMesh.castShadow = true
    ballMesh.receiveShadow = true
    this.scene.add(ballMesh)

    this.physicsProps.push({
      mesh: ballMesh,
      type: 'sphere',
      radius: 0.9,
      velocity: new THREE.Vector3(0, 0, 0),
      mass: 0.9,
      damping: 0.94, // friction
      angularVelocity: new THREE.Vector3(0, 0, 0)
    })

    // 2. Cardboard Box 1
    const boxGeo = new THREE.BoxGeometry(1.6, 1.6, 1.6)
    const boxMat = new THREE.MeshStandardMaterial({
      map: boxTex,
      roughness: 0.8
    })
    const boxMesh1 = new THREE.Mesh(boxGeo, boxMat)
    boxMesh1.position.set(-6, 1.1, 26) // near pathway left
    boxMesh1.castShadow = true
    boxMesh1.receiveShadow = true
    this.scene.add(boxMesh1)

    this.physicsProps.push({
      mesh: boxMesh1,
      type: 'box',
      size: 1.6,
      velocity: new THREE.Vector3(0, 0, 0),
      mass: 1.6,
      damping: 0.90, // slides with more friction
      angularVelocity: new THREE.Vector3(0, 0, 0),
      tiltRotation: new THREE.Vector3(0, 0, 0)
    })

    // 3. Cardboard Box 2
    const boxMesh2 = new THREE.Mesh(boxGeo, boxMat)
    boxMesh2.position.set(15, 1.1, 24) // right side lawn
    boxMesh2.castShadow = true
    boxMesh2.receiveShadow = true
    this.scene.add(boxMesh2)

    this.physicsProps.push({
      mesh: boxMesh2,
      type: 'box',
      size: 1.6,
      velocity: new THREE.Vector3(0, 0, 0),
      mass: 1.6,
      damping: 0.90,
      angularVelocity: new THREE.Vector3(0, 0, 0),
      tiltRotation: new THREE.Vector3(0, 0, 0)
    })
  }

  // --- ROAD SIGNS ---
  createRoadSign(id, label, x, z, rotationY = 0) {
    const y = this.getGroundHeight(x, z)
    const signGroup = new THREE.Group()
    signGroup.position.set(x, y, z)
    signGroup.rotation.y = rotationY
    signGroup.userData = { id: id, type: 'road-sign', label: label }

    // 1. Post (Wood trunk)
    const postGeo = new THREE.CylinderGeometry(0.18, 0.18, 5.5, 8)
    const postMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 })
    const post = new THREE.Mesh(postGeo, postMat)
    post.position.set(0, 2.75, 0)
    post.castShadow = true
    signGroup.add(post)

    // 2. Main Sign Board (Clay yellow plate)
    const boardGeo = new THREE.BoxGeometry(4.2, 1.4, 0.3)
    const boardMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.6 })
    const board = new THREE.Mesh(boardGeo, boardMat)
    board.position.set(0, 4.6, 0)
    board.castShadow = true
    signGroup.add(board)

    // 3. Board Frame (darker border)
    const frameGeo = new THREE.BoxGeometry(4.4, 1.6, 0.35)
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2d1a03, roughness: 0.7 })
    const frame = new THREE.Mesh(frameGeo, frameMat)
    frame.position.set(0, 4.6, -0.02)
    frame.castShadow = true
    signGroup.add(frame)

    // 4. Glowing / Floating Arrow Indicator on top
    const arrowGeo = new THREE.ConeGeometry(0.45, 0.9, 4)
    const arrowMat = new THREE.MeshStandardMaterial({ 
      color: 0x3b82f6, 
      emissive: 0x3b82f6, 
      emissiveIntensity: 0.8,
      roughness: 0.2
    })
    const arrow = new THREE.Mesh(arrowGeo, arrowMat)
    arrow.position.set(0, 6.0, 0)
    arrow.rotation.x = Math.PI // pointing down
    signGroup.add(arrow)
    
    // Store reference to arrow for animation
    signGroup.userData.arrow = arrow

    this.worldGroup.add(signGroup)
    this.interactives.push(signGroup)
  }

  // --- PATHWAYS ---
  createPathways() {
    const pathMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    
    // Main Entrance vertical path (Raised to 0.61 to sit on top of lawn, preventing Z-fighting)
    const mainPath = new THREE.Mesh(new THREE.BoxGeometry(12, 0.1, 40), pathMat)
    mainPath.position.set(0, 0.61, 25)
    mainPath.receiveShadow = true
    this.worldGroup.add(mainPath)

    // Horizontal connection path (Z-biased at 0.608 to prevent overlapping intersection Z-fighting)
    const horPath = new THREE.Mesh(new THREE.BoxGeometry(75, 0.1, 10), pathMat)
    horPath.position.set(0, 0.608, 8)
    horPath.receiveShadow = true
    this.worldGroup.add(horPath)

    // North paths (Z-biased at 0.606)
    const northPath = new THREE.Mesh(new THREE.BoxGeometry(50, 0.1, 10), pathMat)
    northPath.position.set(0, 0.606, -18)
    northPath.receiveShadow = true
    this.worldGroup.add(northPath)

    // Connecting path (Z-biased at 0.604)
    const connectPath = new THREE.Mesh(new THREE.BoxGeometry(10, 0.1, 20), pathMat)
    connectPath.position.set(0, 0.604, -5)
    connectPath.receiveShadow = true
    this.worldGroup.add(connectPath)
  }

  // --- CAMPUS DECORATIONS: VENDING MACHINE ---
  createVendingMachine(x, z, rotationY, colorHex) {
    const y = this.getGroundHeight(x, z)
    const vmGroup = new THREE.Group()
    vmGroup.position.set(x, y, z)
    vmGroup.rotation.y = rotationY
    vmGroup.userData = { type: 'decoration-vending' }

    // Outer Cabinet Body Material
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.3 })

    // 1. Back Plate (z goes from -0.6 to -0.4)
    const backGeo = new THREE.BoxGeometry(2.0, 3.8, 0.2)
    const back = new THREE.Mesh(backGeo, bodyMat)
    back.position.set(0, 1.9, -0.5)
    back.castShadow = true
    back.receiveShadow = true
    vmGroup.add(back)

    // 2. Left Side Wall (x goes from -1.0 to -0.8, z goes from -0.4 to 0.6)
    const leftGeo = new THREE.BoxGeometry(0.2, 3.8, 1.0)
    const leftWall = new THREE.Mesh(leftGeo, bodyMat)
    leftWall.position.set(-0.9, 1.9, 0.1)
    leftWall.castShadow = true
    leftWall.receiveShadow = true
    vmGroup.add(leftWall)

    // 3. Right Side Wall (x goes from 0.8 to 1.0, z goes from -0.4 to 0.6)
    const rightGeo = new THREE.BoxGeometry(0.2, 3.8, 1.0)
    const rightWall = new THREE.Mesh(rightGeo, bodyMat)
    rightWall.position.set(0.9, 1.9, 0.1)
    rightWall.castShadow = true
    rightWall.receiveShadow = true
    vmGroup.add(rightWall)

    // 4. Bottom Base Block (contains the delivery port recess; y goes from 0 to 1.1)
    const bottomGeo = new THREE.BoxGeometry(2.0, 1.1, 1.0)
    const bottomBlock = new THREE.Mesh(bottomGeo, bodyMat)
    bottomBlock.position.set(0, 0.55, 0.1)
    bottomBlock.castShadow = true
    bottomBlock.receiveShadow = true
    vmGroup.add(bottomBlock)

    // 5. Top Roof Block (y goes from 3.3 to 3.8)
    const topGeo = new THREE.BoxGeometry(2.0, 0.5, 1.0)
    const topBlock = new THREE.Mesh(topGeo, bodyMat)
    topBlock.position.set(0, 3.55, 0.1)
    topBlock.castShadow = true
    topBlock.receiveShadow = true
    vmGroup.add(topBlock)

    // 6. Interior Dark Liner (provides contrast behind drinks)
    const linerGeo = new THREE.BoxGeometry(1.6, 2.2, 0.05)
    const linerMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 }) // near black
    const liner = new THREE.Mesh(linerGeo, linerMat)
    liner.position.set(0, 2.2, -0.38)
    vmGroup.add(liner)

    // 7. Interior Shelves (Thin light-gray or metallic shelves)
    const shelfGeo = new THREE.BoxGeometry(1.6, 0.04, 0.8)
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.6, roughness: 0.2 })
    const shelfYPositions = [1.1, 1.75, 2.4]
    shelfYPositions.forEach(shelfY => {
      const shelf = new THREE.Mesh(shelfGeo, shelfMat)
      shelf.position.set(0, shelfY, 0.0)
      vmGroup.add(shelf)
    })

    // 8. Glowing LED light strips on left and right inside edges
    const ledGeo = new THREE.BoxGeometry(0.03, 2.2, 0.03)
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 2.0,
      roughness: 0.1
    })
    const ledLeft = new THREE.Mesh(ledGeo, ledMat)
    ledLeft.position.set(-0.78, 2.2, 0.4)
    const ledRight = new THREE.Mesh(ledGeo, ledMat)
    ledRight.position.set(0.78, 2.2, 0.4)
    vmGroup.add(ledLeft)
    vmGroup.add(ledRight)

    // 9. Inside products (soda cans & juice bottles on shelves)
    const canColors = [0xef4444, 0x10b981, 0xf59e0b, 0x3b82f6, 0xa855f7]
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.8, roughness: 0.2 })

    shelfYPositions.forEach((shelfY, rowIndex) => {
      for (let col = -2; col <= 2; col++) {
        const productX = col * 0.28
        const productZ = 0.0 // centered on shelf

        if (rowIndex === 1) {
          // Juice Bottle
          const bottleGroup = new THREE.Group()
          bottleGroup.position.set(productX, shelfY + 0.02, productZ)

          // Bottle Body (cylindrical)
          const bottleBodyGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.35, 8)
          const bottleBodyMat = new THREE.MeshStandardMaterial({
            color: canColors[(col + 3) % canColors.length],
            transparent: true,
            opacity: 0.8,
            roughness: 0.1
          })
          const bottleBody = new THREE.Mesh(bottleBodyGeo, bottleBodyMat)
          bottleBody.position.y = 0.175
          bottleGroup.add(bottleBody)

          // Bottle Neck
          const neckGeo = new THREE.CylinderGeometry(0.03, 0.05, 0.12, 8)
          const neck = new THREE.Mesh(neckGeo, bottleBodyMat)
          neck.position.y = 0.35 + 0.06
          bottleGroup.add(neck)

          // Bottle Cap
          const capGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.04, 8)
          const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 })
          const cap = new THREE.Mesh(capGeo, capMat)
          cap.position.y = 0.35 + 0.12 + 0.02
          bottleGroup.add(cap)

          vmGroup.add(bottleGroup)
        } else {
          // Soda Can
          const canGroup = new THREE.Group()
          canGroup.position.set(productX, shelfY + 0.02, productZ)

          // Main can body (colored cylinder)
          const bodyHeight = 0.3
          const canBodyGeo = new THREE.CylinderGeometry(0.075, 0.075, bodyHeight, 8)
          const canBodyMat = new THREE.MeshStandardMaterial({
            color: canColors[(rowIndex + col + 5) % canColors.length],
            roughness: 0.3,
            metalness: 0.5
          })
          const canBody = new THREE.Mesh(canBodyGeo, canBodyMat)
          canBody.position.y = bodyHeight / 2
          canGroup.add(canBody)

          // Top Silver Rim
          const rimHeight = 0.02
          const rimGeo = new THREE.CylinderGeometry(0.076, 0.076, rimHeight, 8)
          const topRim = new THREE.Mesh(rimGeo, silverMat)
          topRim.position.y = bodyHeight + rimHeight / 2
          canGroup.add(topRim)

          // Bottom Silver Rim
          const bottomRim = new THREE.Mesh(rimGeo, silverMat)
          bottomRim.position.y = -rimHeight / 2
          canGroup.add(bottomRim)

          vmGroup.add(canGroup)
        }

        // Add a tiny glowing button light under each column of products
        const btnGeo = new THREE.BoxGeometry(0.08, 0.03, 0.03)
        // Alternate colors for sold out vs available
        const isSoldOut = (rowIndex + col) % 5 === 0
        const btnMat = new THREE.MeshStandardMaterial({
          color: isSoldOut ? 0xef4444 : 0x22c55e, // Red vs Green
          emissive: isSoldOut ? 0xef4444 : 0x22c55e,
          emissiveIntensity: 1.5,
          roughness: 0.2
        })
        const btn = new THREE.Mesh(btnGeo, btnMat)
        btn.position.set(productX, shelfY - 0.05, 0.42) // on the shelf edge facing front
        vmGroup.add(btn)

        // Tiny white price tag next to the button
        const tagGeo = new THREE.BoxGeometry(0.08, 0.025, 0.01)
        const tagMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })
        const tag = new THREE.Mesh(tagGeo, tagMat)
        tag.position.set(productX - 0.08, shelfY - 0.05, 0.42)
        vmGroup.add(tag)
      }
    })

    // 10. Front Glass Panel (spans the open front; y goes from 1.1 to 3.3)
    const glassGeo = new THREE.BoxGeometry(1.6, 2.2, 0.02)
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.05,
      transparent: true,
      opacity: 0.25,
      metalness: 0.1
    })
    const glass = new THREE.Mesh(glassGeo, glassMat)
    glass.position.set(0, 2.2, 0.45)
    vmGroup.add(glass)

    // 11. Delivery Port (Dark recess box at bottom)
    const portGeo = new THREE.BoxGeometry(1.2, 0.5, 0.1)
    const portMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
    const port = new THREE.Mesh(portGeo, portMat)
    port.position.set(0, 0.45, 0.51)
    vmGroup.add(port)

    // Delivery Port flap door (silver)
    const flapGeo = new THREE.BoxGeometry(1.1, 0.4, 0.02)
    const flapMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.6 })
    const flap = new THREE.Mesh(flapGeo, flapMat)
    flap.position.set(0, 0.45, 0.515)
    vmGroup.add(flap)

    // 12. Glowing Sign Board on top
    const signGeo = new THREE.BoxGeometry(1.6, 0.35, 0.05)
    const signMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 1.2,
      roughness: 0.2
    })
    const sign = new THREE.Mesh(signGeo, signMat)
    sign.position.set(0, 3.55, 0.51)
    vmGroup.add(sign)

    // A small glowing decorative stripe on the sign
    const signStripeGeo = new THREE.BoxGeometry(1.4, 0.06, 0.052)
    const signStripeMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 1.0
    })
    const signStripe = new THREE.Mesh(signStripeGeo, signStripeMat)
    signStripe.position.set(0, 3.55, 0.51)
    vmGroup.add(signStripe)

    // 13. Coin insert / display panel on the front right body frame
    const panelGeo = new THREE.BoxGeometry(0.12, 0.6, 0.02)
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 })
    const panel = new THREE.Mesh(panelGeo, panelMat)
    panel.position.set(0.9, 2.5, 0.51) // on the right front pillar
    vmGroup.add(panel)

    // Glowing red digital screen
    const screenGeo = new THREE.BoxGeometry(0.08, 0.08, 0.022)
    const screenMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.8 })
    const screen = new THREE.Mesh(screenGeo, screenMat)
    screen.position.set(0.9, 2.7, 0.51)
    vmGroup.add(screen)

    // Coin slot (tiny silver bar)
    const slotGeo = new THREE.BoxGeometry(0.01, 0.08, 0.022)
    const slot = new THREE.Mesh(slotGeo, silverMat)
    slot.position.set(0.9, 2.5, 0.51)
    vmGroup.add(slot)

    // Bill validator slot
    const billSlotGeo = new THREE.BoxGeometry(0.08, 0.02, 0.022)
    const billSlotMat = new THREE.MeshStandardMaterial({ color: 0x1e293b })
    const billSlot = new THREE.Mesh(billSlotGeo, billSlotMat)
    billSlot.position.set(0.9, 2.38, 0.51)
    vmGroup.add(billSlot)

    const billLightGeo = new THREE.BoxGeometry(0.02, 0.01, 0.023)
    const billLightMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.5 })
    const billLight = new THREE.Mesh(billLightGeo, billLightMat)
    billLight.position.set(0.94, 2.42, 0.51)
    vmGroup.add(billLight)

    this.worldGroup.add(vmGroup)
  }

  // --- CAMPUS DECORATIONS: FOOD STALL ---
  createFoodStall(x, z, rotationY) {
    const y = this.getGroundHeight(x, z)
    const stallGroup = new THREE.Group()
    stallGroup.position.set(x, y, z)
    stallGroup.rotation.y = rotationY
    stallGroup.userData = { type: 'decoration-stall' }

    // Wooden cart body
    const bodyGeo = new THREE.BoxGeometry(3.6, 1.4, 2.2)
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.7 }) // dark wood
    const body = new THREE.Mesh(bodyGeo, bodyMat)
    body.position.y = 0.9 // slightly raised from wheels
    body.castShadow = true
    body.receiveShadow = true
    stallGroup.add(body)

    // Countertop Board
    const counterGeo = new THREE.BoxGeometry(4.0, 0.15, 2.6)
    const counterMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 }) // light yellow top
    const counter = new THREE.Mesh(counterGeo, counterMat)
    counter.position.y = 1.65
    counter.castShadow = true
    counter.receiveShadow = true
    stallGroup.add(counter)

    // Two big wheels on the sides
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.9 })
    const w1 = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.2, 12), wheelMat)
    w1.position.set(-1.2, 0.55, 1.12)
    w1.rotation.x = Math.PI / 2
    w1.castShadow = true
    stallGroup.add(w1)

    const w2 = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.2, 12), wheelMat)
    w2.position.set(1.2, 0.55, -1.12)
    w2.rotation.x = Math.PI / 2
    w2.castShadow = true
    stallGroup.add(w2)

    // Canopy striped awning (supported by 4 thin metal posts)
    const canopyGroup = new THREE.Group()
    canopyGroup.position.set(0, 3.4, 0)

    // 4 metal support posts
    const postMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6 })
    const postOffset = 1.6
    const postDepth = 0.9
    for (let dx of [-postOffset, postOffset]) {
      for (let dz of [-postDepth, postDepth]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 8), postMat)
        post.position.set(dx, -0.9, dz)
        post.castShadow = true
        canopyGroup.add(post)
      }
    }

    // Striped canopy top (alternate red and white boxes)
    const stripeCount = 8
    for (let i = 0; i < stripeCount; i++) {
      const isRed = i % 2 === 0
      const stripeGeo = new THREE.BoxGeometry(0.55, 0.2, 2.5)
      const stripeMat = new THREE.MeshStandardMaterial({
        color: isRed ? 0xdc2626 : 0xf8fafc,
        roughness: 0.4
      })
      const stripe = new THREE.Mesh(stripeGeo, stripeMat)
      stripe.position.set(-1.9 + i * 0.54, 0, 0)
      stripe.castShadow = true
      canopyGroup.add(stripe)
    }
    stallGroup.add(canopyGroup)

    // Food items on the counter (cute colorful small shapes)
    const itemMat1 = new THREE.MeshStandardMaterial({ color: 0xef4444 }) // red treat cup
    const item1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.35, 8), itemMat1)
    item1.position.set(-1.0, 1.8, 0.4)
    stallGroup.add(item1)

    const itemMat2 = new THREE.MeshStandardMaterial({ color: 0x10b981 }) // green matcha cup
    const item2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.35, 8), itemMat2)
    item2.position.set(0.8, 1.8, -0.5)
    stallGroup.add(item2)

    this.worldGroup.add(stallGroup)
  }

  // --- CAMPUS DECORATIONS: BICYCLE ---
  createBicycle(x, z, rotationY, colorHex) {
    const y = this.getGroundHeight(x, z)
    const bikeGroup = new THREE.Group()
    bikeGroup.position.set(x, y, z)
    bikeGroup.rotation.y = rotationY
    bikeGroup.userData = { type: 'decoration-bicycle' }

    // Wheels (two torus rings)
    const wheelGeo = new THREE.TorusGeometry(0.5, 0.05, 6, 24)
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.9 })
    
    const frontWheel = new THREE.Mesh(wheelGeo, wheelMat)
    frontWheel.position.set(1.1, 0.5, 0)
    frontWheel.castShadow = true
    bikeGroup.add(frontWheel)

    const backWheel = new THREE.Mesh(wheelGeo, wheelMat)
    backWheel.position.set(-1.1, 0.5, 0)
    backWheel.castShadow = true
    bikeGroup.add(backWheel)

    // Metal Frame (triangular cylinder tubes)
    const frameMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4 })
    
    // Bottom tube
    const tube1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.1, 8), frameMat)
    tube1.position.set(0, 0.5, 0)
    tube1.rotation.z = Math.PI / 2
    tube1.castShadow = true
    bikeGroup.add(tube1)

    // Seat post tube
    const tube2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), frameMat)
    tube2.position.set(-0.3, 0.9, 0)
    tube2.rotation.z = -0.3
    tube2.castShadow = true
    bikeGroup.add(tube2)

    // Diagonal tube
    const tube3 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), frameMat)
    tube3.position.set(0.3, 0.9, 0)
    tube3.rotation.z = 0.8
    tube3.castShadow = true
    bikeGroup.add(tube3)

    // Handlebar stem
    const handleStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }))
    handleStem.position.set(0.9, 1.0, 0)
    handleStem.rotation.z = -0.3
    handleStem.castShadow = true
    bikeGroup.add(handleStem)

    // Handlebars (horizontal bar)
    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 8), new THREE.MeshStandardMaterial({ color: 0x1c1917 }))
    handlebar.position.set(0.8, 1.5, 0)
    handlebar.rotation.x = Math.PI / 2
    handlebar.castShadow = true
    bikeGroup.add(handlebar)

    // Saddle (small black box)
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.24), new THREE.MeshStandardMaterial({ color: 0x1c1917 }))
    saddle.position.set(-0.45, 1.45, 0)
    saddle.castShadow = true
    bikeGroup.add(saddle)

    this.worldGroup.add(bikeGroup)
  }

  // --- CAMPUS DECORATIONS: CLASSIC STREET LIGHT ---
  createStreetLight(x, z) {
    const y = this.getGroundHeight(x, z)
    const lightGroup = new THREE.Group()
    lightGroup.position.set(x, y, z)
    lightGroup.userData = { type: 'street-light' }

    // Base collar
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x334155 }))
    base.position.y = 0.25
    base.castShadow = true
    lightGroup.add(base)

    // Main Tall Post
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6.5, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }))
    post.position.y = 3.5
    post.castShadow = true
    lightGroup.add(post)

    // Curved Top Arm (small angled cylinder)
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b }))
    arm.position.set(0.5, 6.6, 0)
    arm.rotation.z = -Math.PI / 4
    arm.castShadow = true
    lightGroup.add(arm)

    // Light Hood/Cap
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0x0f172a }))
    hood.position.set(1.0, 7.0, 0)
    hood.castShadow = true
    lightGroup.add(hood)

    // Glowing Bulb (yellow sphere)
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfffbdb,
      emissiveIntensity: 0.0, // Default off (daytime)
      roughness: 0.1
    })
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), bulbMat)
    bulb.position.set(1.0, 6.85, 0)
    lightGroup.add(bulb)

    // Real PointLight (warm yellow light, starts off)
    const pointLight = new THREE.PointLight(0xfff4d0, 0.0, 16)
    pointLight.position.set(1.0, 6.5, 0)
    pointLight.castShadow = true
    pointLight.shadow.bias = -0.002
    pointLight.visible = false
    lightGroup.add(pointLight)

    // ADDED DETAIL: Small grey electrical control box at the base of the post
    const boxGeo = new THREE.BoxGeometry(0.24, 0.5, 0.24)
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.5 })
    const elecBox = new THREE.Mesh(boxGeo, boxMat)
    elecBox.position.set(0, 0.8, 0.1)
    elecBox.castShadow = true
    lightGroup.add(elecBox)

    // Tiny red status indicator LED on the electrical box
    const redLedGeo = new THREE.BoxGeometry(0.04, 0.04, 0.04)
    const redLedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.2 })
    const redLed = new THREE.Mesh(redLedGeo, redLedMat)
    redLed.position.set(0, 0.95, 0.22)
    lightGroup.add(redLed)

    this.worldGroup.add(lightGroup)

    // Track light bulbs and point lights for night sync
    this.streetLights.push({
      bulbMesh: bulb,
      lightSource: pointLight
    })
  }

  // --- CAMPUS DECORATIONS: TRASH CAN ---
  createTrashCan(x, z) {
    const y = this.getGroundHeight(x, z)
    const binGroup = new THREE.Group()
    binGroup.position.set(x, y, z)
    binGroup.userData = { type: 'decoration-trashcan' }

    // Cylinder body (Dark green)
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.38, 1.2, 10),
      new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.6 })
    )
    body.position.y = 0.6
    body.castShadow = true
    body.receiveShadow = true
    binGroup.add(body)

    // Recycling yellow stripe
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.43, 0.43, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 })
    )
    stripe.position.y = 0.75
    binGroup.add(stripe)

    // Lid (slightly larger top disk)
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.44, 0.15, 10),
      new THREE.MeshStandardMaterial({ color: 0x0f2d19, roughness: 0.7 })
    )
    lid.position.y = 1.2
    lid.castShadow = true
    binGroup.add(lid)

    // ADDED DETAIL: Dark waste disposal opening on the front face of the lid
    const holeGeo = new THREE.BoxGeometry(0.28, 0.1, 0.02)
    const holeMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 })
    const hole = new THREE.Mesh(holeGeo, holeMat)
    hole.position.set(0, 1.2, 0.44)
    binGroup.add(hole)

    // Tiny white handle/logo detail strip
    const iconGeo = new THREE.BoxGeometry(0.08, 0.015, 0.022)
    const iconMat = new THREE.MeshStandardMaterial({ color: 0xffffff })
    const icon = new THREE.Mesh(iconGeo, iconMat)
    icon.position.set(0, 1.2, 0.45)
    binGroup.add(icon)

    this.worldGroup.add(binGroup)
  }

  // --- 1. EXQUISITE ENTRANCE GATE ---
  createGate() {
    const gateGroup = new THREE.Group()
    gateGroup.position.set(0, 0.66, 38) // Align perfectly on mainPath (y=0.66)
    gateGroup.userData = { id: 'gate', label: '校門口' }

    // Pillars (warm stone blocks)
    const pillarGeo = new THREE.BoxGeometry(2.4, 13, 2.4)
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 })
    
    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat)
    leftPillar.position.set(-7.5, 6.5, 0)
    leftPillar.castShadow = true
    leftPillar.receiveShadow = true
    gateGroup.add(leftPillar)

    const rightPillar = new THREE.Mesh(pillarGeo, pillarMat)
    rightPillar.position.set(7.5, 6.5, 0)
    rightPillar.castShadow = true
    rightPillar.receiveShadow = true
    gateGroup.add(rightPillar)

    // Red timber crossbeam
    const archGeo = new THREE.BoxGeometry(18, 2.2, 2.4)
    const archMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5 })
    const arch = new THREE.Mesh(archGeo, archMat)
    arch.position.set(0, 13, 0)
    arch.castShadow = true
    gateGroup.add(arch)

    // Tiled Roof details (layered tiles using thin boxes)
    const roofGroup = new THREE.Group()
    roofGroup.position.set(0, 14.1, 0)
    
    const tilesCount = 12
    const tileMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 })
    for (let i = 0; i < tilesCount; i++) {
      const tileGeo = new THREE.BoxGeometry(1.6, 0.3, 3.2)
      const tile = new THREE.Mesh(tileGeo, tileMat)
      tile.position.set(-8 + i * 1.45, 0.15, 0)
      tile.rotation.x = 0.15 // slight slope
      tile.castShadow = true
      roofGroup.add(tile)
    }
    gateGroup.add(roofGroup)

    // Swinging Lanterns
    const lanternMat = new THREE.MeshStandardMaterial({ 
      color: 0xfef08a, 
      emissive: 0xf59e0b, 
      emissiveIntensity: 1.2 
    })
    
    const lanternGeo = new THREE.CylinderGeometry(0.8, 0.8, 1.4, 8)

    const l1 = new THREE.Mesh(lanternGeo, lanternMat)
    l1.position.set(-7.5, 11, 0.8)
    l1.castShadow = true
    gateGroup.add(l1)
    this.swingingLanterns.push(l1)

    const l2 = new THREE.Mesh(lanternGeo, lanternMat)
    l2.position.set(7.5, 11, 0.8)
    l2.castShadow = true
    gateGroup.add(l2)
    this.swingingLanterns.push(l2)

    this.worldGroup.add(gateGroup)
  }

  // --- 2. EXQUISITE COURTYARD FOUNTAIN ---
  createCourtyard() {
    const courtGroup = new THREE.Group()
    courtGroup.position.set(0, 0.6, 20)
    courtGroup.userData = { id: 'courtyard', label: '風庭' }

    // Cobblestone Path base
    const pathBaseGeo = new THREE.CylinderGeometry(8.5, 8.5, 0.15, 32)
    const pathBaseMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 })
    const pathBase = new THREE.Mesh(pathBaseGeo, pathBaseMat)
    pathBase.position.y = 0.08
    pathBase.receiveShadow = true
    courtGroup.add(pathBase)

    // Individual flat stones arranged around the basin
    const stoneGeo = new THREE.BoxGeometry(1.5, 0.1, 1.2)
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 })
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2
      const stone = new THREE.Mesh(stoneGeo, stoneMat)
      stone.position.set(Math.cos(angle) * 7.5, 0.18, Math.sin(angle) * 7.5)
      stone.rotation.y = -angle
      stone.receiveShadow = true
      courtGroup.add(stone)
    }

    // Double-Tier Stone Fountain
    const basinMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 })
    
    // Bottom Basin
    const baseGeo = new THREE.CylinderGeometry(5, 5.4, 1.8, 32)
    const bottomBasin = new THREE.Mesh(baseGeo, basinMat)
    bottomBasin.position.set(0, 0.9, 0)
    bottomBasin.castShadow = true
    bottomBasin.receiveShadow = true
    courtGroup.add(bottomBasin)

    // Bottom Water layer
    const waterGeo = new THREE.CylinderGeometry(4.6, 4.6, 0.2, 32)
    const waterMat = new THREE.MeshStandardMaterial({ 
      color: 0x0284c7, 
      roughness: 0.1, 
      metalness: 0.9,
      transparent: true,
      opacity: 0.8
    })
    const bottomWater = new THREE.Mesh(waterGeo, waterMat)
    bottomWater.position.set(0, 1.75, 0)
    courtGroup.add(bottomWater)

    // Pedestal Column
    const pedGeo = new THREE.CylinderGeometry(1.2, 1.5, 3.2, 12)
    const pedestal = new THREE.Mesh(pedGeo, basinMat)
    pedestal.position.set(0, 3.1, 0)
    pedestal.castShadow = true
    courtGroup.add(pedestal)

    // Top Basin
    const topBasinGeo = new THREE.CylinderGeometry(2.8, 3.0, 1.1, 16)
    const topBasin = new THREE.Mesh(topBasinGeo, basinMat)
    topBasin.position.set(0, 4.7, 0)
    topBasin.castShadow = true
    courtGroup.add(topBasin)

    // Top Water layer
    const topWaterGeo = new THREE.CylinderGeometry(2.5, 2.5, 0.15, 16)
    const topWater = new THREE.Mesh(topWaterGeo, waterMat)
    topWater.position.set(0, 5.2, 0)
    courtGroup.add(topWater)

    // Fountain Center Spout
    const spoutGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.8, 8)
    const spout = new THREE.Mesh(spoutGeo, basinMat)
    spout.position.set(0, 5.5, 0)
    courtGroup.add(spout)

    // Dynamic Fountain Ripple rings
    this.rippleRings = []
    const ringGeo = new THREE.RingGeometry(0.1, 0.9, 32)
    const ringMat = new THREE.MeshBasicMaterial({ 
      color: 0xffffff, 
      transparent: true, 
      opacity: 0.4,
      side: THREE.DoubleSide
    })
    const ripple = new THREE.Mesh(ringGeo, ringMat)
    ripple.rotation.x = -Math.PI / 2
    ripple.position.set(0, 1.78, 0)
    courtGroup.add(ripple)
    this.rippleRings.push(ripple)

    // Fountain Benches
    this.createBench(courtGroup, -9.5, 0, 0, Math.PI / 2)
    this.createBench(courtGroup, 9.5, 0, 0, -Math.PI / 2)

    this.worldGroup.add(courtGroup)
  }

  // --- 3. EXQUISITE GLASS CAFE CORNER ---
  createCafe() {
    const cafeGroup = new THREE.Group()
    cafeGroup.position.set(-28, 0.6, 8)
    cafeGroup.userData = { id: 'cafe', label: '咖啡角' }

    // Main Brick/Wood foundation
    const foundationGeo = new THREE.BoxGeometry(16.5, 0.6, 14.5)
    const foundationMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.8 })
    const foundation = new THREE.Mesh(foundationGeo, foundationMat)
    foundation.position.set(0, 0.3, 0)
    foundation.receiveShadow = true
    cafeGroup.add(foundation)

    // Cafe Main Solid Walls (Warm Cream)
    const wallGeo = new THREE.BoxGeometry(16, 11, 14)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 })
    const building = new THREE.Mesh(wallGeo, wallMat)
    building.position.set(0, 5.8, 0)
    building.castShadow = true
    building.receiveShadow = true
    cafeGroup.add(building)

    // Exquisite Glass Facade (Frosted semi-transparent cyan glass)
    const glassMat = new THREE.MeshStandardMaterial({ 
      color: 0x22d3ee, 
      roughness: 0.1, 
      metalness: 0.9,
      transparent: true,
      opacity: 0.45 
    })
    const windowGlass = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 0.4), glassMat)
    windowGlass.position.set(0, 5.0, 7.02)
    cafeGroup.add(windowGlass)

    // Black window frames
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
    const hFrame = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.2, 0.6), frameMat)
    hFrame.position.set(0, 8.0, 7.05)
    cafeGroup.add(hFrame)
    const hFrame2 = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.2, 0.6), frameMat)
    hFrame2.position.set(0, 2.0, 7.05)
    cafeGroup.add(hFrame2)

    for (let i = -6; i <= 6; i += 3) {
      const vFrame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 6.0, 0.6), frameMat)
      vFrame.position.set(i, 5.0, 7.05)
      cafeGroup.add(vFrame)
    }

    // Warm Internal Glow Lamp
    const cafeLamp = new THREE.PointLight(0xfef08a, 1.8, 12)
    cafeLamp.position.set(0, 6, 2)
    cafeGroup.add(cafeLamp)

    // Stylized Tiled Cone Roof (Orange low-poly)
    const roofGeo = new THREE.ConeGeometry(12.5, 5, 4)
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5, flatShading: true })
    const roof = new THREE.Mesh(roofGeo, roofMat)
    roof.position.set(0, 13.8, 0)
    roof.rotation.y = Math.PI / 4
    roof.castShadow = true
    cafeGroup.add(roof)

    // Striped Awning (Alternating Red and White boxes)
    const awningGroup = new THREE.Group()
    awningGroup.position.set(0, 8.2, 7.3)
    awningGroup.rotation.x = Math.PI / 8

    const stripeCount = 10
    for (let i = 0; i < stripeCount; i++) {
      const isRed = i % 2 === 0
      const stripeGeo = new THREE.BoxGeometry(1.25, 0.2, 3.5)
      const stripeMat = new THREE.MeshStandardMaterial({ 
        color: isRed ? 0xef4444 : 0xf8fafc, 
        roughness: 0.4 
      })
      const stripe = new THREE.Mesh(stripeGeo, stripeMat)
      stripe.position.set(-5.6 + i * 1.24, 0, 1.5)
      stripe.castShadow = true
      awningGroup.add(stripe)
    }
    cafeGroup.add(awningGroup)

    // Table, Chairs & Coffee Cups
    const tableGeo = new THREE.CylinderGeometry(1.8, 1.8, 2.6, 12)
    const woodTableMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.5 })
    const table = new THREE.Mesh(tableGeo, woodTableMat)
    table.position.set(4, 1.6, 12.5)
    table.castShadow = true
    cafeGroup.add(table)

    // Tiny Coffee Cup
    const cupGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 8)
    const cupMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 })
    const cup = new THREE.Mesh(cupGeo, cupMat)
    cup.position.set(3.8, 3.0, 12.2)
    cafeGroup.add(cup)

    // Cute Chairs (Tiny boxes)
    const chairMat = new THREE.MeshStandardMaterial({ color: 0x78350f })
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 1.1), chairMat)
    c1.position.set(4, 1.0, 10.2)
    c1.castShadow = true
    cafeGroup.add(c1)

    const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 1.1), chairMat)
    c2.position.set(4, 1.0, 14.8)
    c2.castShadow = true
    cafeGroup.add(c2)

    // Wood Fence Border
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 })
    for (let i = -7.5; i <= 7.5; i += 2.5) {
      if (i > -1.5 && i < 1.5) continue // gate opening
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.5, 0.3), fenceMat)
      post.position.set(i, 1.25, 9.5)
      post.castShadow = true
      cafeGroup.add(post)
    }
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(16, 0.2, 0.2), fenceMat)
    crossBar.position.set(0, 2.0, 9.5)
    cafeGroup.add(crossBar)

    this.worldGroup.add(cafeGroup)
  }

  // --- 4. EXQUISITE NEOCLASSICAL LIBRARY ---
  createLibrary() {
    const libGroup = new THREE.Group()
    libGroup.position.set(28, 0.6, 8)
    libGroup.userData = { id: 'library', label: '圖書館' }

    // Grand Staircase Foundation (Layered stone boxes)
    const stepsMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
    
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.8, 16.5), stepsMat)
    step1.position.set(0, 0.4, 0)
    step1.receiveShadow = true
    libGroup.add(step1)

    const step2 = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.8, 15.0), stepsMat)
    step2.position.set(0, 1.2, 0)
    step2.receiveShadow = true
    libGroup.add(step2)

    const step3 = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.8, 13.5), stepsMat)
    step3.position.set(0, 2.0, 0)
    step3.receiveShadow = true
    libGroup.add(step3)

    // Main Classical Hall Structure (Light Grey/Sand)
    const bGeo = new THREE.BoxGeometry(15.5, 14, 11)
    const bMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    const building = new THREE.Mesh(bGeo, bMat)
    building.position.set(0, 9.4, -0.5)
    building.castShadow = true
    building.receiveShadow = true
    libGroup.add(building)

    // Front Grand Greek Pillars (Fluted cylinders)
    const pillarGeo = new THREE.CylinderGeometry(0.55, 0.55, 11.2, 16)
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3 })
    for (let i = -6.2; i <= 6.2; i += 4.1) {
      const pillar = new THREE.Mesh(pillarGeo, pillarMat)
      pillar.position.set(i, 8.0, 4.8)
      pillar.castShadow = true
      libGroup.add(pillar)
    }

    // Classic Triangular Pediment (Triangular roof front, aligned with pillars at z=4.8 and scaled to match building width 15.5)
    const pedGroup = new THREE.Group()
    pedGroup.position.set(0, 14.8, 4.8)
    
    const pedGeo = new THREE.ConeGeometry(11.2, 3.8, 4)
    pedGeo.rotateY(Math.PI / 4) // rotate geometry to make front flat before scaling
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 })
    const ped = new THREE.Mesh(pedGeo, pedMat)
    ped.scale.set(0.98, 1.0, 0.1) // squeeze to form a clean triangular pediment front
    ped.castShadow = true
    pedGroup.add(ped)

    // Pediment relief seal (tiny golden dodecahedron in center)
    const seal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 0), new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.6 }))
    seal.position.set(0, -0.4, 0.7)
    pedGroup.add(seal)
    libGroup.add(pedGroup)

    // Grand Library Roof (Dark Blue/Slate slant box, shifted to z=-0.7 to create eave overhang and eliminate Z-fighting)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(16, 2.5, 12), pedMat)
    roof.position.set(0, 16.6, -0.7)
    roof.castShadow = true
    libGroup.add(roof)

    // Arched Glowing Windows
    const archWinMat = new THREE.MeshStandardMaterial({ 
      color: 0xfba834, 
      emissive: 0xfba834,
      emissiveIntensity: 0.8,
      roughness: 0.2
    })
    
    // Left, center, right windows
    const w1 = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 3.5, 16), archWinMat)
    w1.position.set(-4.2, 8.5, 5.02)
    libGroup.add(w1)

    const w2 = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 3.5, 16), archWinMat)
    w2.position.set(4.2, 8.5, 5.02)
    libGroup.add(w2)

    // Flanking tall cypress pines
    this.createCypressPine(libGroup, -9.5, 0.8, 2.5)
    this.createCypressPine(libGroup, 9.5, 0.8, 2.5)

    this.worldGroup.add(libGroup)
  }

  createCypressPine(parent, x, y, z) {
    const pine = new THREE.Group()
    pine.position.set(x, y, z)

    // Pot
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.6, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0x475569 }))
    pot.position.y = 0.6
    pot.castShadow = true
    pine.add(pot)

    // Tapered dark-green cones stacked
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.5, flatShading: true })
    
    const cone1 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3.5, 8), pineMat)
    cone1.position.y = 3.0
    cone1.castShadow = true
    pine.add(cone1)

    const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.5, 8), pineMat)
    cone2.position.y = 4.8
    cone2.castShadow = true
    pine.add(cone2)

    parent.add(pine)
  }

  // --- 5. EXQUISITE SPORTS TRACK STADIUM ---
  createTrack() {
    const trackGroup = new THREE.Group()
    trackGroup.position.set(25, 0.6, -22)
    trackGroup.userData = { id: 'track', label: '跑道' }

    // Red Running Track Base
    const trackMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 })
    const track = new THREE.Mesh(new THREE.BoxGeometry(32, 0.3, 22), trackMat)
    track.position.set(0, 0.15, 0)
    track.receiveShadow = true
    trackGroup.add(track)

    // White concentric lane markings
    const laneMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
    
    // Draw outer, middle, and inner lane rings using torus flat rectangles
    const lane1 = new THREE.Mesh(new THREE.TorusGeometry(10.2, 0.12, 4, 64), laneMat)
    lane1.rotation.x = Math.PI / 2
    lane1.position.set(0, 0.32, 0)
    lane1.scale.set(1.4, 1.0, 1.0)
    trackGroup.add(lane1)

    const lane2 = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.12, 4, 64), laneMat)
    lane2.rotation.x = Math.PI / 2
    lane2.position.set(0, 0.32, 0)
    lane2.scale.set(1.4, 1.0, 1.0)
    trackGroup.add(lane2)

    // Inner Green Soccer Field
    const fieldGeo = new THREE.BoxGeometry(20, 0.4, 11)
    const fieldMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.6 })
    const field = new THREE.Mesh(fieldGeo, fieldMat)
    field.position.set(0, 0.2, 0)
    field.receiveShadow = true
    trackGroup.add(field)

    // Hurdles (Obstacles on track)
    const hurdleMat = new THREE.MeshStandardMaterial({ color: 0xef4444 })
    const h1 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.2, 0.2), hurdleMat)
    h1.position.set(6, 0.9, 7.5)
    h1.castShadow = true
    trackGroup.add(h1)

    const whiteBar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, 0.24), laneMat)
    whiteBar.position.set(6, 1.15, 7.5)
    trackGroup.add(whiteBar)

    // Spectator Bleachers (layered metallic seats)
    const bleacherGroup = new THREE.Group()
    bleacherGroup.position.set(0, 0.3, -12)
    
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.2 })
    const stand1 = new THREE.Mesh(new THREE.BoxGeometry(18, 0.8, 1.8), metalMat)
    stand1.position.set(0, 0.4, 0)
    stand1.castShadow = true
    bleacherGroup.add(stand1)

    const stand2 = new THREE.Mesh(new THREE.BoxGeometry(18, 1.6, 1.8), metalMat)
    stand2.position.set(0, 1.2, -1.5)
    stand2.castShadow = true
    bleacherGroup.add(stand2)
    trackGroup.add(bleacherGroup)

    // High Stadium Light Tower
    const towerGroup = new THREE.Group()
    towerGroup.position.set(-14, 0.3, -8)

    // Lattice frame structure (made of vertical columns and cross bars)
    const greyMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.4 })
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 21.0, 0.4), greyMat)
    c1.position.set(-0.8, 10.5, -0.8)
    c1.castShadow = true
    towerGroup.add(c1)
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 21.0, 0.4), greyMat)
    c2.position.set(0.8, 10.5, -0.8)
    c2.castShadow = true
    towerGroup.add(c2)
    const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 21.0, 0.4), greyMat)
    c3.position.set(-0.8, 10.5, 0.8)
    c3.castShadow = true
    towerGroup.add(c3)
    const c4 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 21.0, 0.4), greyMat)
    c4.position.set(0.8, 10.5, 0.8)
    c4.castShadow = true
    towerGroup.add(c4)

    // Lattice crosses
    for (let h = 3; h <= 18; h += 3) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.25, 0.25), greyMat)
      cross.position.y = h
      cross.rotation.z = Math.PI / 4
      towerGroup.add(cross)

      const cross2 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.25, 0.25), greyMat)
      cross2.position.y = h
      cross2.rotation.z = -Math.PI / 4
      towerGroup.add(cross2)
    }

    // Heavy Light head box
    const head = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.5, 2.0), greyMat)
    head.position.set(0, 21.5, 0.4)
    head.rotation.x = Math.PI / 6 // angled down
    head.castShadow = true
    
    // Glowing search bulbs
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfffbdb,
      emissiveIntensity: 3.5,
      roughness: 0.1
    })
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.8, 0.4), bulbMat)
    bulb.position.set(0, 0, 0.95)
    head.add(bulb)

    // REAL spotlight casting light on field
    const spot = new THREE.SpotLight(0xfffadb, 12, 45, Math.PI / 6, 0.5, 0.8)
    spot.position.set(0, 21.5, 0.8)
    spot.target = field
    spot.castShadow = true
    towerGroup.add(spot)

    // Semi-transparent volumetric light beam cone
    const beamGeo = new THREE.ConeGeometry(5.2, 22.0, 16, 1, true)
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfffae0,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide
    })
    const beam = new THREE.Mesh(beamGeo, beamMat)
    beam.position.set(0, 10.5, 6.0)
    beam.rotation.x = -Math.PI / 7
    towerGroup.add(beam)

    towerGroup.add(head)
    trackGroup.add(towerGroup)

    this.worldGroup.add(trackGroup)
  }

  // --- 6. EXQUISITE MUSIC BAND ROOM ---
  createMusicRoom() {
    const musicGroup = new THREE.Group()
    musicGroup.position.set(-25, 0.6, -22)
    musicGroup.userData = { id: 'music-room', label: '練團室' }

    // Solid concrete stage base
    const base = new THREE.Mesh(new THREE.BoxGeometry(17, 0.8, 17), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 }))
    base.position.y = 0.4
    base.receiveShadow = true
    musicGroup.add(base)

    // Main Studio Building (Slate dark grey)
    const bGeo = new THREE.BoxGeometry(15, 12.5, 12)
    const bMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
    const building = new THREE.Mesh(bGeo, bMat)
    building.position.set(0, 7.05, -2)
    building.castShadow = true
    building.receiveShadow = true
    musicGroup.add(building)

    // Procedural Bricks overlay details (layered small blocks on side wall)
    const brickMat = new THREE.MeshStandardMaterial({ color: 0xdb2777, roughness: 0.6 }) // Neon pink bricks highlights
    for (let h = 2; h < 11; h += 2.2) {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 0.25), brickMat)
      b1.position.set(-7.55, h, -4 + (h % 3) * 0.4)
      musicGroup.add(b1)
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 0.25), brickMat)
      b2.position.set(7.55, h, -2 - (h % 3) * 0.4)
      musicGroup.add(b2)
    }

    // Glowing Neon Music Note Sign on roof
    const neonGroup = new THREE.Group()
    neonGroup.position.set(0, 16.2, -1)
    
    // Torus representing music note head
    const noteMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xdb2777,
      emissiveIntensity: 2.2,
      roughness: 0.1
    })
    const noteHead1 = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.35, 8, 24), noteMat)
    noteHead1.position.set(-1.4, 0, 0)
    noteHead1.rotation.y = Math.PI / 8
    neonGroup.add(noteHead1)

    const noteHead2 = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.35, 8, 24), noteMat)
    noteHead2.position.set(1.4, 0, 0)
    noteHead2.rotation.y = Math.PI / 8
    neonGroup.add(noteHead2)

    // Note stems (cylinders)
    const stem1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3.2, 8), noteMat)
    stem1.position.set(-0.8, 1.4, 0)
    neonGroup.add(stem1)

    const stem2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3.2, 8), noteMat)
    stem2.position.set(2.0, 1.4, 0)
    neonGroup.add(stem2)

    // Cross beam note top
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.45, 0.45), noteMat)
    beam.position.set(0.6, 2.9, 0)
    beam.rotation.z = -0.15
    neonGroup.add(beam)
    musicGroup.add(neonGroup)

    // Outdoor wood performance stage
    const stageGeo = new THREE.BoxGeometry(11, 0.6, 6)
    const stageMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 })
    const stage = new THREE.Mesh(stageGeo, stageMat)
    stage.position.set(0, 0.7, 5.5)
    stage.castShadow = true
    stage.receiveShadow = true
    musicGroup.add(stage)

    // Mini Drum Set on stage
    const drumGroup = new THREE.Group()
    drumGroup.position.set(0, 1.0, 5.5)

    const drumMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4 }) // Reddish wood drum barrels
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }) // white skin
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.8, roughness: 0.1 }) // gold cymbals

    // Bass drum
    const bassDrum = new THREE.Group()
    bassDrum.position.set(0, 0.9, 0)
    bassDrum.rotation.x = Math.PI / 2
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.6, 16), drumMat)
    shell.castShadow = true
    bassDrum.add(shell)
    const frontSkin = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 1.64, 16), skinMat)
    bassDrum.add(frontSkin)
    drumGroup.add(bassDrum)

    // Snare drum
    const snare = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.6, 12), drumMat)
    snare.position.set(-1.6, 0.6, 0.4)
    snare.castShadow = true
    drumGroup.add(snare)
    const snareSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.64, 12), skinMat)
    snareSkin.position.set(-1.6, 0.6, 0.4)
    drumGroup.add(snareSkin)

    // Golden Cymbal
    const cymbalStand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }))
    cymbalStand.position.set(1.5, 1.1, 0.3)
    cymbalStand.castShadow = true
    drumGroup.add(cymbalStand)

    const cymbal = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.05, 16), goldMat)
    cymbal.position.set(1.5, 2.2, 0.3)
    cymbal.rotation.x = 0.12
    cymbal.castShadow = true
    drumGroup.add(cymbal)
    musicGroup.add(drumGroup)

    // Hanging Colorful Carnival String Lights (glowing and pulsing spheres)
    const wireGeo = new THREE.CylinderGeometry(0.02, 0.02, 16, 8)
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a })
    const wire = new THREE.Mesh(wireGeo, wireMat)
    wire.position.set(0, 11, 4.5)
    wire.rotation.z = Math.PI / 2
    musicGroup.add(wire)

    const lightColors = [0xef4444, 0x10b981, 0x3b82f6, 0xf59e0b, 0xec4899]
    for (let i = 0; i < 5; i++) {
      const bulbMat = new THREE.MeshStandardMaterial({
        color: lightColors[i],
        emissive: lightColors[i],
        emissiveIntensity: 1.5,
        roughness: 0.1
      })
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), bulbMat)
      bulb.position.set(-6 + i * 3.0, 10.9, 4.5)
      musicGroup.add(bulb)
      this.stringLights.push(bulb) // track to animate intensity pulse
    }

    this.worldGroup.add(musicGroup)
  }

  // Helper: Create park benches
  createBench(parent, x, y, z, rotation = 0) {
    const benchGroup = new THREE.Group()
    benchGroup.position.set(x, y, z)
    benchGroup.rotation.y = rotation

    const seatMat = new THREE.MeshStandardMaterial({ color: 0x5c2e0b, roughness: 0.6 }) // Redwood slats
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.2 }) // black metal frame

    // Seat Slats (3 wooden strips side-by-side)
    for (let i = -0.5; i <= 0.5; i += 0.5) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.15, 0.35), seatMat)
      slat.position.set(0, 1.25, i)
      slat.castShadow = true
      benchGroup.add(slat)
    }

    // Backrest slat
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.6, 0.15), seatMat)
    backrest.position.set(0, 2.1, -0.6)
    backrest.castShadow = true
    benchGroup.add(backrest)

    // Curved Metal frames (2 stands)
    const standGeo = new THREE.BoxGeometry(0.3, 1.3, 1.6)
    const leg1 = new THREE.Mesh(standGeo, metalMat)
    leg1.position.set(-2.0, 0.65, 0)
    leg1.castShadow = true
    benchGroup.add(leg1)

    const leg2 = new THREE.Mesh(standGeo, metalMat)
    leg2.position.set(2.0, 0.65, 0)
    leg2.castShadow = true
    benchGroup.add(leg2)

    parent.add(benchGroup)
  }

  // --- KEYBOARD CONTROLS HANDLERS ---
  onKeyDown(event) {
    if (this.currentStage !== 'scene') return

    // Ignore if typing inside input fields
    if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA') {
      return
    }

    const key = event.key.toLowerCase()
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      this.keys[key] = true
      this.isMoving = true
      this.avatarTargetPos = null // Keyboard override clicks
    }

    // Enter or Space key triggers scene switch when close to a road sign
    if (event.key === ' ' || event.key === 'Enter') {
      if (this.activeProximityScene && this.onSelectScene) {
        event.preventDefault()
        soundManager.playClick()
        this.onSelectScene(this.activeProximityScene)
      }
    }
  }

  onKeyUp(event) {
    const key = event.key.toLowerCase()
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      this.keys[key] = false
      
      const anyKeyPressed = 
        this.keys.w || this.keys.a || this.keys.s || this.keys.d ||
        this.keys.arrowup || this.keys.arrowdown || this.keys.arrowleft || this.keys.arrowright
      if (!anyKeyPressed) {
        this.isMoving = false
      }
    }
  }

  // --- PHYSICS ENGINE: CHARACTER MOVEMENT, WALL COLLISION & PHYSICS PROPS ---
  updateAvatarPhysics() {
    if (!this.avatarGroup) return

    // Hide character if not in interactive stages
    if (this.currentStage === 'auth' || this.currentStage === 'entry' || this.currentStage === 'profile') {
      this.avatarGroup.visible = false
      return
    }
    this.avatarGroup.visible = true

    // If not exploring, snap smoothly to the active scene building entrance
    if (this.currentStage !== 'scene') {
      const targetObj = this.interactives.find((g) => g.userData.id === this.activeSceneId)
      if (targetObj) {
        let targetX = targetObj.position.x
        let targetZ = targetObj.position.z + 6.5
        
        // Fine-tuned coordinates per building gate front
        if (this.activeSceneId === 'cafe') { targetX = -18; targetZ = 19; }
        else if (this.activeSceneId === 'library') { targetX = 18; targetZ = 19; }
        else if (this.activeSceneId === 'track') { targetX = 12; targetZ = -8; }
        else if (this.activeSceneId === 'music-room') { targetX = -12; targetZ = -8; }
        else if (this.activeSceneId === 'courtyard') { targetX = 0; targetZ = 33; }

        const targetY = this.getGroundHeight(targetX, targetZ)
        this.avatarGroup.position.x += (targetX - this.avatarGroup.position.x) * 0.1
        this.avatarGroup.position.z += (targetZ - this.avatarGroup.position.z) * 0.1
        this.avatarGroup.position.y += (targetY - this.avatarGroup.position.y) * 0.1
        this.avatarGroup.rotation.y = Math.PI // face camera
      }
      return
    }

    // --- EXPLORATION MODE: Keyboard / Click controls with Wall Sliding ---
    
    // Static Obstacles list matching actual campus decoration & building locations
    const obstacles = [
      { type: 'circle', x: 0, z: 20, r: 7.0 }, // Courtyard fountain base
      { type: 'circle', x: -35, z: 35, r: 2.0 }, // Trees
      { type: 'circle', x: 35, z: 35, r: 2.0 },
      { type: 'circle', x: -40, z: -10, r: 2.0 },
      { type: 'circle', x: 42, z: -15, r: 2.0 },
      { type: 'circle', x: 10, z: -42, r: 2.0 },
      { type: 'circle', x: -15, z: -40, r: 2.0 },
      
      // AABB box obstacles (x, z is center, w, d is full width/depth)
      { type: 'box', x: -28, z: 8, w: 17.5, d: 15.5 }, // Glass Cafe
      { type: 'box', x: 28, z: 8, w: 20.0, d: 15.0 }, // Library
      { type: 'box', x: 25, z: -22, w: 34.0, d: 24.0 }, // Track
      { type: 'box', x: -25, z: -22, w: 18.0, d: 18.0 }, // Music Room
      { type: 'box', x: 0, z: 38, w: 20.0, d: 6.0 }, // Gate

      // New Decorations Obstacles
      { type: 'box', x: 6.8, z: -10.5, w: 1.2, d: 2.0 },  // Blue Vending Machine (Aligned side-by-side)
      { type: 'box', x: 6.8, z: -12.5, w: 1.2, d: 2.0 }, // Red Vending Machine (Aligned side-by-side)
      { type: 'circle', x: 6.8, z: -8.5, r: 0.4 },       // Trash Can near track
      { type: 'box', x: -8, z: 28, w: 3.6, d: 2.2 },   // Food Stall
      { type: 'circle', x: -11, z: 28, r: 0.4 },     // Trash Can near stall
      { type: 'circle', x: 18, z: 17, r: 0.8 },      // Bicycles near library
      { type: 'circle', x: 19.5, z: 17.5, r: 0.8 },
      { type: 'circle', x: 21, z: 18, r: 0.8 },
      { type: 'circle', x: -20, z: 16, r: 0.8 },     // Bicycle near cafe
      
      // Street Lights
      { type: 'circle', x: -8, z: 30, r: 0.4 },
      { type: 'circle', x: 8, z: 30, r: 0.4 },
      { type: 'circle', x: -18, z: 12, r: 0.4 },
      { type: 'circle', x: 18, z: 12, r: 0.4 },
      { type: 'circle', x: -6, z: 14, r: 0.4 },
      { type: 'circle', x: 6, z: 14, r: 0.4 },

      // Fountain Benches (Left and Right)
      { type: 'box', x: -9.5, z: 20, w: 1.6, d: 4.8 }, // Left bench
      { type: 'box', x: 9.5, z: 20, w: 1.6, d: 4.8 }  // Right bench
    ]

    let moveX = 0
    let moveZ = 0

    const up = this.keys.w || this.keys.arrowup
    const down = this.keys.s || this.keys.arrowdown
    const left = this.keys.a || this.keys.arrowleft
    const right = this.keys.d || this.keys.arrowright

    if (up) moveZ -= 1
    if (down) moveZ += 1
    if (left) moveX -= 1
    if (right) moveX += 1

    let isMovingNow = false
    const velocity = new THREE.Vector3()

    if (moveX !== 0 || moveZ !== 0) {
      // Calculate relative camera direction
      const camDir = new THREE.Vector3()
      this.camera.getWorldDirection(camDir)
      camDir.y = 0
      camDir.normalize()

      const camRight = new THREE.Vector3()
      camRight.crossVectors(camDir, new THREE.Vector3(0, 1, 0)).normalize()

      velocity.addScaledVector(camDir, -moveZ)
      velocity.addScaledVector(camRight, moveX)
      velocity.normalize()

      isMovingNow = true
    } else if (this.avatarTargetPos) {
      const toTarget = this.avatarTargetPos.clone().sub(this.avatarGroup.position)
      toTarget.y = 0
      const dist = toTarget.length()

      if (dist > 0.6) {
        velocity.copy(toTarget).normalize()
        isMovingNow = true
      } else {
        this.avatarTargetPos = null
      }
    }

    // Move, Orient, and Sway Legs
    if (isMovingNow) {
      const speed = 0.52
      const nextPos = this.avatarGroup.position.clone().addScaledVector(velocity, speed)
      
      // --- COLLISION: Slide against Static Obstacles (Buildings, Trees & Decorations) ---
      const avatarRadius = 1.0

      // Multi-pass collision solver loop (3 iterations) to ensure smooth corner sliding and prevent clipping
      for (let iter = 0; iter < 3; iter++) {
        obstacles.forEach(obs => {
          if (obs.type === 'circle') {
            const dx = nextPos.x - obs.x
            const dz = nextPos.z - obs.z
            const dist = Math.hypot(dx, dz)
            const minDist = obs.r + avatarRadius
            if (dist < minDist) {
              const overlap = minDist - dist
              const pushX = (dx / (dist || 0.001)) * overlap
              const pushZ = (dz / (dist || 0.001)) * overlap
              nextPos.x += pushX
              nextPos.z += pushZ
            }
          } else if (obs.type === 'box') {
            // AABB vs Circle wall slide solver
            const closestX = Math.max(obs.x - obs.w / 2, Math.min(nextPos.x, obs.x + obs.w / 2))
            const closestZ = Math.max(obs.z - obs.d / 2, Math.min(nextPos.z, obs.z + obs.d / 2))
            
            const dx = nextPos.x - closestX
            const dz = nextPos.z - closestZ
            const dist = Math.hypot(dx, dz)
            const minDist = avatarRadius
            
            if (dist < minDist) {
              // Push out in the direction of closest point normal with Epsilon check
              if (dist > 0.00001) {
                const overlap = minDist - dist
                nextPos.x += (dx / dist) * overlap
                nextPos.z += (dz / dist) * overlap
              } else {
                // Perfectly inside (fallback), push along shallowest axis
                const overlapX = (obs.w / 2) - Math.abs(nextPos.x - obs.x)
                const overlapZ = (obs.d / 2) - Math.abs(nextPos.z - obs.z)
                if (overlapX < overlapZ) {
                  nextPos.x += nextPos.x > obs.x ? overlapX + minDist : -overlapX - minDist
                } else {
                  nextPos.z += nextPos.z > obs.z ? overlapZ + minDist : -overlapZ - minDist
                }
              }
            }
          }
        })
      }

      // Lawn boundary check (Keep inside 71m radius grass disk)
      const distFromCenter = Math.hypot(nextPos.x, nextPos.z)
      if (distFromCenter < 71.0) {
        this.avatarGroup.position.copy(nextPos)
      } else {
        // Slide along circular boundary
        const nx = nextPos.x / distFromCenter
        const nz = nextPos.z / distFromCenter
        this.avatarGroup.position.set(nx * 70.9, this.avatarGroup.position.y, nz * 70.9)
      }

      // Rotate puppet smoothly towards direction of travel
      const targetAngle = Math.atan2(velocity.x, velocity.z)
      let diff = targetAngle - this.avatarGroup.rotation.y
      while (diff < -Math.PI) diff += Math.PI * 2
      while (diff > Math.PI) diff -= Math.PI * 2
      this.avatarGroup.rotation.y += diff * 0.22

      // Cute Leg Swinging Animation & body hop
      const time = Date.now() * 0.016
      const groundHeight = this.getGroundHeight(this.avatarGroup.position.x, this.avatarGroup.position.z)
      this.avatarGroup.position.y = groundHeight + Math.abs(Math.sin(time)) * 0.62 // bouncing
      
      // Swing legs back and forth opposite to each other
      if (this.leftLeg && this.rightLeg) {
        this.leftLeg.rotation.x = Math.sin(time) * 0.68
        this.rightLeg.rotation.x = -Math.sin(time) * 0.68
      }

      // Body tilting slightly forward
      this.avatarGroup.children[0].rotation.z = Math.sin(time) * 0.08
      this.avatarGroup.children[0].rotation.x = 0.08

      // Spawn glowing footprints particles behind feet
      if (Math.random() < 0.25) {
        this.spawnTrailParticle(this.avatarGroup.position)
      }

      // Trigger synthesized wood footsteps sounds (only every 280ms)
      if (Date.now() - this.lastFootstepTime > 280) {
        soundManager.playFootstep()
        this.lastFootstepTime = Date.now()
      }

      // Broadcast my updated coordinates in real-time over WebSockets
      multiplayerManager.broadcastPosition(
        this.avatarGroup.position.x,
        this.avatarGroup.position.z,
        this.avatarGroup.rotation.y
      )
    } else {
      // Return to resting standing pose smoothly
      const groundHeight = this.getGroundHeight(this.avatarGroup.position.x, this.avatarGroup.position.z)
      this.avatarGroup.position.y += (groundHeight - this.avatarGroup.position.y) * 0.15
      if (this.leftLeg && this.rightLeg) {
        this.leftLeg.rotation.x += (0 - this.leftLeg.rotation.x) * 0.15
        this.rightLeg.rotation.x += (0 - this.rightLeg.rotation.x) * 0.15
      }
      this.avatarGroup.children[0].rotation.set(0, 0, 0)
    }

    // --- PHYSICS: Interactive Toys Collisions & Kinematics ---
    const dt = 0.016 // fixed step delta
    const puppetX = this.avatarGroup.position.x
    const puppetZ = this.avatarGroup.position.z
    const puppetRadius = 0.9

    this.physicsProps.forEach(prop => {
      // 1. Collision between Puppet and Prop
      const dx = prop.mesh.position.x - puppetX
      const dz = prop.mesh.position.z - puppetZ
      const dist = Math.hypot(dx, dz)
      const propRadius = prop.type === 'sphere' ? prop.radius : prop.size * 0.6
      const minDist = puppetRadius + propRadius

      if (dist < minDist) {
        const overlap = minDist - dist
        const nx = dx / dist
        const nz = dz / dist

        // Displace the prop immediately (static resolution)
        prop.mesh.position.x += nx * overlap
        prop.mesh.position.z += nz * overlap

        // Apply impulse velocity (push force)
        const pushForce = 6.8 / prop.mass
        prop.velocity.x += nx * pushForce
        prop.velocity.z += nz * pushForce

        // Trigger a tiny click sound for collision feedback
        soundManager.playClick()
      }

      // 2. Mutual Collisions between Props (Sphere vs Box etc)
      this.physicsProps.forEach(otherProp => {
        if (prop === otherProp) return
        const odx = otherProp.mesh.position.x - prop.mesh.position.x
        const odz = otherProp.mesh.position.z - prop.mesh.position.z
        const odist = Math.hypot(odx, odz)
        const otherRadius = otherProp.type === 'sphere' ? otherProp.radius : otherProp.size * 0.6
        const selfRadius = prop.type === 'sphere' ? prop.radius : prop.size * 0.6
        const ominDist = selfRadius + otherRadius

        if (odist < ominDist) {
          const ooverlap = ominDist - odist
          const onx = odx / odist
          const onz = odz / odist

          // Displace apart
          prop.mesh.position.x -= onx * ooverlap * 0.5
          prop.mesh.position.z -= onz * ooverlap * 0.5
          otherProp.mesh.position.x += onx * ooverlap * 0.5
          otherProp.mesh.position.z += onz * ooverlap * 0.5

          // Elastic momentum exchange
          const tempVel = prop.velocity.clone()
          prop.velocity.copy(otherProp.velocity).multiplyScalar(0.7)
          otherProp.velocity.copy(tempVel).multiplyScalar(0.7)
        }
      })

      // 2.5. Collision between Prop and Static Obstacles (prevent props from clipping through buildings/trees)
      obstacles.forEach(obs => {
        const propRadius = prop.type === 'sphere' ? prop.radius : prop.size * 0.5
        if (obs.type === 'circle') {
          const dx = prop.mesh.position.x - obs.x
          const dz = prop.mesh.position.z - obs.z
          const dist = Math.hypot(dx, dz)
          const minDist = obs.r + propRadius
          if (dist < minDist) {
            const overlap = minDist - dist
            const pnx = dx / (dist || 0.001)
            const pnz = dz / (dist || 0.001)
            prop.mesh.position.x += pnx * overlap
            prop.mesh.position.z += pnz * overlap
            
            // Reflect velocity with bounce damping
            const dot = prop.velocity.x * pnx + prop.velocity.z * pnz
            prop.velocity.x -= 2.0 * dot * pnx
            prop.velocity.z -= 2.0 * dot * pnz
            prop.velocity.multiplyScalar(0.4)
          }
        } else if (obs.type === 'box') {
          const closestX = Math.max(obs.x - obs.w / 2, Math.min(prop.mesh.position.x, obs.x + obs.w / 2))
          const closestZ = Math.max(obs.z - obs.d / 2, Math.min(prop.mesh.position.z, obs.z + obs.d / 2))
          const dx = prop.mesh.position.x - closestX
          const dz = prop.mesh.position.z - closestZ
          const dist = Math.hypot(dx, dz)
          const minDist = propRadius
          
          if (dist < minDist) {
            if (dist > 0.00001) {
              const overlap = minDist - dist
              const pnx = dx / dist
              const pnz = dz / dist
              prop.mesh.position.x += pnx * overlap
              prop.mesh.position.z += pnz * overlap
              
              // Reflect velocity
              const dot = prop.velocity.x * pnx + prop.velocity.z * pnz
              prop.velocity.x -= 2.0 * dot * pnx
              prop.velocity.z -= 2.0 * dot * pnz
              prop.velocity.multiplyScalar(0.4)
            }
          }
        }
      })

      // 3. Apply Kinematics (Move & Slide friction)
      prop.mesh.position.x += prop.velocity.x * dt
      prop.mesh.position.z += prop.velocity.z * dt
      
      // Friction damping deceleration
      prop.velocity.multiplyScalar(prop.damping)

      // Lawn edge bounce (Keep props inside the circular grass field)
      const propDistFromCenter = Math.hypot(prop.mesh.position.x, prop.mesh.position.z)
      if (propDistFromCenter > 70.5) {
        const pnx = prop.mesh.position.x / propDistFromCenter
        const pnz = prop.mesh.position.z / propDistFromCenter
        prop.mesh.position.set(pnx * 70.4, prop.mesh.position.y, pnz * 70.4)

        // Reflect velocity with bounce damping
        const dot = prop.velocity.x * pnx + prop.velocity.z * pnz
        prop.velocity.x -= 2.0 * dot * pnx
        prop.velocity.z -= 2.0 * dot * pnz
        prop.velocity.multiplyScalar(0.4) // lose half energy on wall hit
      }

      // 4. Animate Rolling / Wobbling per Prop Type
      const speedSq = prop.velocity.length()
      if (prop.type === 'sphere') {
        // Roll sphere naturally based on velocity vector
        prop.mesh.rotation.z -= prop.velocity.x * dt * 1.1
        prop.mesh.rotation.x += prop.velocity.z * dt * 1.1
      } else if (prop.type === 'box') {
        // Wobble / tilt boxes on push
        if (speedSq > 0.15) {
          prop.tiltRotation.x = prop.velocity.z * 0.08
          prop.tiltRotation.z = -prop.velocity.x * 0.08
          prop.mesh.rotation.set(prop.tiltRotation.x, prop.mesh.rotation.y + speedSq * 0.02, prop.tiltRotation.z)
        } else {
          // decay tilt back to vertical
          prop.mesh.rotation.x += (0 - prop.mesh.rotation.x) * 0.1
          prop.mesh.rotation.z += (0 - prop.mesh.rotation.z) * 0.1
        }
      }
    })

    // --- PROXIMITY DETECTION ---
    let closestSceneId = null
    let minDistance = 9999

    this.interactives.forEach((sign) => {
      if (sign.userData.type === 'road-sign') {
        const dist = this.avatarGroup.position.distanceTo(sign.position)
        if (dist < 10) {
          if (dist < minDistance) {
            minDistance = dist
            closestSceneId = sign.userData.id
          }
        }
      }
    })

    if (closestSceneId !== this.activeProximityScene) {
      // Restore previous arrow colors
      if (this.activeProximityScene) {
        const prevSign = this.interactives.find(s => s.userData.id === this.activeProximityScene)
        if (prevSign && prevSign.userData.arrow) {
          prevSign.userData.arrow.material.color.setHex(0x3b82f6)
          prevSign.userData.arrow.material.emissive.setHex(0x3b82f6)
          prevSign.userData.arrow.material.emissiveIntensity = 0.8
        }
      }

      this.activeProximityScene = closestSceneId

      // Highlight new sign and trigger chime if entering proximity
      if (closestSceneId) {
        const nextSign = this.interactives.find(s => s.userData.id === closestSceneId)
        if (nextSign && nextSign.userData.arrow) {
          nextSign.userData.arrow.material.color.setHex(0xd4af37)
          nextSign.userData.arrow.material.emissive.setHex(0xd4af37)
          nextSign.userData.arrow.material.emissiveIntensity = 1.8
        }

        // Trigger procedural arpeggio wind chime
        soundManager.playSceneTransition()
      }

      // Dispatch custom proximity event for React HUD
      const event = new CustomEvent('weisuo-proximity-change', { detail: { sceneId: closestSceneId } })
      window.dispatchEvent(event)
    }
  }

  // --- TRAIL PARTICLES: GLOWING FOOTSTEPS ---
  spawnTrailParticle(position) {
    const geo = new THREE.DodecahedronGeometry(0.18, 0)
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.8
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(
      position.x + (Math.random() - 0.5) * 0.4,
      0.32,
      position.z + (Math.random() - 0.5) * 0.4
    )
    this.scene.add(mesh)
    this.trailParticles.push({
      mesh: mesh,
      age: 0,
      maxAge: 35 // lifetime in ticks
    })
  }

  updateTrailParticles() {
    for (let i = this.trailParticles.length - 1; i >= 0; i--) {
      const p = this.trailParticles[i]
      p.age++
      
      // shrink and fade
      p.mesh.scale.multiplyScalar(0.94)
      p.mesh.material.opacity = 0.8 * (1.0 - p.age / p.maxAge)
      p.mesh.position.y += 0.015

      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh)
        p.mesh.geometry.dispose()
        p.mesh.material.dispose()
        this.trailParticles.splice(i, 1)
      }
    }
  }

  // --- STATE UPDATES FROM REACT ---
  updateState(stage, timeOfDay, activeSceneId) {
    this.currentStage = stage
    this.activeSceneId = activeSceneId

    // 1. Update Time of Day Lighting & colors
    if (timeOfDay === 'dusk') {
      this.targetBgColor.setHex(0xfbcfe8) // Pink sunset
      this.targetDirColor.setHex(0xfdba74) // Orange sun
      this.targetAmbColor.setHex(0xfab387) // Warm ambient glow
      this.targetDirIntensity = 1.3
      this.targetAmbIntensity = 0.6
      
      // Update particle colors to gold pollen
      this.envParticles.forEach(p => {
        p.mesh.material.color.setHex(0xfef08a)
      })
    } else if (timeOfDay === 'night') {
      this.targetBgColor.setHex(0x0f172a) // Dark slate
      this.targetDirColor.setHex(0x818cf8) // Cool moonlight
      this.targetAmbColor.setHex(0x312e81) // Deep violet ambient
      this.targetDirIntensity = 0.5
      this.targetAmbIntensity = 0.4

      // Update particle colors to green fireflies
      this.envParticles.forEach(p => {
        p.mesh.material.color.setHex(0x4ade80)
      })
    } else {
      this.targetBgColor.setHex(0xbae6fd) // Day sky blue
      this.targetDirColor.setHex(0xfffaed) // Warm sun
      this.targetAmbColor.setHex(0xdbeafe) // Soft blue ambient
      this.targetDirIntensity = 1.6
      this.targetAmbIntensity = 0.8

      // Update particle colors to pink cherry blossoms
      this.envParticles.forEach(p => {
        p.mesh.material.color.setHex(0xfbcfe8)
      })

      // Turn off street lights during the day
      this.streetLights.forEach(sl => {
        sl.bulbMesh.material.emissiveIntensity = 0.0
        sl.lightSource.intensity = 0.0
        sl.lightSource.visible = false
      })
    }

    // 2. Camera Choreography based on Stage
    let targetObj = null
    if (stage === 'auth' || stage === 'entry') {
      targetObj = this.interactives.find((g) => g.userData.id === 'gate')
      this.targetCamPos.set(0, 16, 60)
      this.targetLookAt.set(0, 3, 40)
    } else if (stage === 'profile') {
      targetObj = this.interactives.find((g) => g.userData.id === 'gate')
      this.targetCamPos.set(0, 12, 54)
      this.targetLookAt.set(0, 3.5, 42)
    } else if (stage === 'scene') {
      // Camera smoothly follows avatar in 3rd person
      if (this.avatarGroup) {
        this.targetLookAt.copy(this.avatarGroup.position)
        this.targetCamPos.set(
          this.avatarGroup.position.x,
          this.avatarGroup.position.y + 22,
          this.avatarGroup.position.z + 38
        )
      } else {
        this.targetCamPos.set(0, 80, 85)
        this.targetLookAt.set(0, 0, 0)
      }
      return
    } else {
      targetObj = this.interactives.find((g) => g.userData.id === activeSceneId)
    }

    if (targetObj) {
      if (stage !== 'auth' && stage !== 'entry' && stage !== 'profile') {
        // Close-ups framing matching active scene ID
        if (activeSceneId === 'cafe') {
          this.targetCamPos.set(-10, 14, 25)
          this.targetLookAt.set(-28, 4.5, 8)
        } else if (activeSceneId === 'library') {
          this.targetCamPos.set(10, 14, 25)
          this.targetLookAt.set(28, 4.5, 8)
        } else if (activeSceneId === 'track') {
          this.targetCamPos.set(14, 15, -2)
          this.targetLookAt.set(25, 3.5, -18)
        } else if (activeSceneId === 'music-room') {
          this.targetCamPos.set(-14, 15, -2)
          this.targetLookAt.set(-25, 3.5, -18)
        } else if (activeSceneId === 'courtyard') {
          this.targetCamPos.set(0, 12, 38)
          this.targetLookAt.set(0, 2.5, 20)
        } else {
          this.targetLookAt.copy(targetObj.position)
          this.targetCamPos.set(targetObj.position.x + 5, targetObj.position.y + 30, targetObj.position.z + 40)
        }
      }
    }
  }

  // --- MULTIPLAYER: UPDATE LOCAL AVATAR PREVIEW ---
  updateLocalAvatarPreview(color, hat) {
    console.log("updateLocalAvatarPreview executing - color:", color, "hat:", hat)
    if (!this.avatarGroup) {
      console.log("updateLocalAvatarPreview aborted: avatarGroup is not ready!")
      return
    }
    console.log("this.avatarBody:", this.avatarBody)
    console.log("this.avatarHatGroup:", this.avatarHatGroup)

    // 1. Update body color
    if (this.avatarBody && this.avatarBody.material) {
      if (color) {
        this.avatarBody.material.color.set(color)
        console.log("Updated local avatar body material color to:", color)
      } else {
        console.log("Color is undefined or falsy, skipping body color update.")
      }
    } else {
      console.log("avatarBody or material is missing!")
    }

    // 2. Update hat style
    if (this.avatarHatGroup) {
      console.log("Rebuilding hat meshes for style:", hat)
      // Remove all existing children from the hat group
      while (this.avatarHatGroup.children.length > 0) {
        const child = this.avatarHatGroup.children[0]
        this.avatarHatGroup.remove(child)
        if (child.geometry) child.geometry.dispose()
        if (child.material) {
          if (Array.isArray(child.material)) {
            child.material.forEach(m => m.dispose())
          } else {
            child.material.dispose()
          }
        }
      }

      // Rebuild hat based on type
      if (hat === 'leaf') {
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.03, 0.35, 6),
          new THREE.MeshStandardMaterial({ color: 0x14532d })
        )
        stem.position.y = 0.1
        stem.rotation.z = 0.2
        this.avatarHatGroup.add(stem)

        const leaf = new THREE.Mesh(
          new THREE.ConeGeometry(0.35, 0.15, 4),
          new THREE.MeshStandardMaterial({ color: 0x22c55e, flatShading: true })
        )
        leaf.position.set(0.12, 0.25, 0)
        leaf.rotation.z = -Math.PI / 3
        this.avatarHatGroup.add(leaf)
        console.log("Leaf hat rebuilt successfully.")
      } else {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.5, 1.2, 8),
          new THREE.MeshStandardMaterial({ color: 0x4338ca, flatShading: true })
        )
        cone.position.y = 0.6
        this.avatarHatGroup.add(cone)
        console.log("Wizard hat rebuilt successfully.")
      }
    } else {
      console.log("avatarHatGroup is missing!")
    }
  }

  // --- INTERACTION EVENT HANDLERS ---
  onPointerMove(event) {
    const rect = this.canvas.getBoundingClientRect()
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

    if (this.isDragging) {
      const deltaX = event.clientX - this.previousMousePos.x
      const deltaY = event.clientY - this.previousMousePos.y

      this.spherical.theta -= deltaX * 0.005
      this.spherical.phi = Math.max(0.1, Math.min(Math.PI / 2 - 0.1, this.spherical.phi - deltaY * 0.005))

      this.targetCamPos.setFromSpherical(this.spherical).add(this.currentLookAt)
    }

    this.previousMousePos = { x: event.clientX, y: event.clientY }
  }

  onPointerDown(event) {
    this.pointerDownPos = { x: event.clientX, y: event.clientY }
    this.pointerDownTime = Date.now()

    this.isDragging = true
    this.previousMousePos = { x: event.clientX, y: event.clientY }
    this.spherical.setFromVector3(this.camera.position.clone().sub(this.currentLookAt))
  }

  onPointerUp(event) {
    this.isDragging = false

    if (!this.pointerDownPos) return

    const dist = Math.hypot(event.clientX - this.pointerDownPos.x, event.clientY - this.pointerDownPos.y)
    const duration = Date.now() - this.pointerDownTime

    // Quick click (not dragging)
    if (dist < 5 && duration < 300) {
      if (this.hoveredObject && this.onSelectScene) {
        soundManager.playClick()
        this.onSelectScene(this.hoveredObject.userData.id)
      } else if (this.currentStage === 'scene') {
        // Click-to-Move navigation
        this.raycaster.setFromCamera(this.mouse, this.camera)
        const intersects = this.raycaster.intersectObjects(this.worldGroup.children, true)
        
        if (intersects.length > 0) {
          const hit = intersects[0]
          // Allow clicks on grass lawn, pathways, etc
          if (hit.point.y < 2.0) {
            this.avatarTargetPos = new THREE.Vector3(hit.point.x, 0.6, hit.point.z)
          }
        }
      }
    }
  }

  onPointerLeave() {
    this.isDragging = false
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(window.innerWidth, window.innerHeight)
  }

  // --- TICK: MASTER ANIMATION LOOP ---
  tick() {
    if (!this.isRunning) return
    requestAnimationFrame(() => this.tick())

    const time = Date.now() * 0.001

    // 1. Character Movement and Collision resolution
    this.updateAvatarPhysics()

    // 2. Update Glowing Footsteps trail
    this.updateTrailParticles()

    // 3. Update other players' smooth movements and animations
    this.updateOtherPlayersMovement()

    // 3. Camera Spring Lerp follow (Stabilized on Y=groundHeight to prevent vertical hopping jitter)
    if (this.currentStage === 'scene' && this.avatarGroup) {
      const groundHeight = this.getGroundHeight(this.avatarGroup.position.x, this.avatarGroup.position.z)
      this.targetLookAt.copy(this.avatarGroup.position)
      this.targetLookAt.y = groundHeight // Lock look-at height to ground level
      if (!this.isDragging) {
        const offset = new THREE.Vector3().setFromSpherical(this.spherical)
        const avatarGroundPos = this.avatarGroup.position.clone()
        avatarGroundPos.y = groundHeight
        this.targetCamPos.copy(avatarGroundPos).add(offset)
      }
    }

    this.camera.position.lerp(this.targetCamPos, 0.04)
    this.currentLookAt.lerp(this.targetLookAt, 0.04)
    this.camera.lookAt(this.currentLookAt)

    // 4. Smooth lighting adjustments
    this.scene.background.lerp(this.targetBgColor, 0.02)
    this.dirLight.color.lerp(this.targetDirColor, 0.02)
    this.ambientLight.color.lerp(this.targetAmbColor, 0.02)
    this.dirLight.intensity += (this.targetDirIntensity - this.dirLight.intensity) * 0.02
    this.ambientLight.intensity += (this.targetAmbIntensity - this.ambientLight.intensity) * 0.02

    // 5. Sway Trees, swing Lanterns, and pulse Carnival Lights
    this.swayingTrees.forEach((leavesGroup, index) => {
      const offset = index * 2.5
      leavesGroup.rotation.z = Math.sin(time * 1.4 + offset) * 0.04
      leavesGroup.rotation.x = Math.sin(time * 0.9 + offset) * 0.03
    })

    this.swingingLanterns.forEach((lantern, index) => {
      lantern.rotation.z = Math.sin(time * 1.8 + index) * 0.12
    })

    this.stringLights.forEach((bulb, index) => {
      const pulse = 1.0 + Math.sin(time * 3.5 + index * 1.5) * 0.6
      bulb.material.emissiveIntensity = pulse
    })

    // 6. Animate Clouds floating across sky
    this.clouds.forEach(cloud => {
      cloud.group.position.x += cloud.speed
      // Wrap around when drifting off screen
      if (cloud.group.position.x > cloud.startX + 60) {
        cloud.group.position.x = cloud.startX - 60
      }
      cloud.group.rotation.y = time * 0.04
    })

    // 7. Animate Fountain ripples and splash water drops
    if (this.rippleRings) {
      this.rippleRings.forEach(ring => {
        const scale = 1.0 + (Date.now() * 0.0012) % 4.0
        ring.scale.set(scale, scale, 1)
        ring.material.opacity = 0.55 * (1.0 - (scale - 1) / 4.0)
      })
    }

    // 8. Dynamic Environment Particles (Cherry falling / Fireflies wiggling)
    this.envParticles.forEach(p => {
      // fall down
      p.mesh.position.y -= p.speedY
      p.mesh.position.x += p.speedX + Math.sin(time * p.wobbleSpeed * 200 + p.wobbleOffset) * 0.02
      p.mesh.position.z += p.speedZ * 0.2

      p.mesh.rotation.set(time * 0.8, time * 0.5, time * 0.3)

      // recycle when hitting ground
      if (p.mesh.position.y < 0.4) {
        p.mesh.position.y = p.originalY + Math.random() * 5
        const angle = Math.random() * Math.PI * 2
        const radius = Math.random() * 65
        p.mesh.position.x = Math.cos(angle) * radius
        p.mesh.position.z = Math.sin(angle) * radius
      }
    })

    // 9. Animate Road Sign Indicators (Floating arrow)
    this.interactives.forEach(group => {
      if (group.userData.type === 'road-sign' && group.userData.arrow) {
        if (group.userData.id !== this.activeProximityScene) {
          group.userData.arrow.position.y = 6.0 + Math.sin(time * 3.5) * 0.18
        } else {
          group.userData.arrow.position.y = 6.0 + Math.sin(time * 7.0) * 0.35 // bob faster when near
        }
        group.userData.arrow.rotation.y = time * 2.5
      }
    })

    // 10. Raycasting / Hover selection animations
    this.raycaster.setFromCamera(this.mouse, this.camera)
    const intersects = this.raycaster.intersectObjects(this.worldGroup.children, true)

    let hitGroup = null
    if (intersects.length > 0) {
      let obj = intersects[0].object
      while (obj && obj !== this.worldGroup) {
        if (this.interactives.includes(obj)) {
          hitGroup = obj
          break
        }
        obj = obj.parent
      }
    }

    if (this.currentStage === 'entry' || this.currentStage === 'profile') {
      if (hitGroup && hitGroup.userData.id !== 'gate') {
        hitGroup = null
      }
    }

    if (hitGroup !== this.hoveredObject) {
      this.hoveredObject = hitGroup
      if (this.hoveredObject) {
        document.body.style.cursor = 'pointer'
      } else {
        document.body.style.cursor = 'default'
      }
    }

    // Animate smooth 3D scale swelling (Scale Lerping) for all interactive objects to prevent hover displacement jitter loop
    this.interactives.forEach(group => {
      const isHovered = (group === this.hoveredObject)
      const targetScale = isHovered ? 1.03 : 1.0
      
      // Smoothly lerp scale towards target
      group.scale.x += (targetScale - group.scale.x) * 0.15
      group.scale.y += (targetScale - group.scale.y) * 0.15
      group.scale.z += (targetScale - group.scale.z) * 0.15
    })

    // 11. Animate Avatar Crown
    if (this.avatarCrown) {
      this.avatarCrown.position.y = 2.85 + Math.sin(time * 3.0) * 0.05
    }

    // Render Frame
    this.renderer.render(this.scene, this.camera)
  }

  // --- MULTIPLAYER: SPAWN OTHER PLAYER'S PUPPET ---
  spawnOtherPlayer(userId, nickname, avatarColor, avatarHat) {
    if (this.otherPlayers[userId]) return

    const playerGroup = new THREE.Group()
    playerGroup.position.set(0, 0.6, 28) // Default starting pos
    playerGroup.userData = { id: userId, type: 'player', nickname: nickname }

    // 1. Body (colored clay cylinder)
    const bodyGeo = new THREE.CylinderGeometry(0.68, 0.85, 1.5, 16)
    const bodyMat = new THREE.MeshStandardMaterial({ 
      color: new THREE.Color(avatarColor), 
      roughness: 0.4,
      metalness: 0.05
    })
    const body = new THREE.Mesh(bodyGeo, bodyMat)
    body.position.y = 0.9
    body.castShadow = true
    body.receiveShadow = true
    playerGroup.add(body)

    // 2. Head (cream sphere)
    const headGeo = new THREE.SphereGeometry(0.6, 16, 16)
    const headMat = new THREE.MeshStandardMaterial({ 
      color: 0xfef08a, 
      roughness: 0.5 
    })
    const head = new THREE.Mesh(headGeo, headMat)
    head.position.y = 1.95
    head.castShadow = true
    playerGroup.add(head)

    // 3. Scarf (moss green)
    const scarfGeo = new THREE.CylinderGeometry(0.72, 0.72, 0.2, 16)
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0x7BAF6E, roughness: 0.7 })
    const scarf = new THREE.Mesh(scarfGeo, scarfMat)
    scarf.position.y = 1.5
    playerGroup.add(scarf)

    // 4. Backpack (brown leather)
    const packGeo = new THREE.BoxGeometry(0.5, 0.8, 0.8)
    const packMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 })
    const pack = new THREE.Mesh(packGeo, packMat)
    pack.position.set(-0.55, 0.9, 0)
    pack.castShadow = true
    playerGroup.add(pack)

    // 5. Hat
    const hatGroup = new THREE.Group()
    hatGroup.position.set(0, 2.5, 0)
    if (avatarHat === 'leaf') {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 6), new THREE.MeshStandardMaterial({ color: 0x14532d }))
      stem.position.y = 0.1; stem.rotation.z = 0.2
      hatGroup.add(stem)
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.15, 4), new THREE.MeshStandardMaterial({ color: 0x22c55e, flatShading: true }))
      leaf.position.set(0.12, 0.25, 0); leaf.rotation.z = -Math.PI / 3
      hatGroup.add(leaf)
    } else {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0x4338ca, flatShading: true }))
      cone.position.y = 0.6
      hatGroup.add(cone)
    }
    playerGroup.add(hatGroup)

    // 6. Legs (left and right)
    const legGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.6, 8)
    const legMat = new THREE.MeshStandardMaterial({ color: 0x2e1f0f, roughness: 0.8 })
    
    const leftLeg = new THREE.Mesh(legGeo, legMat)
    leftLeg.position.set(0.3, 0.18, 0)
    leftLeg.castShadow = true
    playerGroup.add(leftLeg)

    const rightLeg = new THREE.Mesh(legGeo, legMat)
    rightLeg.position.set(-0.3, 0.18, 0)
    rightLeg.castShadow = true
    playerGroup.add(rightLeg)

    // 7. Floating Nickname Sprite Billboard (Sky-style)
    const nicknameSprite = this.createNicknameSprite(nickname)
    nicknameSprite.position.set(0, 3.4, 0)
    playerGroup.add(nicknameSprite)

    // 8. Faux shadow
    const shadowGeo = new THREE.RingGeometry(0.01, 1.0, 32)
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x1c1917, opacity: 0.35, transparent: true, side: THREE.DoubleSide })
    const baseShadow = new THREE.Mesh(shadowGeo, shadowMat)
    baseShadow.rotation.x = Math.PI / 2
    baseShadow.position.y = -0.08
    playerGroup.add(baseShadow)

    // Add to scene & interactives (so users can click on them!)
    this.scene.add(playerGroup)
    this.interactives.push(playerGroup)

    // Store state for smooth lerping
    this.otherPlayers[userId] = {
      group: playerGroup,
      leftLeg: leftLeg,
      rightLeg: rightLeg,
      targetPos: new THREE.Vector3(0, 0.6, 28),
      targetRotY: Math.PI,
      isMoving: false,
      lastUpdate: Date.now()
    }
  }

  // Create text sprite billboard for nickname display
  createNicknameSprite(nickname) {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 64
    const ctx = canvas.getContext('2d')
    
    // Draw rounded container box
    ctx.fillStyle = 'rgba(46, 31, 15, 0.75)'
    ctx.beginPath()
    ctx.roundRect(10, 10, 236, 44, 22)
    ctx.fill()

    // White typography text
    ctx.fillStyle = '#fffdf8'
    ctx.font = 'bold 22px Noto Sans TC, Segoe UI, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(nickname, 128, 32)

    const texture = new THREE.CanvasTexture(canvas)
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true })
    const sprite = new THREE.Sprite(material)
    sprite.scale.set(4.5, 1.1, 1)
    return sprite
  }

  // --- MULTIPLAYER: UPDATE OTHER PLAYER'S COORDINATES (Lerping) ---
  updateOtherPlayerPosition(userId, x, z, rotY) {
    const player = this.otherPlayers[userId]
    if (!player) return

    player.targetPos.set(x, 0.6, z)
    player.targetRotY = rotY
    player.isMoving = true
    player.lastUpdate = Date.now()
  }

  // --- MULTIPLAYER: REMOVE OTHER PLAYER (Disconnect) ---
  removeOtherPlayer(userId) {
    const player = this.otherPlayers[userId]
    if (!player) return

    // Remove from scene and interactive raycast lists
    this.scene.remove(player.group)
    const index = this.interactives.indexOf(player.group)
    if (index !== -1) {
      this.interactives.splice(index, 1)
    }

    // Deep resource cleanup
    player.group.traverse(child => {
      if (child.geometry) child.geometry.dispose()
      if (child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach(m => m.dispose())
        } else {
          child.material.dispose()
        }
      }
    })

    delete this.otherPlayers[userId]
  }

  // Animate movements (Lerp) and leg swinging for other players
  updateOtherPlayersMovement() {
    const time = Date.now() * 0.016
    const dt = 0.1 // lerp factor

    Object.keys(this.otherPlayers).forEach(userId => {
      const player = this.otherPlayers[userId]
      const group = player.group

      const groundHeight = this.getGroundHeight(player.targetPos.x, player.targetPos.z)
      player.targetPos.y = groundHeight

      // Lerp position
      const distance = group.position.distanceTo(player.targetPos)
      if (distance > 0.05) {
        group.position.lerp(player.targetPos, dt)
        
        // Bouncing height
        group.position.y = groundHeight + Math.abs(Math.sin(time)) * 0.62

        // Swing legs
        player.leftLeg.rotation.x = Math.sin(time) * 0.68
        player.rightLeg.rotation.x = -Math.sin(time) * 0.68

        // Body tilt
        group.children[0].rotation.z = Math.sin(time) * 0.08
        group.children[0].rotation.x = 0.08
      } else {
        // Standing still pose
        group.position.y += (groundHeight - group.position.y) * 0.15
        player.leftLeg.rotation.x += (0 - player.leftLeg.rotation.x) * 0.15
        player.rightLeg.rotation.x += (0 - player.rightLeg.rotation.x) * 0.15
        group.children[0].rotation.set(0, 0, 0)
        player.isMoving = false
      }

      // Smoothly lerp rotation angles
      let diff = player.targetRotY - group.rotation.y
      while (diff < -Math.PI) diff += Math.PI * 2
      while (diff > Math.PI) diff -= Math.PI * 2
      group.rotation.y += diff * 0.2
    })
  }

  dispose() {
    this.isRunning = false
    window.removeEventListener('resize', this.onResize)
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    
    // Dispose resources to prevent GPU memory leaks
    this.physicsProps.forEach(prop => {
      this.scene.remove(prop.mesh)
      prop.mesh.geometry.dispose()
      prop.mesh.material.dispose()
    })
    
    this.renderer.dispose()
  }
}
