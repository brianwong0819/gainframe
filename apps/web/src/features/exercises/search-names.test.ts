import { describe, expect, it } from 'vitest'

import { libraryEntries } from './library'

// The names tried in the review of 2026-12-25 (M1-33), with a few more for the
// aliases added then. Each exercise, keyed by its Chinese name, must be among
// the first three results for every name listed under it.
const NAMES: Readonly<Record<string, readonly string[]>> = {
  杠铃卧推: ['bench', '卧推', '平板卧推', '胸推'],
  上斜杠铃卧推: ['上斜', 'incline', 'incline bench', 'incline bench press'],
  哑铃卧推: ['db bench', 'dumbbell press', 'dumbbell bench press', '哑铃胸推'],
  上斜哑铃卧推: ['上斜哑铃卧推'],
  器械推胸: ['chest press', '坐姿推胸', '器械推胸', '器械胸推'],
  哑铃飞鸟: ['飞鸟'],
  绳索夹胸: ['夹胸', 'cable fly', 'cable crossover', '绳索夹胸', '龙门架', '龙门架夹胸'],
  蝴蝶机夹胸: ['pec deck', '蝴蝶机'],
  双杠臂屈伸: ['臂屈伸', 'dips', 'dip', '双杠臂屈伸', 'chest dips'],
  俯卧撑: ['俯卧撑', 'push up'],
  传统硬拉: ['硬拉', 'deadlift'],
  引体向上: ['引体向上', 'pull up', 'pull-ups'],
  反手引体向上: ['chin up'],
  高位下拉: ['高位下拉', 'lat pulldown', 'lat pull down'],
  杠铃划船: ['划船', '俯身划船', 'barbell row'],
  单臂哑铃划船: ['单臂哑铃划船', '哑铃划船', 'db row'],
  坐姿绳索划船: ['坐姿划船', 'seated row', 'cable row'],
  哑铃俯身划船: ['bent over row'],
  直臂下压: ['直臂下压'],
  杠铃耸肩: ['耸肩', 'shrug'],
  山羊挺身: ['back extension', '山羊挺身'],
  杠铃推举: ['肩推', 'ohp', '推举', '杠铃肩推', '军推', '軍推', 'military press'],
  哑铃推举: ['shoulder press', '哑铃肩推', '啞鈴肩推'],
  器械推肩: ['推肩'],
  阿诺德推举: ['arnold press', '阿诺德'],
  哑铃侧平举: ['侧平举', 'lateral raise'],
  哑铃前平举: ['前平举', 'front raise'],
  俯身哑铃飞鸟: ['rear delt fly', '反向飞鸟', '后束', '后三角'],
  面拉: ['面拉', 'face pull'],
  杠铃弯举: ['curl', '弯举', '二头弯举', 'bicep curl', 'biceps curl', 'bicep curls'],
  哑铃弯举: ['二头', '二头弯举', '哑铃弯举', 'bicep curls'],
  锤式弯举: ['锤式弯举', 'hammer curls'],
  牧师凳弯举: ['preacher curl', '牧师凳'],
  绳索下压: ['三头下压', 'pushdown', '三头', '绳索下压', 'triceps pushdown'],
  仰卧臂屈伸: ['tricep extension', 'skull crusher'],
  绳索过头臂屈伸: ['过头臂屈伸'],
  杠铃深蹲: ['深蹲', 'squat', 'squats'],
  杠铃前蹲: ['前蹲', 'front squat'],
  腿举: ['腿举', 'leg press', 'leg press machine', '坐姿腿举', '倒蹬'],
  哈克深蹲: ['hack squat', '哈克', '深蹲机'],
  高脚杯深蹲: ['goblet squat', '高脚杯深蹲'],
  保加利亚分腿蹲: ['保加利亚', 'bulgarian'],
  哑铃箭步蹲: ['lunges', '弓步', '弓箭步', '箭步蹲'],
  腿屈伸: ['leg extension', '腿屈伸'],
  罗马尼亚硬拉: ['rdl', '罗马尼亚'],
  俯卧腿弯举: ['腿弯举', 'leg curl'],
  杠铃臀推: ['hip thrust', '臀推'],
  器械髋外展: ['hip abduction', '外展'],
  站姿提踵: ['小腿', 'calf', '提踵', '小腿提踵'],
  坐姿提踵: ['坐姿提踵'],
  悬垂举腿: ['悬垂举腿', 'leg raise', 'hanging leg raise'],
  健腹轮: ['ab wheel', '健腹轮'],
  卷腹: ['卷腹', 'crunch'],
  史密斯卧推: ['smith', '史密斯', 'smith bench'],
  杠铃臀桥: ['glute bridge', '臀桥'],
  相扑硬拉: ['sumo deadlift', '相扑硬拉'],
  俄罗斯转体: ['俄罗斯转体', 'russian twist'],
  平板支撑: ['平板支撑', 'plank'],
  农夫行走: ['farmer walk', '农夫行走'],
  早安式: ['good morning'],
  杠铃直立划船: ['直立划船'],
  集中弯举: ['集中弯举'],
  史密斯深蹲: ['史密斯深蹲', 'smith squat'],
  爬楼机: ['爬楼', 'stairmaster'],
  跑步机快走: ['跑步机', 'treadmill', '走路', 'walking'],
  跑步机跑步: ['run', '跑步'],
  健身单车: ['单车', 'bike', '动感单车'],
  划船机: ['rowing machine', '划船机'],
  椭圆机: ['椭圆机', 'elliptical'],
  跳绳: ['跳绳'],
  壶铃推举: ['壶铃', 'kettlebell'],
  T杠划船: ['t bar'],
}

// What the library does not have: a hip adduction machine (there is no adductor
// muscle group) and the assisted pull-up, whose weight counts the other way
// round, so records would come out backwards.
const NOT_IN_LIBRARY = ['内收', 'assisted pull up', '辅助引体']

const names = (query: string) =>
  libraryEntries([], null, query).map((entry) => (entry.nameZh ?? '').replaceAll(' ', ''))

describe('exercise search by the names people use', () => {
  it.each(Object.entries(NAMES))('finds %s', (exercise, queries) => {
    for (const query of queries) expect(names(query).slice(0, 3), query).toContain(exercise)
  })

  it.each([
    ['后束', ['俯身哑铃飞鸟', '面拉', '反向蝴蝶机', '绳索反向飞鸟']],
    ['二头弯举', ['杠铃弯举', '哑铃弯举', '绳索弯举', '器械弯举', '弹力带弯举']],
    ['肩推', ['杠铃推举', '哑铃推举', '器械推肩', '史密斯推肩']],
    ['深蹲机', ['哈克深蹲', '史密斯深蹲', '钟摆深蹲']],
    ['小腿提踵', ['站姿提踵', '坐姿提踵', '腿举机提踵', '单腿提踵']],
  ])('lists every exercise that %s can mean', (query, exercises) => {
    expect(names(query).sort()).toEqual([...exercises].sort())
  })

  it.each(NOT_IN_LIBRARY)('finds nothing for %s', (query) => {
    expect(names(query)).toEqual([])
  })
})
