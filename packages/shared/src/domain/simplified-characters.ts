// Traditional characters, and the variants in 蕃茄, 咖哩 and 水菓, with the ones
// the exercise library and the food table write in their place, so that "雞胸肉"
// finds 鸡胸肉. Only characters those names use are listed, each pair starting
// with the one replaced; a new name with another common one adds its pair here.
const PAIRS = `
  乾干 亞亚 來来 倫伦 側侧 兒儿 內内 凍冻 劃划 動动 參参 啞哑 單单 噹当 嚕噜 嚮向
  國国 圓圆 圖图 堅坚 塊块 塗涂 壓压 壺壶 壽寿 夾夹 奧奥 婦妇 孃娘 宮宫 寶宝 層层
  巖岩 師师 帶带 幹干 廣广 彈弹 彎弯 彿佛 後后 愛爱 懸悬 拋抛 捲卷 掛挂 揚扬 搖摇
  撈捞 撐撑 撲扑 撻挞 擔担 擺摆 晉晋 東东 桿杆 條条 棗枣 楊杨 楓枫 槍枪 槓杠 樂乐
  樓楼 樹树 橋桥 機机 橢椭 檯台 檳槟 檸柠 櫚榈 櫻樱 欖榄 歐欧 殼壳 氣气 涼凉 減减
  湯汤 溫温 溼湿 滷卤 漢汉 漬渍 漿浆 澱淀 濃浓 濕湿 濟济 濾滤 瀝沥 灣湾 烏乌 無无
  煉炼 煙烟 熱热 燉炖 燒烧 燙烫 燜焖 燴烩 燻熏 牆墙 獸兽 現现 瑪玛 異异 當当 痠酸
  發发 盃杯 稜棱 種种 穀谷 積积 窩窝 筍笋 節节 籠笼 糉粽 約约 紅红 紋纹 納纳 純纯
  紙纸 細细 絞绞 統统 絲丝 經经 綜综 綠绿 維维 網网 綿绵 線线 練练 縮缩 繩绳 羅罗
  聖圣 聳耸 脫脱 腳脚 腸肠 膠胶 臘腊 臟脏 臥卧 臺台 舉举 莢荚 莧苋 華华 萬万 葉叶
  葯药 葷荤 蒔莳 蓋盖 蓮莲 蔔卜 蔘参 蔞蒌 蔥葱 蕎荞 薈荟 薑姜 薩萨 薹苔 藍蓝 藥药
  蘆芦 蘇苏 蘋苹 蘭兰 蘿萝 蝦虾 蝸蜗 蟲虫 蠔蚝 蠶蚕 衝冲 裏里 裝装 裡里 製制 親亲
  託托 話话 調调 諾诺 豬猪 貓猫 賓宾 賣卖 質质 車车 軟软 輕轻 輪轮 轉转 農农 連连
  運运 過过 達达 邁迈 醃腌 醣糖 醬酱 釀酿 針针 鈴铃 鉀钾 鉗钳 錘锤 鍊炼 鍋锅 鐘钟
  鐵铁 鑽钻 長长 門门 閃闪 開开 闆板 階阶 隻只 雙双 雜杂 雞鸡 離离 雲云 電电 霧雾
  靜静 韓韩 須须 頌颂 頭头 頸颈 類类 風风 飛飞 飯饭 飲饮 飾饰 餃饺 餅饼 餈糍 養养
  餞饯 餡馅 餬糊 饅馒 馬马 髒脏 體体 髖髋 髮发 鬆松 魚鱼 魷鱿 鮑鲍 鮪鲔 鮮鲜 鯉鲤
  鯊鲨 鯖鲭 鯛鲷 鯡鲱 鯧鲳 鯽鲫 鱈鳕 鱸鲈 鳥鸟 鴛鸳 鴦鸯 鴨鸭 鵝鹅 鵪鹌 鶉鹑 鷄鸡
  鷹鹰 鹵卤 鹹咸 鹼碱 鹽盐 麗丽 麥麦 麪面 麵面 黃黄 點点 鼕冬 齋斋 齒齿 龍龙 蕃番 哩喱 菓果
  佈布 傳传 優优 凱凯 劍剑 勞劳 斬斩 昇升 殻壳 沖冲 淩凌 瀨濑 爾尔 獼猕 盧卢 礦矿 祿禄
  綫线 綾绫 緑绿 腎肾 訓训 貝贝 貼贴 鉆钻 錦锦 鍾钟 鎚锤 饢馕 鬚须 鮫鲛 鮭鲑 鯰鲶 鰐鳄
  鰻鳗 鰾鳔 鱷鳄 鳳凤 麩麸 麫面 麯曲 龜龟 軍军 擡抬
`

const SIMPLIFIED: ReadonlyMap<string, string> = new Map(
  PAIRS.trim()
    .split(/\s+/)
    .map((pair) => [pair.charAt(0), pair.charAt(1)]),
)

// Characters outside the list stay as they are.
export function toSimplified(text: string): string {
  return text.replace(/\p{Script=Han}/gu, (character) => SIMPLIFIED.get(character) ?? character)
}
