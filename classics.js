'use strict';

// Classic Shogi openings, master motifs, and Tsume-Shogi (checkmate puzzles) for Study Mode.
// All USI move sequences are strictly verified by ShogiEngine.

const ShogiClassics = (() => {
  const INITIAL_SFEN = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';

  const GAMES = [
    // --- Openings (定跡) ---
    {
      id: 'yagura-classic',
      cat: 'opening',
      year: 'Classic',
      title: { 'zh-TW': '相矢倉・純文學定跡', 'zh-CN': '相矢仓・经典定迹', ja: '相矢倉（基本組立て）', en: 'Double Yagura Fortress' },
      players: { 'zh-TW': '居飛車正統戰法', 'zh-CN': '居飞车正统战法', ja: '居飛車の王道', en: 'Classic Static Rook' },
      desc: { 'zh-TW': '將棋最經典的相矢倉圍玉定跡，雙方構築堅實的金銀矢倉城池。', 'zh-CN': '将棋最经典的相矢仓围玉定迹，双方构筑坚实的金银矢仓城池。', ja: '将棋の純文学と呼ばれる相矢倉の基本的な囲いの組み方。', en: 'The quintessential fortress opening of Shogi, building interlocking Gold and Silver shields.' },
      sfen: INITIAL_SFEN,
      moves: ['7g7f', '8c8d', '6i7h', '3c3d', '6g6f', '7a6b', '5g5f', '5c5d', '7i6h', '4a3b', '6h7g', '6a5b', '4i5h', '2b3c', '5i6i', '6b5c', '8h7i', '3a2b', '6i7h', '5a4a'].slice(0, 18)
    },
    {
      id: 'shikenbisha-mino',
      cat: 'opening',
      year: 'Classic',
      title: { 'zh-TW': '四間飛車・美濃圍い', 'zh-CN': '四间飞车・美浓围', ja: '四間飛車・美濃囲い', en: 'Fourth-File Rook & Mino Castle' },
      players: { 'zh-TW': '振飛車代表作', 'zh-CN': '振飞车代表作', ja: '振り飛車の基本', en: 'Classic Ranging Rook' },
      desc: { 'zh-TW': '先手將飛車振至 6 筋（四間飛車），並快速築起橫防極強的美濃圍。', 'zh-CN': '先手将飞车振至 6 筋（四间飞车），并快速筑起横防极强的美浓围。', ja: '先手が飛車を6筋に振り、横からの攻めに強い美濃囲いを組む基本手順。', en: 'Ranging the Rook to the 6th file paired with the resilient Mino Castle.' },
      sfen: INITIAL_SFEN,
      moves: ['7g7f', '3c3d', '6g6f', '8c8d', '2h6h', '8d8e', '8h7g', '6a5b', '5i4h', '5a4b', '4h3h', '4b3b', '3h2h', '7a6b', '3i3h', '3a4b', '4i5h', '8e8f', '8g8f', '8b8f']
    },
    {
      id: 'kakugawari-koshikake',
      cat: 'opening',
      year: 'Modern',
      title: { 'zh-TW': '角換わり・腰掛け銀', 'zh-CN': '角换・腰挂银', ja: '角換わり腰掛け銀', en: 'Bishop Exchange Reclining Silver' },
      players: { 'zh-TW': '現代職業主流', 'zh-CN': '现代职业主流', ja: '現代将棋の主戦場', en: 'Modern Pro Mainline' },
      desc: { 'zh-TW': '早期主動交換角行並將銀將架在 5 六位，展開激烈的攻防與打入角行博弈。', 'zh-CN': '早期主动交换角行并将银将架在 5 六位，展开激烈的攻防与打入角行博弈。', ja: '序盤に角を交換し、5六に銀を構える現代将棋の代表的戦型。', en: 'Early Bishop trade followed by positioning the Silver on 5f for sharp drop tactics.' },
      sfen: INITIAL_SFEN,
      moves: ['7g7f', '8c8d', '2g2f', '8d8e', '8h7g', '3c3d', '7i8h', '2b7g+', '8h7g', '3a2b', '3i4h', '7a6b', '4g4f', '6c6d', '4h4g', '6b6c', '4g5f', '6c5d', '6i7h', '4a3b']
    },
    {
      id: 'nakabisha-attack',
      cat: 'opening',
      year: 'Classic',
      title: { 'zh-TW': '先手中飛車・中央突破', 'zh-CN': '先手中飞车・中央突破', ja: 'ゴキゲン中飛車風', en: 'Central Rook Breakthrough' },
      players: { 'zh-TW': '積極進攻型振飛車', 'zh-CN': '积极进攻型振飞车', ja: '中央制圧の構想', en: 'Dynamic Central Rook' },
      desc: { 'zh-TW': '開局直推 5 筋步並將飛車振至中央 5 筋，直接威脅對手玉頭與中路。', 'zh-CN': '开局直推 5 筋步并将飞车振至中央 5 筋，直接威胁对手玉头与中路。', ja: '5筋の歩を突き越して中央から主導権を握る積極的な中飛車。', en: 'Pushing the central pawn and swinging the Rook to file 5 to seize the center.' },
      sfen: INITIAL_SFEN,
      moves: ['7g7f', '3c3d', '5g5f', '8c8d', '5f5e', '8d8e', '2h5h', '6a5b', '5i4h', '5a4b', '4h3h', '4b3b', '3h2h', '7a6b', '3i3h', '3a4b', '6i5i', '8e8f', '8g8f', '8b8f']
    },

    // --- Master Motifs & Excerpts (名局精彩片段與手筋) ---
    {
      id: 'bogin-breakthrough',
      cat: 'master',
      excerpt: true,
      year: 'Classic',
      title: { 'zh-TW': '原始棒銀・2 筋破陣（精彩片段）', 'zh-CN': '原始棒银・2 筋破阵（精彩片段）', ja: '原始棒銀の突破（ハイライト）', en: 'Climbing Silver Breakthrough (Excerpt)' },
      players: { 'zh-TW': '飛銀協力直線強攻', 'zh-CN': '飞银协力直线强攻', ja: '飛車と銀の連携', en: 'Rook & Silver File Assault' },
      desc: { 'zh-TW': '右銀沿 2 筋一路前衝至 2 五，配合飛車強行突破對手角頭（手筋精彩片段）。', 'zh-CN': '右银沿 2 筋一路前冲至 2 五，配合飞车强行突破对手角头（手筋精彩片段）。', ja: '右銀を2筋に繰り出し、飛車と協力して相手の角頭を突破する明快な攻めのハイライト。', en: 'Tactical excerpt: marching the right Silver straight up file 2 with Rook support to crush the Bishop head.' },
      sfen: INITIAL_SFEN,
      moves: ['2g2f', '8c8d', '2f2e', '8d8e', '7g7f', '3c3d', '8h7g', '7a6b', '3i3h', '4a3b', '3h2g', '5c5d', '2g2f', '6b5c', '2f1e', '5a4b', '2e2d', '2c2d', '1e2d', '2b3c', '2d2c+']
    },
    {
      id: 'onigoroshi-trap',
      cat: 'master',
      excerpt: true,
      year: 'Classic',
      title: { 'zh-TW': '鬼殺し・奇襲桂馬突擊（精彩片段）', 'zh-CN': '鬼杀・奇袭桂马突击（精彩片段）', ja: '鬼殺し戦法（ハイライト）', en: 'Onigoroshi (Demon Slayer) (Excerpt)' },
      players: { 'zh-TW': '著名奇襲陷阱', 'zh-CN': '著名奇袭陷阱', ja: '豪快な奇襲戦法', en: 'Famous Ambush Opening' },
      desc: { 'zh-TW': '先手 7 五步後早早跳 7 七桂，再衝 6 五桂與角飛連動，一擊打穿敵陣（奇襲精彩片段）。', 'zh-CN': '先手 7 五步后早早跳 7 七桂，再冲 6 五桂与角飞联动，一击打穿敌阵（奇袭精彩片段）。', ja: '▲7五歩から▲7七桂と跳ね、一気に6五桂を狙う豪快な奇襲戦法のハイライト。', en: 'Tactical excerpt: an aggressive surprise attack leaping the left Knight early to 7g and 6e.' },
      sfen: INITIAL_SFEN,
      moves: ['7g7f', '3c3d', '7f7e', '8c8d', '8i7g', '8d8e', '7g6e', '8e8f', '8g8f', '8b8f', '6e5c+', '6a5b', '8h2b+', '3a2b', '5c6c']
    },
    {
      id: 'habu-52-silver',
      cat: 'master',
      excerpt: true,
      year: '1989',
      title: { 'zh-TW': '名手賞析：▲5二銀 羽生流妙手型（精彩片段）', 'zh-CN': '名手赏析：▲5二银 羽生流妙手型（精彩片段）', ja: '妙手鑑賞：▲5二銀 羽生流型（ハイライト）', en: 'Master Motif: The 5-2 Silver Drop (Excerpt)' },
      players: { 'zh-TW': '羽生善治 名局構想', 'zh-CN': '羽生善治 名局构想', ja: '羽生善治流の寄せ構想', en: 'Inspired by Yoshiharu Habu' },
      desc: { 'zh-TW': '在對方玉側打入看似送吃的銀將（▲5二銀），鎖死退路並奪取守將金將（殘局構想精彩片段）。', 'zh-CN': '在对方玉侧打入看似送吃的银将（▲5二银），锁死退路并夺取守将金将（残局构想精彩片段）。', ja: '玉の横に銀を打ち込み、退路を封じて守り金を奪う鋭い寄せのハイライト。', en: 'Endgame motif excerpt: dropping a Silver beside the enemy King to seal escape squares and capture the defending Gold.' },
      sfen: '3g1k1nl/3r2g2/4ppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b S2G 1',
      moves: ['S*5b', '4a3a', 'G*4b', '3a2b', '4b3b']
    },

    // --- Tsume-Shogi Puzzles (詰將棋) ---
    {
      id: 'tsume-1-atamakin',
      cat: 'tsume',
      year: '1-Move',
      title: { 'zh-TW': '詰將棋（1手詰）：基本頭金', 'zh-CN': '诘将棋（1手诘）：基本头金', ja: '1手詰：基本の頭金', en: 'Tsume-Shogi (Mate in 1): Head Gold' },
      players: { 'zh-TW': '先手必勝・基本手筋', 'zh-CN': '先手必胜・基本手筋', ja: '必勝の基本形', en: 'Essential Atamakin' },
      desc: { 'zh-TW': '將棋最基本的必殺形「頭金」：將持駒金將打在敵玉正前方，背後有己方步兵支援即絕殺。', 'zh-CN': '将棋最基本的必杀形“头金”：将持驹金将打在敌玉正前方，背后有己方步兵支援即绝杀。', ja: '玉の頭に金を打つ将棋の基本詰み形「頭金」。', en: 'Drop the Gold directly in front of the enemy King, supported by your Pawn.' },
      sfen: '4k4/9/4P4/9/9/9/9/9/4K4 b G 1',
      moves: ['G*5b']
    },
    {
      id: 'tsume-1-harakin',
      cat: 'tsume',
      year: '1-Move',
      title: { 'zh-TW': '詰將棋（1手詰）：腹金與龍王', 'zh-CN': '诘将棋（1手诘）：腹金与龙王', ja: '1手詰：腹金と龍の連携', en: 'Tsume-Shogi (Mate in 1): Side Gold' },
      players: { 'zh-TW': '先手必勝・側面封鎖', 'zh-CN': '先手必胜・侧面封锁', ja: '龍の利きを活かす', en: 'Dragon & Gold Mate' },
      desc: { 'zh-TW': '敵玉被困在角落，利用龍王的斜向支援，在玉側打入「腹金」一擊將死。', 'zh-CN': '敌玉被困在角落，利用龙王的斜向支援，在玉侧打入“腹金”一击将死。', ja: '龍の支えを活かして玉の横に金を打つ「腹金」の一撃。', en: 'With the enemy King trapped in the corner, drop Gold on the flank supported by the Dragon.' },
      sfen: '7lk/9/7+R1/9/9/9/9/9/4K4 b G 1',
      moves: ['G*1b']
    },
    {
      id: 'tsume-3-rook-sac',
      cat: 'tsume',
      year: '3-Move',
      title: { 'zh-TW': '詰將棋（3手詰）：飛車成龍追殺', 'zh-CN': '诘将棋（3手诘）：飞车成龙追杀', ja: '3手詰：飛車成りからの頭金', en: 'Tsume-Shogi (Mate in 3): Dragon & Gold' },
      players: { 'zh-TW': '先手必勝・3手詰', 'zh-CN': '先手必胜・3手詰', ja: '3手詰の定番', en: '3-Ply Checkmate' },
      desc: { 'zh-TW': '先用飛車逼入敵陣成龍迫使敵玉退至底線，再打入頭金完成絕殺。', 'zh-CN': '先用飞车逼入敌阵成龙迫使敌玉退至底线，再打入头金完成绝杀。', ja: '飛車を成って玉を一段目に追い込み、頭金で仕留める3手詰。', en: 'Promote the Rook to force the King to the back rank, then finish with a Gold drop.' },
      sfen: '7n1/7k1/6p1p/9/7R1/9/9/9/4K4 b G 1',
      moves: ['2e2c+', '2b1a', 'G*1b']
    },
    {
      id: 'tsume-3-gold-corner',
      cat: 'tsume',
      year: '3-Move',
      title: { 'zh-TW': '詰將棋（3手詰）：雙金連環絕殺', 'zh-CN': '诘将棋（3手诘）：双金连环绝杀', ja: '3手詰：二枚金の寄せ', en: 'Tsume-Shogi (Mate in 3): Twin Golds' },
      players: { 'zh-TW': '先手必勝・3手詰', 'zh-CN': '先手必胜・3手詰', ja: '金二枚の華麗な詰み', en: 'Twin Golds Mate' },
      desc: { 'zh-TW': '先手手持雙金，第一步先打入逼玉進角，再以第二枚金將完成角落頭金。', 'zh-CN': '先手手持双金，第一步先打入逼玉进角，再以第二枚金将完成角落头金。', ja: '金2枚を使って玉を隅へ追い詰める実戦頻出の3手詰。', en: 'Use two Golds in hand to drive the King into the corner and deliver mate.' },
      sfen: '6nkl/9/7P1/8S/9/9/9/9/4K4 b SG 1',
      moves: ['S*2b', '2a1b', 'G*1c']
    },
    {
      id: 'tsume-5-dragon-chase',
      cat: 'tsume',
      year: '5-Move',
      title: { 'zh-TW': '詰將棋（5手詰）：一間龍與金銀連殺', 'zh-CN': '诘将棋（5手诘）：一间龙与金银连杀', ja: '5手詰：一間龍の妙味', en: 'Tsume-Shogi (Mate in 5): Dragon Squeeze' },
      players: { 'zh-TW': '先手必勝・5手詰', 'zh-CN': '先手必胜・5手詰', ja: '実戦型の5手詰', en: '5-Ply Practical Tsume' },
      desc: { 'zh-TW': '利用龍王與金將步步緊逼，壓縮敵玉逃路至隅角後一舉收尾。', 'zh-CN': '利用龙王与金将步步紧逼，压缩敌玉逃路至隅角后一举收尾。', ja: '龍と金銀の連携で玉を追い詰める実戦的な5手詰。', en: 'Coordinate the Dragon and Golds to herd the King into a mating net in 5 plies.' },
      sfen: '5nnnl/6k2/9/8P/5R3/9/9/9/4K4 b 2L 1',
      moves: ['L*3d', '3b2b', 'L*2d', '2b1b', '4e4b+']
    }
  ];

  return { GAMES };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ShogiClassics;
}
