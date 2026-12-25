// What people type for a food that the table lists under another name, by entry
// id. Only search reads these names: `aliases` in the curation files are part
// of the photo and text prompts, so a name added there changes both prompts and
// needs their evals ("Food estimates" in docs/ai.md). Traditional characters,
// plurals and "yoghurt" need no entry: `searchByName` matches those itself.

// Foods as they are eaten or drunk, plain or in their usual form. Among equally
// good matches they come before dishes, snacks, powders and raw ingredients, so
// a common word such as "egg" or "饭" is listed at the food most people mean.
export const PLAIN_FOODS: Readonly<Record<string, readonly string[]>> = {
  // 燕麦片
  'myfcd-101012': ['麦片', 'rolled oats'],
  // 白饭
  'myfcd-101014': ['饭', '米饭', '白米饭', 'rice', 'white rice', 'nasi putih'],
  // 苏打饼干
  'myfcd-101040': ['饼干', 'biscuit', 'cracker', 'biskut'],
  // 白面包
  'myfcd-101051': ['面包', 'bread', 'white bread', 'sliced bread', 'roti'],
  // 全麦面包
  'myfcd-101052': ['面包', 'bread', 'wholemeal bread', 'whole wheat bread', '全麦吐司', 'roti'],
  // 黄面（湿）
  'myfcd-101062': ['面', '面条', 'noodles', 'mee', 'yellow noodles'],
  // 马铃薯片
  'myfcd-102004': ['薯片', 'crisps'],
  // 豆腐
  'myfcd-103019': ['tofu', 'tauhu', 'tahu', 'beancurd', '嫩豆腐'],
  // 茄汁焗豆（罐头）
  'myfcd-103031': ['茄汁豆', 'baked beans'],
  // 杏仁
  'myfcd-104001': [],
  // 椰子水
  'myfcd-104013': ['椰水', '椰青', '椰青水'],
  // 花生酱
  'myfcd-104019': [],
  // 黄瓜
  'myfcd-105031': ['青瓜', '小黄瓜'],
  // 番茄
  'myfcd-105098': ['西红柿'],
  // 牛油果
  'myfcd-106003': ['鳄梨', '酪梨', 'avocado'],
  // 榴莲
  'myfcd-106023': [],
  // 葡萄
  'myfcd-106028': ['提子'],
  // 番石榴
  'myfcd-106030': ['芭乐'],
  // 奇异果
  'myfcd-106037': ['猕猴桃', 'kiwi'],
  // 芒果
  'myfcd-106049': [],
  // 橙
  'myfcd-106063': ['柳橙', 'oren'],
  // 木瓜
  'myfcd-106066': [],
  // 黄梨（菠萝）
  'myfcd-106074': ['凤梨'],
  // 西瓜
  'myfcd-106093': [],
  // 鸡蛋
  'myfcd-109006': ['蛋', 'egg', 'telur', 'whole egg'],
  // 蛋白
  'myfcd-109008': ['蛋清', 'egg white', '鸡蛋白'],
  // 牛油
  'myfcd-111001': ['黄油'],
  // 芝士片
  'myfcd-111002': ['芝士', '奶酪', '起司', '乳酪', 'cheese', 'cheese slice', 'keju'],
  // 牛油蛋糕
  'myfcd-212002': ['蛋糕', 'cake', 'sponge cake', 'kek'],
  // 甜甜圈
  'myfcd-212025': ['donut'],
  // 薄饼（Popiah）
  'myfcd-213026': ['popiah', '薄饼', '春卷'],
  // 炒粿条
  'myfcd-221007': ['kway teow goreng', 'fried kuey teow', 'char koay teow'],
  // 咖喱面
  'myfcd-221009': ['curry mee', 'curry noodles'],
  // 马来炒面
  'myfcd-221010': ['炒面', 'fried noodles'],
  // 炒米粉
  'myfcd-221013': ['fried bee hoon', 'bihun goreng', 'mihun goreng'],
  // 鸡饭
  'myfcd-221018': ['chicken rice'],
  // 椰浆饭
  'myfcd-221019': [],
  // 炒饭
  'myfcd-221021': ['fried rice'],
  // 印度煎饼（Roti canai）
  'myfcd-221023': ['印度煎饼', '煎饼', 'prata'],
  // 牛肉汉堡
  'myfcd-222003': ['汉堡', 'burger'],
  // 仁当牛肉
  'myfcd-222005': ['rendang'],
  // 炸鸡
  'myfcd-222012': ['fried chicken'],
  // 咖喱鸡
  'myfcd-222013': ['curry chicken', 'curry', '咖喱'],
  // 鸡肉沙爹
  'myfcd-222016': ['沙爹', 'satay', 'sate'],
  // 马铃薯泥
  'myfcd-231003': ['薯泥'],
  // 沙拉
  'myfcd-231006': [],
  // 薯条
  'myfcd-231007': ['fries', '炸薯条', 'chips'],
  // 花生
  'myfcd-104018': ['peanuts'],
  // 蕹菜（空心菜）
  'myfcd-105095': ['通菜', '通心菜', 'water spinach'],
  // 烤鸭
  'myfcd-108025': ['鸭肉', 'duck', 'itik'],
  // 玉米片（早餐谷物）
  'myfcd-R101005': ['cereal', '麦片'],
  // 鸡肉香肠
  'myfcd-R108040': ['香肠', 'sausage', '鸡肉肠'],
  // 猪里脊（熟）
  'usda-168250': ['猪肉', '瘦猪肉', '里脊肉', 'pork', 'babi'],
  // 毛豆
  'usda-168411': ['枝豆'],
  // 菠菜（熟）
  'usda-168463': ['菠菜', 'spinach', 'bayam'],
  // 烤番薯
  'usda-168483': ['番薯', '地瓜', '红薯', '蒸番薯', 'sweet potato', 'ubi keledek'],
  // 藜麦（熟）
  'usda-168917': [],
  // 糙米饭
  'usda-169704': ['brown rice', '红米饭', 'nasi perang'],
  // 意大利面（熟）
  'usda-169737': ['意大利面', '意面', '意粉', '意大利粉', 'pasta', 'spaghetti'],
  // 西兰花（熟）
  'usda-169967': ['西兰花', '西蓝花', 'broccoli'],
  // 甜玉米（熟）
  'usda-169999': ['玉米', '粟米', 'sweet corn', 'corn', 'jagung'],
  // 水煮马铃薯
  'usda-170440': ['马铃薯', '土豆', 'potato', 'boiled potato', 'kentang'],
  // 综合坚果（烤）
  'usda-170585': ['坚果', 'nuts', 'mixed nuts', 'kacang'],
  // 低脂牛奶
  'usda-170872': ['低脂奶', 'low fat milk'],
  // 原味低脂酸奶
  'usda-170886': ['酸奶', 'yogurt', '优格', '优酪乳'],
  // 希腊酸奶（无脂原味）
  'usda-170894': ['greek yogurt', '希腊优格', '希腊乳酪', '希腊酸乳'],
  // 脱脂牛奶
  'usda-171269': ['脱脂奶', 'skim milk', 'skimmed milk'],
  // 烤鸡胸肉
  'usda-171477': ['鸡胸', '鸡胸肉', 'chicken breast', 'dada ayam', '鸡肉', 'chicken', 'ayam'],
  // 火鸡胸（熟）
  'usda-171496': ['turkey', '火鸡'],
  // 烤鸡胸肉（扒）
  'usda-171534': [
    '鸡胸',
    '鸡胸肉',
    '鸡胸扒',
    '煎鸡胸',
    'chicken breast',
    'grilled chicken',
    'dada ayam',
  ],
  // 苹果（带皮）
  'usda-171688': ['苹果', 'apple', 'epal'],
  // 水浸金枪鱼罐头
  'usda-171986': [
    '吞拿鱼',
    '金枪鱼',
    '鲔鱼',
    'tuna',
    'canned tuna',
    '罐头金枪鱼',
    '罐头吞拿鱼',
    '吞拿鱼罐头',
    '金枪鱼罐头',
  ],
  // 烤鸡腿肉
  'usda-172388': ['鸡腿', '鸡腿肉', 'chicken thigh', '鸡肉', 'chicken', 'ayam'],
  // 扁豆（熟）
  'usda-172421': ['扁豆', 'lentils'],
  // 老豆腐
  'usda-172448': ['tofu', '硬豆腐', '板豆腐', '豆腐'],
  // 天贝（熟）
  'usda-172467': ['天贝', 'tempeh', 'tempe', '丹贝'],
  // 乳清蛋白粉
  'usda-173180': ['蛋白粉', '乳清', '高蛋白', '高蛋白粉', 'whey protein', 'protein shake'],
  // 水煮蛋
  'usda-173424': ['蛋', 'egg', 'boiled egg', '白煮蛋', '白水蛋', '煮鸡蛋', '鸡蛋', 'telur rebus'],
  // 鹰嘴豆（熟）
  'usda-173757': ['鹰嘴豆', 'chickpeas', 'garbanzo beans'],
  // 燕麦（干）
  'usda-173904': ['燕麦', 'oats', '麦片'],
  // 香蕉
  'usda-173944': ['pisang'],
  // 西冷牛排（瘦，熟）
  'usda-174054': ['牛排', '牛扒', 'steak', 'beef steak', '西冷', '牛肉', 'beef', 'daging'],
  // 油浸沙丁鱼罐头
  'usda-175139': ['沙丁鱼', 'sardine', 'sardin'],
  // 三文鱼（熟）
  'usda-175168': ['三文鱼', '鲑鱼', 'salmon', '鱼', 'fish', 'ikan'],
  // 非洲鲫鱼（熟）
  'usda-175177': ['鱼', 'fish', 'ikan', '鱼肉'],
  // 虾（熟）
  'usda-175180': ['虾', '虾仁', '虾肉', 'prawn', 'shrimp', 'udang'],
  // 啤酒
  'sgfoodid-D01020002': [],
  // 豆奶（无配料）
  'sgfoodid-D02030004': ['豆浆', '豆奶', 'soy milk', 'soya milk', 'soybean milk', 'susu soya'],
  // 豆奶（少糖）
  'sgfoodid-D02030005': ['豆浆', '少糖豆浆', 'soya milk'],
  // 豆奶（无糖，无配料）
  'sgfoodid-D02030007': ['豆浆', '无糖豆浆', 'unsweetened soy milk', 'soya milk'],
  // 果汁（包装，任意口味）
  'sgfoodid-D03040013': ['果汁', 'fruit juice', 'juice', 'jus'],
  // 橙汁（包装）
  'sgfoodid-D03040021': ['橙汁', 'orange juice', '柳橙汁', 'jus oren'],
  // 冰美禄
  'sgfoodid-D04020015': ['milo ais', 'milo peng'],
  // 美禄
  'sgfoodid-D04020016': [],
  // 瓶装水
  'sgfoodid-D05030001': [
    '水',
    '白开水',
    '开水',
    '矿泉水',
    'water',
    'plain water',
    'mineral water',
    'air kosong',
  ],
  // 可乐
  'sgfoodid-D06020007': ['可口可乐', '百事可乐', 'coke', 'coca-cola', 'pepsi'],
  // 百事无糖
  'sgfoodid-D06020026': ['零度可乐', '无糖可乐', 'coke zero', '可乐', 'coke'],
  // 珍珠奶茶
  'sgfoodid-D08010007': ['珍奶', '波霸奶茶', 'boba', 'bubble tea'],
  // 黑咖啡（无糖，挂耳/滤包）
  'sgfoodid-D09010017': ['黑咖啡', 'black coffee'],
  // 咖啡（Kopi）
  'sgfoodid-D09010035': ['咖啡', 'coffee', 'milk coffee'],
  // 咖啡乌（Kopi O）
  'sgfoodid-D09010039': ['黑咖啡', 'black coffee'],
  // 拿铁（全脂奶）
  'sgfoodid-D09010043': ['拿铁', 'latte'],
  // 中国茶
  'sgfoodid-D09020019': ['茶', 'tea'],
  // 绿茶（茶包冲泡，无糖）
  'sgfoodid-D09020041': ['绿茶', 'green tea', 'teh hijau'],
  // 红茶（冲泡，无糖）
  'sgfoodid-D09020054': ['红茶', 'black tea'],
  // 奶茶（Teh）
  'sgfoodid-D09020066': ['奶茶', 'milk tea', '茶', 'tea'],
  // 切达芝士
  'sgfoodid-F01010001': ['芝士', '奶酪', '起司', '乳酪', 'cheese', 'keju'],
  // 全脂牛奶
  'sgfoodid-F01030005': ['全脂奶', 'whole milk', 'milk', '牛奶'],
  // 牛奶（鲜奶）
  'sgfoodid-F01030012': ['牛奶', '鲜奶', 'fresh milk', 'susu'],
  // 荷包蛋（煎蛋）
  'sgfoodid-F01050005': ['煎蛋', 'egg', 'sunny side up', 'telur mata', 'telur goreng'],
  // 煎蛋卷
  'sgfoodid-F01050010': ['omelette', 'omelet', '蛋卷', 'telur dadar'],
  // 炒蛋
  'sgfoodid-F01050013': ['滑蛋', '炒鸡蛋'],
  // 半熟鸡蛋
  'sgfoodid-F01060006': ['half-boiled egg', '生熟蛋', '半生熟蛋', '溏心蛋', 'telur separuh masak'],
  // 水煮鸡蛋白
  'sgfoodid-F01060011': ['蛋白', '蛋清', 'egg white'],
  // 原味酸奶
  'sgfoodid-F01080003': ['酸奶', 'yogurt', '优格', '优酪乳', '乳酪', '酸乳'],
  // 煎蕊（Chendol）
  'sgfoodid-F02020002': ['cendol', '珍多冰', '煎蕊'],
  // 冰淇淋
  'sgfoodid-F02020005': ['雪糕', '冰激凌', 'ais krim'],
  // 红豆冰（Ice kacang）
  'sgfoodid-F02020007': ['ais kacang', 'abc', '红豆冰'],
  // 豆花（Tau huey）
  'sgfoodid-F02030011': ['豆花', '豆腐花', 'tau fu fah', 'tau foo fah', 'soya beancurd'],
  // 蒸鱼（杂饭）
  'sgfoodid-F03020028': ['鱼', 'fish', 'ikan', 'steamed fish'],
  // 炸鱼丸
  'sgfoodid-F03040010': ['鱼丸', '鱼蛋', 'fish ball', 'bebola ikan'],
  // 茄汁沙丁鱼罐头
  'sgfoodid-F03040023': ['沙丁鱼', 'sardine', 'sardin', 'canned sardine'],
  // 水煮黑虎虾
  'sgfoodid-F03050007': ['虾', 'prawn', 'udang'],
  // 虾饺
  'sgfoodid-F03060016': ['点心', 'dim sum'],
  // 蒸蟹
  'sgfoodid-F03060034': ['螃蟹', '蟹', 'crab', 'ketam'],
  // 火龙果
  'sgfoodid-F04010010': ['buah naga'],
  // 红葡萄
  'sgfoodid-F04010012': ['葡萄', '提子', 'grapes'],
  // 哈密瓜
  'sgfoodid-F04010038': ['蜜瓜', 'cantaloupe'],
  // 印度薄饼（Thosai）
  'sgfoodid-F05010009': ['tosai', 'dosa'],
  // 叉烧包
  'sgfoodid-F05020014': ['包子', 'char siu bao', 'char siu pau'],
  // 鸡肉汉堡
  'sgfoodid-F05020023': ['汉堡', 'burger', '鸡腿堡'],
  // 鸡肉包
  'sgfoodid-F05020027': ['包子', 'pau', 'bao', '鸡包'],
  // 鸡蛋沙拉三明治
  'sgfoodid-F05020039': [
    '三明治',
    '三文治',
    'sandwich',
    '鸡蛋三明治',
    '鸡蛋三文治',
    'egg sandwich',
  ],
  // 火腿芝士三明治
  'sgfoodid-F05020052': ['三明治', '三文治', 'sandwich', '火腿芝士三文治', 'ham sandwich'],
  // 咖椰牛油吐司
  'sgfoodid-F05020057': ['咖椰吐司', 'kaya toast', 'roti bakar'],
  // 披萨（纯芝士）
  'sgfoodid-F05020079': ['披萨', '比萨', 'pizza'],
  // 猪肉包
  'sgfoodid-F05020086': ['包子', 'pau', 'bao', '肉包', '菜肉包'],
  // 厚底披萨（肉）
  'sgfoodid-F05020112': ['披萨', '比萨', 'pizza'],
  // 金枪鱼蛋黄酱三明治
  'sgfoodid-F05020116': [
    '三明治',
    '三文治',
    'sandwich',
    '吞拿鱼三明治',
    '吞拿鱼三文治',
    'tuna sandwich',
  ],
  // 印度薄饼（Chapati）
  'sgfoodid-F05030004': ['capati'],
  // 蒸馒头
  'sgfoodid-F05030021': ['mantou', '包子'],
  // 吐司
  'sgfoodid-F05030022': ['roti bakar'],
  // 早餐谷物
  'sgfoodid-F05050001': ['麦片', 'breakfast cereal'],
  // 燕麦棒（巧克力）
  'sgfoodid-F05050014': ['能量棒', '谷物棒', 'energy bar', 'granola bar', 'cereal bar'],
  // 燕麦棒（坚果或水果）
  'sgfoodid-F05050015': ['能量棒', '谷物棒', 'energy bar', 'granola bar', 'cereal bar'],
  // 燕麦粥（煮）
  'sgfoodid-F05050017': ['燕麦粥', '燕麦', 'oats', 'oatmeal'],
  // 米粉汤
  'sgfoodid-F05060015': ['米粉', 'bihun', 'mihun', 'bihun sup', 'mee hoon soup'],
  // 方便面（干拌）
  'sgfoodid-F05060066': [
    '泡面',
    '快熟面',
    '即食面',
    '速食面',
    '公仔面',
    '方便面',
    'maggi',
    'maggi goreng',
    'indomie',
    'instant noodle',
  ],
  // 方便面（汤）
  'sgfoodid-F05060067': [
    '泡面',
    '快熟面',
    '即食面',
    '速食面',
    '公仔面',
    '方便面',
    'maggi',
    'maggi mee',
    'instant noodle',
  ],
  // 叻沙（Laksa）
  'sgfoodid-F05060073': [],
  // 酱油拉面
  'sgfoodid-F05060115': ['拉面', 'ramen'],
  // 云吞面（汤）
  'sgfoodid-F05060135': [],
  // 水煮乌冬
  'sgfoodid-F05070006': ['乌冬面', '乌冬', '乌龙面', 'udon'],
  // 熟蛋面
  'sgfoodid-F05070009': ['面', '面条', 'egg noodles', 'noodles'],
  // 熟白糯米饭
  'sgfoodid-F05090009': ['糯米饭', 'glutinous rice', 'sticky rice'],
  // 鸡肉拌饭（Bibimbap）
  'sgfoodid-F05100006': ['石锅拌饭', '韩式拌饭'],
  // 鸡粥
  'sgfoodid-F05100020': ['粥', 'porridge'],
  // 杂饭（1 菜 2 荤）
  'sgfoodid-F05100035': ['economy rice', 'mixed rice', '菜饭'],
  // 杂饭（2 菜 1 炸荤）
  'sgfoodid-F05100040': ['economy rice', 'mixed rice', '菜饭'],
  // 杂饭（2 菜 1 荤）
  'sgfoodid-F05100041': ['economy rice', 'mixed rice', '菜饭'],
  // 寿司（熟）
  'sgfoodid-F05100134': [],
  // 潮州白粥
  'sgfoodid-F05100138': ['粥', 'porridge', 'congee', 'bubur'],
  // 熟牛肉碎
  'sgfoodid-F06030021': [
    '牛肉碎',
    '碎牛肉',
    '牛绞肉',
    'minced beef',
    'ground beef',
    'beef mince',
    '牛肉',
    'beef',
    'daging cincang',
  ],
  // 牛排
  'sgfoodid-F06040008': ['牛扒', 'steak'],
  // 羊排
  'sgfoodid-F06050004': ['羊扒'],
  // 烤羊腿, not 熟羊肉, whose figures are those of a very fat cut
  'sgfoodid-F06050008': ['羊肉', 'mutton', 'lamb', 'kambing'],
  // 烤排骨
  'sgfoodid-F06090036': ['排骨', 'spare ribs', 'pork ribs'],
  // 卤五花肉
  'sgfoodid-F06100009': ['五花肉', 'pork belly', '三层肉'],
  // 烤猪扒
  'sgfoodid-F06100015': ['猪扒', '猪排', 'pork chop', '猪肉', 'pork'],
  // 煎饺
  'sgfoodid-F06100016': ['饺子', '锅贴', 'dumpling'],
  // 韭菜猪肉水饺（6 粒，带汤）
  'sgfoodid-F06100026': ['饺子', '水饺', 'dumpling'],
  // 烧肉（脆皮烧肉）
  'sgfoodid-F06100039': ['烧肉'],
  // 烧卖
  'sgfoodid-F06100041': ['点心', 'dim sum'],
  // 煎培根
  'sgfoodid-F06110011': ['培根', 'bacon'],
  // 烤猪肉香肠
  'sgfoodid-F06110012': ['香肠', 'sausage', 'sosej'],
  // 蜜汁火腿
  'sgfoodid-F06110015': ['火腿', 'ham'],
  // 扁豆咖喱（Dhal）
  'sgfoodid-F09010009': ['dhal', 'dal'],
  // 蓝莓果酱
  'sgfoodid-F10010001': ['果酱', 'jam'],
  // 烤鸡小腿（带皮）
  'sgfoodid-F11010010': ['鸡腿', '鸡小腿', 'drumstick', 'chicken drumstick'],
  // 烧烤鸡翅
  'sgfoodid-F11020008': ['鸡翅', '鸡翼', '烤鸡翅', 'chicken wing', 'kepak ayam'],
  // 鸡扒（含酱）
  'sgfoodid-F11020014': ['鸡扒', 'chicken chop'],
  // 烧鸭
  'sgfoodid-F11040009': ['鸭肉', 'duck'],
  // 鸡块（Nugget）
  'sgfoodid-F11070003': ['麦乐鸡', 'nugget', '麦当劳', 'mcdonalds'],
  // 巧克力豆曲奇
  'sgfoodid-F11080013': ['曲奇', 'cookies'],
  // 原味松饼（Pancake）
  'sgfoodid-F11100017': ['pancake', '松饼', '热香饼', '班戟'],
  // 华夫（原味）
  'sgfoodid-F11100033': ['waffle', '华夫饼', '松饼'],
  // 可颂
  'sgfoodid-F11110010': ['牛角包', '羊角包'],
  // 牛奶巧克力
  'sgfoodid-F13010005': ['巧克力', '朱古力', 'chocolate', 'coklat'],
  // 水煮包菜
  'sgfoodid-F14010008': ['包菜', '高丽菜', '卷心菜', 'cabbage'],
  // 水煮胡萝卜
  'sgfoodid-F14040003': ['胡萝卜', '红萝卜', 'carrot'],
  // 水煮花椰菜
  'sgfoodid-F14040004': ['花椰菜', '花菜', '菜花', 'cauliflower'],
  // 韩式泡菜
  'sgfoodid-F14080017': ['泡菜'],
  // 炒小白菜
  'sgfoodid-F14080037': ['炒青菜', '青菜', '小白菜', 'bok choy', 'pak choy'],
  // 炒菜心
  'sgfoodid-F14080045': ['炒青菜', '青菜', '菜心', 'choy sum', 'sawi'],
  // 炒杂菜
  'sgfoodid-F14080052': ['炒青菜', '青菜', '蔬菜', 'vegetables', 'sayur'],
}

// Other names of any other entry, which keeps its place among equal matches.
export const OTHER_NAMES: Readonly<Record<string, readonly string[]>> = {
  // 粿条（湿）
  'myfcd-101026': ['kway teow', 'kuey teow', '河粉'],
  // 米粉（干）
  'myfcd-101028': ['bihun', 'mihun', 'bee hoon', 'rice vermicelli'],
  // 即食面（干）
  'myfcd-101061': ['泡面', '快熟面', '速食面', '公仔面', '方便面', 'maggi', 'instant noodle'],
  // 马铃薯
  'myfcd-102003': ['土豆', '洋芋'],
  // 番薯
  'myfcd-102007': ['地瓜', '红薯'],
  // 腐竹
  'myfcd-103021': ['豆皮'],
  // 豆卜
  'myfcd-103023': ['油豆腐', '豆腐泡', 'tau pok'],
  // 豆花（无糖）
  'myfcd-103024': ['豆腐花', 'tau fu fah'],
  // 盒装豆奶
  'myfcd-103025': ['豆浆', '包装豆浆'],
  // 无糖豆奶
  'myfcd-103026': ['豆浆', '无糖豆浆'],
  // 西兰花
  'myfcd-105012': ['西蓝花'],
  // 包菜
  'myfcd-105017': ['高丽菜', '卷心菜', '椰菜', '圆白菜'],
  // 红萝卜
  'myfcd-105018': ['胡萝卜'],
  // 花椰菜
  'myfcd-105020': ['花菜', '菜花'],
  // 紫菜（干）
  'myfcd-105084': ['海苔', 'nori'],
  // 黄豆芽
  'myfcd-105087': ['taugeh'],
  // 草莓
  'myfcd-106090': ['士多啤梨'],
  // 黄梨酱
  'myfcd-107007': ['果酱', 'jam'],
  // 鸡胸肉
  'myfcd-108013': ['鸡胸', 'chicken breast'],
  // 鸡腿肉
  'myfcd-108014': ['鸡腿'],
  // 苏东（鲜鱿鱼）
  'myfcd-110025': ['鱿鱼', 'squid'],
  // 沙丁鱼三明治
  'myfcd-212023': ['沙丁鱼三文治'],
  // 油条
  'myfcd-212024': ['you tiao', 'cakoi'],
  // 印度煎饼（Dosai）
  'myfcd-221003': ['tosai', 'thosai', 'dosa'],
  // 炸鸡（快餐，各部位）
  'myfcd-231001': ['肯德基', 'kfc'],
  // 炸鸡胸（快餐）
  'myfcd-231008': ['肯德基', 'kfc'],
  // 炸鸡小腿（快餐）
  'myfcd-231010': ['肯德基', 'kfc'],
  // 炸鸡大腿（快餐）
  'myfcd-231011': ['肯德基', 'kfc'],
  // 牛肉汉堡（快餐）
  'myfcd-232001': ['麦当劳', 'mcdonalds'],
  // 芝士汉堡（快餐）
  'myfcd-232002': ['麦当劳', 'mcdonalds'],
  // 金枪鱼三明治
  'myfcd-235001': ['吞拿鱼三明治', '吞拿鱼三文治', 'tuna sandwich'],
  // 长粒白饭
  'usda-168878': ['白饭'],
  // 瘦牛绞肉饼（熟）
  'usda-174031': ['牛肉碎', 'minced beef', 'ground beef', 'beef mince'],
  // 烈酒（任意种类）
  'sgfoodid-D01040002': ['威士忌', '伏特加', 'whisky', 'vodka'],
  // 葡萄酒（任意种类）
  'sgfoodid-D01050004': ['红酒', '白葡萄酒', 'red wine', 'white wine'],
  // 养乐多
  'sgfoodid-D02010004': ['益力多'],
  // 原味酸奶饮料
  'sgfoodid-D02020008': ['优酪乳'],
  // 豆奶（包装）
  'sgfoodid-D02030009': ['豆浆', '包装豆浆'],
  // 椰子水（包装）
  'sgfoodid-D03040006': ['椰水'],
  // 七喜（任意口味）
  'sgfoodid-D06020001': ['雪碧', 'sprite'],
  // 马苏里拉芝士
  'sgfoodid-F01010016': ['起司', '乳酪'],
  // 生鳕鱼
  'sgfoodid-F03010012': ['鳕鱼', 'cod'],
  // 盐水金枪鱼罐头（沥干）
  'sgfoodid-F03040015': ['吞拿鱼', '罐头金枪鱼', '罐头吞拿鱼', '吞拿鱼罐头'],
  // 油浸金枪鱼罐头（沥干）
  'sgfoodid-F03040016': ['吞拿鱼', '罐头金枪鱼', '罐头吞拿鱼', '吞拿鱼罐头'],
  // 金枪鱼蛋黄酱
  'sgfoodid-F03040017': ['吞拿鱼酱', 'tuna mayo'],
  // 樱桃
  'sgfoodid-F04010006': ['车厘子'],
  // 小番茄
  'sgfoodid-F04010007': ['圣女果', '小西红柿'],
  // 大包（鸡肉）
  'sgfoodid-F05020010': ['包子', 'pau'],
  // 大包（猪肉）
  'sgfoodid-F05020011': ['包子', 'pau'],
  // 双层牛肉汉堡
  'sgfoodid-F05020037': ['巨无霸', 'big mac', 'double cheeseburger'],
  // 火腿芝士三明治（全麦）
  'sgfoodid-F05020053': ['全麦三文治'],
  // 金枪鱼面包
  'sgfoodid-F05020115': ['吞拿鱼面包'],
  // 燕麦棒（酸奶涂层）
  'sgfoodid-F05050016': ['能量棒', '谷物棒', 'energy bar', 'cereal bar'],
  // 炒米粉（素）
  'sgfoodid-F05060096': ['fried bee hoon', 'bihun goreng'],
  // 熟白米饭
  'sgfoodid-F05090006': ['白饭', 'white rice'],
  // 杂饭（1 菜 1 鱼）
  'sgfoodid-F05100030': ['economy rice', 'mixed rice', '菜饭'],
  // 杂饭（1 菜 1 荤）
  'sgfoodid-F05100032': ['economy rice', 'mixed rice', '菜饭'],
  // 杂饭（2 荤）
  'sgfoodid-F05100037': ['economy rice', 'mixed rice', '菜饭'],
  // 杂饭（2 菜）
  'sgfoodid-F05100038': ['economy rice', 'mixed rice', '菜饭'],
  // 杂饭（2 菜 1 鱼）
  'sgfoodid-F05100039': ['economy rice', 'mixed rice', '菜饭'],
  // 杂饭（2 菜 2 荤）
  'sgfoodid-F05100042': ['economy rice', 'mixed rice', '菜饭'],
  // 杂饭（3 菜 1 荤）
  'sgfoodid-F05100048': ['economy rice', 'mixed rice', '菜饭'],
  // 生猪肉碎
  'sgfoodid-F06090012': ['肉碎', '猪绞肉', 'minced pork', 'ground pork'],
  // 韭菜猪肉饺子
  'sgfoodid-F06100027': ['水饺'],
  // 生火腿
  'sgfoodid-F06110013': ['火腿'],
  // 烤鸡小腿（去皮）
  'sgfoodid-F11010011': ['鸡腿', '鸡小腿', 'drumstick'],
  // 卤鸡心
  'sgfoodid-F11010016': ['鸡杂'],
  // 卤鸡肝
  'sgfoodid-F11010017': ['鸡杂', 'hati ayam'],
  // 生鸡胗
  'sgfoodid-F11010027': ['鸡杂', '鸡肾', 'gizzard', 'hempedal'],
}
