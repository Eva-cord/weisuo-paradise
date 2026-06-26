import { characterDialogues } from './mockDialogueData';

export const interestOptions = ['運動', '音樂', '咖啡', '閱讀', '電影', '旅行', '攝影', '聊天']

export const scenes = [
  {
    id: 'cafe',
    order: 1,
    name: '玻璃咖啡角',
    mood: '午後日照灑進來，適合慢慢開場',
    description:
      '靠窗的咖啡角有一種介於熱鬧與安靜之間的節奏，適合從日常習慣、氣味記憶和舒服的相處方式開始聊。',
    tags: ['咖啡', '電影', '攝影'],
    prompts: {
      咖啡: ['如果今天這裡只能點一杯飲料陪你待到傍晚，你第一個想到的是什麼？'],
      電影: ['這個場景很像青春片的一幕，你覺得會是哪一種故事的開頭？'],
      攝影: ['如果你要把這個角落拍成一張代表校園的照片，你會抓什麼畫面？'],
      聊天: ['你比較喜歡聊天一下就熱起來，還是那種慢慢熟的節奏？'],
    },
  },
  {
    id: 'library',
    order: 2,
    name: '圖書館窗廊',
    mood: '安靜、專注，但不會太有距離',
    description:
      '陽光斜斜落進書架之間，像是替對話留出一段剛剛好的空白，適合聊想法、習慣與內在節奏。',
    tags: ['閱讀', '聊天', '電影'],
    prompts: {
      閱讀: ['有沒有哪本書是你看完之後，會在不同時期反覆想起來的？'],
      聊天: ['你通常是先觀察氣氛的人，還是會主動把對話帶起來的人？'],
      電影: ['你比較喜歡節奏很快的電影，還是那種情緒慢慢堆疊的？'],
      咖啡: ['如果要在圖書館待一整個下午，你會需要一點咖啡因嗎？'],
    },
  },
  {
    id: 'track',
    order: 3,
    name: '暮色跑道',
    mood: '空氣乾淨，節奏感很鮮明',
    description:
      '傍晚的跑道讓人想動起來，也很容易聊到那些讓生活重新開機的事情，像運動、旅行或轉換心情的方法。',
    tags: ['運動', '旅行', '攝影'],
    prompts: {
      運動: ['你是固定訓練派，還是靠心情和天氣決定今天要不要動一動？'],
      旅行: ['如果現在可以直接離開校園一晚，你會想往海邊、山上還是城市角落跑？'],
      攝影: ['你會想拍傍晚的天空，還是拍人在跑道上移動的那種瞬間感？'],
      聊天: ['最近有沒有哪件事情讓你明顯感覺自己狀態變好了？'],
    },
  },
  {
    id: 'courtyard',
    order: 4,
    name: '風庭草坡',
    mood: '開放、自然，適合聊真實生活',
    description:
      '風吹過草坡和階梯座位，場景不強迫人正襟危坐，反而更適合聊最近的情緒、朋友、社團和生活片段。',
    tags: ['旅行', '聊天', '閱讀'],
    prompts: {
      旅行: ['你旅行時會把行程排很滿，還是故意留很多讓意外發生的空白？'],
      聊天: ['如果用一句話形容你最近的日常氛圍，你會怎麼說？'],
      閱讀: ['你會把喜歡的句子存下來嗎？還是比較偏向當下感受到就好？'],
      運動: ['心情亂的時候，你通常會選擇走一走、動一動，還是找人說話？'],
    },
  },
  {
    id: 'music-room',
    order: 5,
    name: '練團教室',
    mood: '感性、有回聲，適合聊品味與情緒',
    description:
      '音樂會把人的情緒放大，也讓細節更容易被看見，很適合從歌曲、舞台和記憶中的聲音開始靠近。',
    tags: ['音樂', '聊天', '電影'],
    prompts: {
      音樂: ['你最近有沒有一首歌是只要前奏一下，就會立刻把你拉進某個情緒裡？'],
      聊天: ['你通常會先注意一個人的談吐，還是先被對方的氣場吸引？'],
      電影: ['如果你的大學生活要配一首片尾曲，你覺得會是什麼氣質？'],
      閱讀: ['你比較容易被旋律打動，還是被文字和句子慢慢影響？'],
    },
  },
]

export const sceneOrder = scenes.map((scene) => scene.id)
export const sceneById = Object.fromEntries(scenes.map((scene) => [scene.id, scene]))

function createDialogueTree(userId) {
  const turns = characterDialogues[userId] || characterDialogues['m1'];
  const maxLevels = turns.length;

  function buildLevel(levelIndex) {
    if (levelIndex >= maxLevels) {
      return [
        { id: `${userId}-end`, label: '（結束對話）', tone: '收尾', reply: '「今天跟你聊得很開心，下次見囉！」' }
      ];
    }

    const currentTurn = turns[levelIndex];
    const nextOptions = buildLevel(levelIndex + 1);

    // Provide two distinct dialogue options based on the turn, plus a custom one.
    // For simplicity, we use the specific label as option 1, and a generic alternative as option 2.
    return [
      {
        id: `${userId}-opt-${levelIndex}-1`,
        label: currentTurn.label,
        tone: currentTurn.tone,
        reply: currentTurn.reply,
        nextOptions: nextOptions,
      },
      {
        id: `${userId}-opt-${levelIndex}-2`,
        label: '「哈哈，不說這個了，你最近有去哪裡玩嗎？」',
        tone: '轉移焦點',
        reply: '「最近喔...我想想喔...」',
        nextOptions: nextOptions,
      },
      {
        id: `${userId}-custom-${levelIndex}`,
        label: '自訂回覆',
        tone: '自由輸入',
        type: 'custom',
        nextOptions: nextOptions,
      }
    ];
  }

  return {
    opening: buildLevel(0),
    followup: [{ id: `${userId}-custom-follow`, label: '自訂回覆', tone: '自由輸入', type: 'custom' }]
  };
}

export const mockUsers = [
  {
    id: 'm1',
    nickname: '許亞暄',
    displayName: 'Mia',
    gender: '女',
    age: 21,
    zodiac: '雙子座',
    birthday: '6月10日',
    profileTag: '玻璃咖啡角角色一',
    bio: '「嗨！我剛點了燕麥奶拿鐵，這光線超讚，必須先讓手機吃！」她是那種會把生活過得很有社群感的人。',
    personality: '網感十足的社牛，重度手機依賴者，喜歡熱鬧跟嚐鮮。',
    relationshipStyle: '喜歡有新鮮感、會接梗、也願意陪她一起衝新店的人。',
    firstImpression: '亮眼、活潑、很快就能把氣氛炒熱',
    traits: ['外向', '愛分享', '跟流行很近'],
    interests: ['跑咖拍 IG Reels', '追 Netflix 歐美實境秀', '研究拿鐵拉花'],
    tags: ['咖啡', '電影', '攝影'],
    scenes: ['cafe'],
    preferredScene: 'cafe',
    chemistry: 14,
    chatStyle: '節奏快、反應快，喜歡丟話題也喜歡被接住',
    dialogueTree: createDialogueTree('m1'),
  },
  {
    id: 'm2',
    nickname: '鄭皓宇',
    displayName: 'Kyle',
    gender: '男',
    age: 24,
    zodiac: '魔羯座',
    birthday: '1月5日',
    profileTag: '玻璃咖啡角角色二',
    bio: '「我來咖啡廳通常是為了剪片，順便測試新買的相機鏡頭。」對他來說，咖啡更像是高效率模式的啟動鍵。',
    personality: '實用主義的直男，3C 設備控，講話直接但熱心解決問題。',
    relationshipStyle: '欣賞有效率、不拐彎抹角、能一起聊設備和作品的人。',
    firstImpression: '務實、直接、像隨身帶著解法的人',
    traits: ['理工腦', '直接', '問題解決型'],
    interests: ['攝影器材評測', '看科幻動作片', '靠濃縮咖啡續命'],
    tags: ['攝影', '電影', '咖啡'],
    scenes: ['cafe'],
    preferredScene: 'cafe',
    chemistry: 12,
    chatStyle: '會快速抓重點，喜歡有內容的對話',
    dialogueTree: createDialogueTree('m2'),
  },
  {
    id: 'm3',
    nickname: '吳品妍',
    displayName: 'Penny',
    gender: '女',
    age: 22,
    zodiac: '處女座',
    birthday: '9月2日',
    profileTag: '圖書館窗廊角色一',
    bio: '「我通常會在這裡待滿四個小時，把待辦事項清空。」她對時間和效率非常有感。',
    personality: '目標導向的效率控，有點捲，討厭浪費時間。',
    relationshipStyle: '希望對方腦袋清楚、聊天有內容，最好也有自己的目標感。',
    firstImpression: '俐落、清楚、很知道自己要什麼',
    traits: ['高效率', '理性', '目標明確'],
    interests: ['看投資理財與生產力書籍', '聽商業 Podcast', '看懸疑燒腦片'],
    tags: ['閱讀', '聊天', '電影'],
    scenes: ['library'],
    preferredScene: 'library',
    chemistry: 15,
    chatStyle: '說話很乾淨俐落，但會尊重有想法的人',
    dialogueTree: createDialogueTree('m3'),
  },
  {
    id: 'm4',
    nickname: '林柏宏',
    displayName: 'Leo',
    gender: '男',
    age: 20,
    zodiac: '水瓶座',
    birthday: '2月14日',
    profileTag: '圖書館窗廊角色二',
    bio: '「圖書館冷氣很強，超適合窩著看新出的漫畫單行本。」他安靜，但其實超會吐槽。',
    personality: '隨和好相處的二次元愛好者，腦洞很大，自帶吐槽技能。',
    relationshipStyle: '喜歡不用太拘束、能一起講宅梗和垃圾話的人。',
    firstImpression: '安靜宅感，但熟了會很有趣',
    traits: ['好相處', '有梗', '二次元腦洞'],
    interests: ['看輕小說與漫畫', '看動漫劇場版', '在 Discord 語音群跟網友打屁'],
    tags: ['閱讀', '聊天', '電影'],
    scenes: ['library'],
    preferredScene: 'library',
    chemistry: 11,
    chatStyle: '前期慢熱，接上宅圈話題後會突然很順',
    dialogueTree: createDialogueTree('m4'),
  },
  {
    id: 'm5',
    nickname: '蔡宜蓁',
    displayName: 'Jenny',
    gender: '女',
    age: 23,
    zodiac: '牡羊座',
    birthday: '4月15日',
    profileTag: '暮色跑道角色一',
    bio: '「剛喝完乳清，準備來跑個 5K 爆汗一下！」她給人的感覺很乾淨俐落，幾乎不內耗。',
    personality: '直來直往的健身辣妹，行動力極強，拒絕精神內耗。',
    relationshipStyle: '喜歡乾脆、有行動力、能一起動起來的人。',
    firstImpression: '有衝勁、很亮、帶著戶外感',
    traits: ['行動派', '直球', '能量高'],
    interests: ['重訓與有氧', '拍運動 OOTD', '揪團去海島自由行'],
    tags: ['運動', '旅行', '攝影'],
    scenes: ['track'],
    preferredScene: 'track',
    chemistry: 17,
    chatStyle: '很直率，聊得來就會馬上熱起來',
    dialogueTree: createDialogueTree('m5'),
  },
  {
    id: 'm6',
    nickname: '高偉哲',
    displayName: 'Max',
    gender: '男',
    age: 21,
    zodiac: '射手座',
    birthday: '11月28日',
    profileTag: '暮色跑道角色二',
    bio: '「比起正規跑步，我比較常在這裡練滑板招式。」他像是活在自己節奏裡的人，但故事很多。',
    personality: '超 Chill 的街頭系 Boy，永遠戴著耳機，活在自己的節奏裡。',
    relationshipStyle: '喜歡不被綁住、能一起冒險、也能接受臨時改計畫的人。',
    firstImpression: '鬆弛、街頭感、很有自己的風格',
    traits: ['Chill', '自由派', '故事感強'],
    interests: ['玩滑板', '拍底片街拍', '沒有計畫的窮遊'],
    tags: ['運動', '旅行', '攝影'],
    scenes: ['track'],
    preferredScene: 'track',
    chemistry: 13,
    chatStyle: '會先用鬆鬆的口氣試探你，熟了之後很會聊',
    dialogueTree: createDialogueTree('m6'),
  },
  {
    id: 'm7',
    nickname: '郭亭萱',
    displayName: 'Ting',
    gender: '女',
    age: 20,
    zodiac: '天秤座',
    birthday: '10月18日',
    profileTag: '風庭草坡角色一',
    bio: '「草地配外送鹹酥雞才是真理！」她很像資訊流中心，總是知道最新八卦和最新踩點。',
    personality: '社交圈裡的八卦轉運站，愛吃愛分享，沒有什麼包袱。',
    relationshipStyle: '喜歡能一起嘴、一起吃、一起去新地方的人。',
    firstImpression: '熱鬧、親切、像朋友局裡最會帶氣氛的那個人',
    traits: ['外放', '好聊', '資訊量大'],
    interests: ['狂刷 Threads', '揪團踩點美食旅行', '看網路連載漫'],
    tags: ['旅行', '聊天', '閱讀'],
    scenes: ['courtyard'],
    preferredScene: 'courtyard',
    chemistry: 12,
    chatStyle: '話題很多，丟球速度快，氣氛感很強',
    dialogueTree: createDialogueTree('m7'),
  },
  {
    id: 'm8',
    nickname: '陳冠宇',
    displayName: 'Ian',
    gender: '男',
    age: 24,
    zodiac: '金牛座',
    birthday: '5月6日',
    profileTag: '風庭草坡角色二',
    bio: '「我最近在研究怎麼用自動化工具搞點副業賺外快。」他講話很務實，但腦袋轉得很快。',
    personality: '務實的斜槓青年，喜歡研究工具自動化解決問題，聊到賺錢就精神百倍。',
    relationshipStyle: '喜歡有腦、有規劃，也願意把想法落地的人。',
    firstImpression: '成熟務實，像隨時在跑下一個專案',
    traits: ['實際', '腦袋快', '工具控'],
    interests: ['研究軟體工具與 AI', '規劃高 CP 值旅遊', '看科技趨勢文章'],
    tags: ['旅行', '聊天', '閱讀'],
    scenes: ['courtyard'],
    preferredScene: 'courtyard',
    chemistry: 14,
    chatStyle: '喜歡把抽象話題講成能落地的東西',
    dialogueTree: createDialogueTree('m8'),
  },
  {
    id: 'm9',
    nickname: '楊心彤',
    displayName: 'Cindy',
    gender: '女',
    age: 19,
    zodiac: '獅子座',
    birthday: '8月8日',
    profileTag: '練團教室角色一',
    bio: '「這間教室的音響超讚，放我家本命的歌聽起來超爽！」她的情緒很真，喜歡就會全力投入。',
    personality: '追星狂熱份子，情緒寫在臉上，對喜歡的事物充滿保護慾。',
    relationshipStyle: '喜歡一起瘋、一起激動、能理解她熱愛事物的人。',
    firstImpression: '亮眼、情緒飽滿、很有感染力',
    traits: ['熱情', '投入型', '表達直接'],
    interests: ['練 K-pop 翻跳舞蹈', '看偶像演唱會電影', '買周邊跟專輯'],
    tags: ['音樂', '聊天', '電影'],
    scenes: ['music-room'],
    preferredScene: 'music-room',
    chemistry: 16,
    chatStyle: '情緒濃度高，只要你懂她的熱愛就會超好聊',
    dialogueTree: createDialogueTree('m9'),
  },
  {
    id: 'm10',
    nickname: '黃子軒',
    displayName: 'Zack',
    gender: '男',
    age: 22,
    zodiac: '巨蟹座',
    birthday: '7月12日',
    profileTag: '練團教室角色二',
    bio: '「我其實不太會彈真的樂器，都在用電腦編曲。」他偏內向，但熟起來會很有梗。',
    personality: '現實微社恐的網路迷因仔，悶騷，幽默感稍微有點地獄。',
    relationshipStyle: '喜歡不用太正經、能一起玩梗、也不會逼他硬聊的人。',
    firstImpression: '低調、悶騷、笑點偏網路圈',
    traits: ['迷因感', '悶騷', '宅系幽默'],
    interests: ['用電腦軟體做 Beat', '看 YouTube 荒謬搞笑片', '傳梗圖'],
    tags: ['音樂', '聊天', '電影'],
    scenes: ['music-room'],
    preferredScene: 'music-room',
    chemistry: 13,
    chatStyle: '先觀察你，再用梗試探你能不能接住',
    dialogueTree: createDialogueTree('m10'),
  },
]

export const chatReplyScripts = {
  運動: [
    '我其實不追求一定要多厲害，但很喜歡身體動過之後，心也跟著變清楚的感覺。',
    '如果有人能一起動一動，通常熟起來的速度會比坐著聊天還快。',
    '我覺得運動有趣的地方是，它會把一個人的節奏和個性都露出來。',
  ],
  音樂: [
    '有些歌不是因為旋律最強，而是它剛好陪過你某段生活，所以就忘不掉。',
    '如果對方也能被同樣的聲音打中，那種共鳴會很快。',
    '我滿喜歡透過歌單認識一個人，因為那通常比自我介紹還誠實。',
  ],
  咖啡: [
    '我喜歡咖啡店不是因為一定要喝咖啡，而是那裡的節奏剛好適合把人放慢。',
    '有時候只是找個地方坐一下，很多想法就會自己浮出來。',
    '如果有人能一起安靜待著，也不會讓我覺得尷尬，那就很加分。',
  ],
  閱讀: [
    '我喜歡那些讀完不會立刻熱鬧，但會在生活裡慢慢發酵的內容。',
    '有些句子就是會在你剛好需要的時候又回來找你。',
    '如果有人願意跟我聊自己被哪段話打到，我通常會想再多認識一點。',
  ],
  電影: [
    '我很在意電影裡那些沒被講破的情緒，常常反而是那種留白最讓人記住。',
    '一起聊電影很好玩，因為兩個人常常會注意到完全不一樣的細節。',
    '有時候我喜歡一部片，不是因為劇情，而是因為它剛好把某種心情拍出來了。',
  ],
  旅行: [
    '我喜歡旅行裡那些沒有安排卻剛好發生的事，通常最後記最久的也是那些。',
    '比起景點本身，我更會記得一起走的人和當下的節奏。',
    '如果能和一個步調合的人去旅行，很多平凡的路都會變得很好看。',
  ],
  攝影: [
    '我喜歡拍的不是完美畫面，而是那種再晚一秒就不見的瞬間感。',
    '很多照片好看，不一定是因為技術，反而是因為那個時候你剛好有感覺。',
    '如果對方也會注意光線、角度和氣氛，我通常會很想繼續聊。',
  ],
  聊天: [
    '我喜歡的聊天不是一直丟問題，而是兩個人慢慢把節奏調到同一條線上。',
    '有些人講很多話卻還是進不去，有些人只回幾句卻會讓你記很久。',
    '如果對話可以自然接住彼此，後面很多東西就會自己打開。',
  ],
}

export function getKeywordCustomReply(matchInfo, input) {
  const text = input.toLowerCase();

  const keywords = {
    food: ['吃', '餐廳', '美食', '喝', '咖啡', '餓', '好料', '晚餐', '午餐', '宵夜'],
    hobby: ['喜歡', '興趣', '玩', '看', '電影', '音樂', '遊戲', '劇', '聽'],
    travel: ['旅行', '去哪', '出國', '海', '山', '風景', '玩', '放假', '走走'],
    compliment: ['好看', '可愛', '帥', '有趣', '酷', '厲害', '美', '懂'],
    question: ['你呢', '覺得', '嗎', '什麼', '怎麼', '哪裡', '誰']
  };

  const getCategory = () => {
    for (const [cat, words] of Object.entries(keywords)) {
      if (words.some(w => text.includes(w))) return cat;
    }
    return 'default';
  };

  const category = getCategory();

  const replies = {
    social: {
      food: '「講到吃我就精神來了！你有推薦的名單嗎？我超愛踩點！」',
      hobby: '「真的假的！我也滿喜歡的耶，感覺我們有很多可以聊！」',
      travel: '「我超想出去玩的！只要有朋友揪，我通常都會說走就走。」',
      compliment: '「哈哈謝謝啦！你這樣講我會不好意思啦～但很開心！」',
      question: '「嗯...我覺得看感覺吧！你覺得呢？我很好奇你的想法。」',
      default: '「哈哈原來如此！我覺得這個回答很有你的風格耶！」'
    },
    practical: {
      food: '「我對吃比較講求效率，但如果是評價很好的店，我也願意試試。」',
      hobby: '「我通常會花時間在能讓我成長或放鬆的事情上。你呢？」',
      travel: '「旅行的話，我喜歡事先規劃好行程，把想去的地方都安排好。」',
      compliment: '「謝謝你的肯定。其實我只是把該做的事情做好而已。」',
      question: '「這個問題滿具體的，我覺得可以從幾個不同的面向來看...」',
      default: '「了解。這個觀點滿有意思的，我們可以再多討論一下。」'
    },
    sporty: {
      food: '「運動完就是要大吃一頓啊！蛋白質補充起來！」',
      hobby: '「只要能動起來我都喜歡！比起待在室內，我更愛往外跑。」',
      travel: '「去哪都好，只要能接觸大自然或是有好玩的活動就行！」',
      compliment: '「哈哈謝啦！這都是平時鍛鍊的結果，你要不要也一起加入？」',
      question: '「我覺得不用想太多啦，直接去做就知道答案了！」',
      default: '「酷耶！感覺你也是個行動派，這個切角我喜歡。」'
    },
    witty: {
      food: '「只要不是地獄料理，我都可以接受。你是美食雷達嗎？」',
      hobby: '「看來我們在同一個網速上，你的興趣滿有梗的。」',
      travel: '「我都行啊，只要不用走太多路，或是讓我遇到奇怪的人就好。」',
      compliment: '「哎喲，很會說話嘛！是不是平常很常用這招？」',
      question: '「這問題水很深喔...你確定要聽我的標準答案嗎？」',
      default: '「笑死，你這個回答真的很有事，但我不討厭。」'
    }
  };

  let style = 'social';
  const traits = matchInfo.personality + matchInfo.traits.join('');
  if (traits.includes('實用') || traits.includes('務實') || traits.includes('效率')) style = 'practical';
  else if (traits.includes('運動') || traits.includes('行動') || traits.includes('健身')) style = 'sporty';
  else if (traits.includes('幽默') || traits.includes('迷因') || traits.includes('二次元') || traits.includes('吐槽')) style = 'witty';

  const baseReply = replies[style][category];
  return `${matchInfo.nickname} 回覆：「${input.slice(0, 10)}${input.length > 10 ? '...' : ''}」 -> ${baseReply}`;
}
