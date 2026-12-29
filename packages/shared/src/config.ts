// Thresholds used by the domain functions. Change them here, never inline.
export const domainConfig = {
  // Above this many reps an estimated 1RM is too unreliable to report or compare.
  e1rmMaxReps: 12,
  // How much one tap on the weight stepper adds, by equipment, in kg: the
  // smallest common jump (a pair of 1.25 kg plates on a barbell, the next
  // dumbbell in a typical rack, one pin on a machine stack).
  weightStepKg: {
    barbell: 2.5,
    dumbbell: 2,
    machine: 2.5,
    cable: 2.5,
    kettlebell: 4,
    band: 1,
    bodyweight: 2.5,
    other: 1,
  },
  // The same steps for a weight shown in pounds: a pair of 2.5 lb plates, the
  // next dumbbell or a typical 5 lb stack increment.
  weightStepLb: {
    barbell: 5,
    dumbbell: 5,
    machine: 5,
    cable: 5,
    kettlebell: 5,
    band: 2.5,
    bodyweight: 5,
    other: 2.5,
  },
  // The ladder the step setting moves along (M4-09), in each unit: the jumps
  // racks and plates commonly make. A value off the ladder can still be typed.
  weightStepChoices: {
    kg: [0.5, 1, 1.25, 2, 2.5, 4, 5],
    lb: [1, 2.5, 5, 10],
  },
  // The bars plates are loaded on (M1-18), by built-in exercise number where it
  // is not the standard one. EZ and trap bars vary by a few kilos between
  // makers, so the user can set the weight per exercise. A Smith machine's bar
  // runs on rails and may weigh next to nothing, so it has no usual weight.
  bars: {
    standard: { kg: 20, lb: 45 },
    ez: { kg: 10, lb: 25, exercises: [106] },
    trap: { kg: 25, lb: 55, exercises: [116] },
    smithExercises: [67, 68, 75, 115, 132],
    // T-bar row and landmine press: plates go on one end only.
    oneEndedExercises: [18, 81],
    // The weights offered in one tap; any other can be stepped to or typed.
    choices: { kg: [10, 15, 20, 25], lb: [25, 35, 45, 55] },
    step: { kg: 1, lb: 5 },
  },
  // Plate sizes, largest first: those of a typical gym, then smaller ones, one
  // of which joins when the barbell's weight step needs it. A 25 kg plate is
  // left out: many gyms have none, and 20 + 5 can be loaded everywhere.
  plates: {
    kg: { usual: [20, 15, 10, 5, 2.5, 1.25], small: [1, 0.5, 0.25] },
    lb: { usual: [45, 35, 25, 10, 5, 2.5], small: [1.25, 1, 0.5, 0.25] },
  },
  // The first set of an exercise never done before.
  firstSet: { weightKg: 0, reps: 8 },
  // Timed and cardio sets (M1-14): the first set of an exercise never done
  // before, and one stepper tap. A hold moves 5 s at a time, a cardio machine a
  // minute; distance moves 0.1 km or mi, the machine level one level.
  timedSet: {
    firstHoldS: 30,
    firstCardioS: 20 * 60,
    holdStepS: 5,
    cardioStepS: 60,
    distanceStep: 0.1,
    levelStep: 1,
  },
  // The optional machine figures of a cardio set: one stepper tap, the value
  // the first tap gives, and the range (below `min` the figure is cleared).
  // Heart rate starts at a moderate 120 bpm so a few taps reach a real one.
  cardioExtras: {
    avgHeartRateBpm: { step: 1, start: 120, min: 30, max: 250 },
    inclinePct: { step: 0.5, start: 0.5, min: 0.5, max: 40 },
    floors: { step: 1, start: 1, min: 1, max: 10_000 },
    energyKcal: { step: 10, start: 10, min: 1, max: 10_000 },
  },
  // Cardio energy (M1-14): MET values of the built-in cardio entries, by
  // built-in number, from the 2024 Adult Compendium of Physical Activities
  // (code in each comment; moderate effort where the Compendium splits by
  // effort). A custom cardio exercise has none and shows only the machine's
  // own figure.
  cardioMet: {
    164: 9.3, // 02065 stair treadmill ergometer, general
    165: 4.8, // 17354 walking, treadmill, 3.5 to 3.9 mph, 0% grade
    166: 8.8, // 17036 climbing hills, no load, 11 to 20% grade
    167: 9.3, // 12050 running, 6 to 6.3 mph
    168: 6.8, // 01200 bicycling, stationary, general
    169: 6.8, // 01200 (no entry for an arm and leg air bike)
    170: 5.0, // 02071 rowing, stationary ergometer, moderate effort
    171: 5.0, // 02048 elliptical trainer, moderate effort
    172: 11.0, // 02068 rope skipping, general
  } as Readonly<Record<number, number>>,
  // A workout from a plan day with less than this share of its planned sets
  // done was cut short, and its day is offered again (M1-25).
  cutShortShare: 0.5,
  // An exercise added to a plan day: the common hypertrophy range.
  newPlanItem: { targetSets: 3, repsMin: 8, repsMax: 12 },
  // A cardio exercise added to a plan day: one bout (M1-14).
  newCardioPlanItemSets: 1,
  // Double progression (M4-10): after every working set reached the top of
  // its rep range in `topWorkouts` workouts in a row, the next workout adds
  // one weight step; a bodyweight exercise adds `bodyweightReps` to each set
  // instead. Two, not one: a top reached once may have been barely finished,
  // and a second workout shows the reps are owned before the load goes up.
  // After `missedWorkouts` workouts in a row with a set below the bottom of
  // the range, the weight is kept and the reason shown. `topWorkouts` is the
  // default of the user's setting (M4-15), which goes up to `topWorkoutsMax`.
  progression: { bodyweightReps: 1, missedWorkouts: 2, topWorkouts: 2, topWorkoutsMax: 3 },
  // Back after a break from an exercise (M9-07), by days since it was last
  // trained: the share taken off the first workout back, and how many more
  // workouts bring it back in equal parts. Strength holds for about three
  // weeks without training (McMaster et al. 2013, doi:10.1007/s40279-013-0031-3)
  // and is lost faster after four (Bosquet et al. 2013,
  // doi:10.1111/sms.12047), so a shorter gap changes nothing. The shares are
  // our choice, milder than a common coaching guide (20% off after less than a
  // month, over a third after twelve weeks, strongerbyscience.com/detraining),
  // because each step starts from what was really lifted.
  // Lost strength returns in about half the time off (`regainShare`, same
  // guide), so a plateau is judged only from then on.
  trainingBreak: {
    levels: [
      { days: 21, share: 0.1, steps: 1 },
      { days: 42, share: 0.2, steps: 2 },
      { days: 84, share: 0.3, steps: 4 },
    ],
    regainShare: 0.5,
  },
  // Warm-up sets (M9-09), by the weight of the first working set: shares of it
  // with fewer reps as they get heavier. 40, 60 and 80% is the usual ramp of
  // logging apps; a warm-up that reaches 80% of the training load prepared
  // trained men better than one at 40% alone (Ribeiro et al. 2020,
  // doi:10.3390/ijerph17186882), so a muscle that is already warm keeps the
  // heaviest set. Under the first weight a warm-up is not worth its time. `bar`
  // is the empty bar in each unit; `bodyweightReps` the set without the added
  // load; `restS` the most a rest after a warm-up lasts.
  warmUp: {
    ramps: [
      { fromKg: 10, cold: [{ share: 0.6, reps: 8 }], warm: [] },
      {
        fromKg: 20,
        cold: [
          { share: 0.5, reps: 8 },
          { share: 0.75, reps: 5 },
        ],
        warm: [{ share: 0.75, reps: 5 }],
      },
      {
        fromKg: 60,
        cold: [
          { share: 0.4, reps: 8 },
          { share: 0.6, reps: 5 },
          { share: 0.8, reps: 3 },
        ],
        warm: [{ share: 0.8, reps: 3 }],
      },
    ],
    bodyweightReps: 5,
    restS: 60,
  },
  // The rest timer: one tap on -15 s / +15 s, and the rest for an exercise
  // that cannot be found (its default rest is unknown).
  rest: { stepS: 15, fallbackS: 90 },
  // A workout finished this long after its last completed set was most likely
  // left open; its duration then ends at that set.
  forgottenFinishS: 30 * 60,
  // The time one set takes, for the estimated length of a planned day.
  setWorkS: 45,
  // Daily targets (M3-02): where the Settings steppers start before the user
  // has set any, and one tap on them. 140 g is 2 g/kg for a 70 kg lifter, in
  // the 1.6 to 2.2 g/kg range of the ISSN position stand on protein (Jäger et
  // al. 2017); 2,800 kcal is a modest surplus for a young man of that weight.
  // The target calculator (M4-01) suggests values from the profile. In the
  // g/kg protein mode one tap moves 0.1 g/kg, between 0.8 (the RDA) and 4.
  targets: {
    startProteinG: 140,
    startKcal: 2800,
    proteinStepG: 5,
    kcalStep: 50,
    proteinPerKg: { step: 0.1, min: 0.8, max: 4 },
  },
  // The weight page's comparison with the food log ("Progress charts" in
  // docs/design/progress.md): the days it looks back over, ending yesterday; the
  // full days (`fullDay`) below which it asks for more instead of averaging;
  // and the gap from the energy target that still reads as on target.
  // `proteinMetShare`: a day that is over, or an average over such days, meets
  // the protein target from this share of it (M4-21). The target is an estimate
  // and so is a logged meal; at 1.8 g/kg the share is 1.7 g/kg, inside the 1.6
  // to 2.2 g/kg the target comes from.
  foodCheck: { days: 14, minLoggedDays: 4, closeKcal: 50, proteinMetShare: 0.95 },
  // Which logged days count as a full day of eating (M9-05): the user usually
  // eats three main meals when at least `usualShare` of the logged days hold
  // all three (more than the two weekend days of a week), else
  // `minMainMeals`. A day with fewer than usual counts only from
  // `fewerMealsKcalShare` of the energy of a usual day: a day without
  // breakfast can reach it, a day without dinner rarely does.
  fullDay: { minMainMeals: 2, usualShare: 1 / 3, fewerMealsKcalShare: 0.75 },
  // The meal type a new meal gets from the hour it is logged, on the device's
  // clock: each type starts at its hour and runs to the next. Hours before
  // breakfast count as a snack (supper).
  mealHours: { breakfast: 5, lunch: 11, snack: 15, dinner: 17, supper: 22 },
  // The clock time a meal logged for an earlier day gets, by its meal type:
  // a usual time for that meal, inside the type's hours above.
  pastMealHours: { breakfast: 8, lunch: 13, snack: 16, dinner: 19 },
  // Foods listed as frequent: one-tap pills on the Food tab and the lists on
  // the manual screen.
  frequentFoods: 8,
  // The everyday foods the manual screen lists for each meal type until the user
  // has logged or saved a food (M7-42), by food table entry: what is commonly
  // eaten at that meal in Malaysia, with a source of protein in each.
  starterFoods: {
    breakfast: [
      'usda-173424', // hard-boiled egg
      'myfcd-101052', // wholemeal bread
      'sgfoodid-F05100088', // nasi lemak with egg, anchovies and peanuts
      'myfcd-221023', // roti canai
      'myfcd-101012', // rolled oats
      'sgfoodid-F01030005', // full cream milk
    ],
    lunch: [
      'myfcd-403003', // chicken rice
      'myfcd-101014', // white rice
      'usda-171477', // roasted chicken breast
      'myfcd-222013', // chicken curry
      'sgfoodid-F05060134', // wanton noodles, dry
      'usda-169967', // broccoli
    ],
    dinner: [
      'myfcd-101014', // white rice
      'usda-171477', // roasted chicken breast
      'usda-175168', // salmon
      'myfcd-103019', // tofu
      'usda-169967', // broccoli
      'sgfoodid-F05060005', // ban mian soup
    ],
    snack: [
      'usda-173944', // banana
      'usda-173180', // whey protein powder
      'sgfoodid-F01030005', // full cream milk
      'usda-170894', // Greek yoghurt
      'usda-170585', // mixed nuts
      'usda-173424', // hard-boiled egg
    ],
  },
  // What makes a food a habit, for the Food tab's pills: eaten on at least
  // `minDays` different days within the last `windowDays` days (today
  // included). A food eaten once or twice is not a habit yet.
  habitFoods: { minDays: 3, windowDays: 30 },
  // Today card's "Fill it with your usual": at most `max` habit foods, ranked
  // by a weighted score (design/food.md, "Today card"). Protein: the share
  // of the gap one portion covers, less `overshoot` times the share it goes
  // over (up to one gap). Energy: the kcal past what is left of the day's
  // target, as a share of `kcalOverScale`. Usual now: the share of the days a
  // food was eaten at this meal; `usualShare` or more reads as "usual now".
  // Habit: its days against the most-eaten food's. Lean: protein per 100 kcal
  // against `leanPer100Kcal`, from which it reads as lean (chicken breast is
  // about 19, a whole egg 9, rice 2). Eaten today counts against a food.
  gapFoods: {
    max: 3,
    overshoot: 0.5,
    kcalOverScale: 500,
    usualShare: 0.5,
    leanPer100Kcal: 8,
    weights: { protein: 1, kcal: 0.5, usualNow: 0.6, habit: 0.3, lean: 0.3, eatenToday: 0.5 },
  },
  // The protein line under the day card's number: a straight line from nothing
  // at `fromHour` to the target at `toHour` on the device's clock; eaten
  // protein within `marginShare` of the target below that line is on pace.
  proteinPace: { fromHour: 7, toHour: 21, marginShare: 0.1 },
  // Protein after a hard session (M4-14, the on-screen form of M5-03's first
  // rule): on a day with at least `minWorkingSets` completed sets other than
  // warm-ups, from `hoursBeforeEnd` hours before `proteinPace.toHour`, a gap
  // above `minGapShare` of the target names the session on Today's verdict line.
  proteinAfterSession: { minWorkingSets: 12, minGapShare: 0.25, hoursBeforeEnd: 3 },
  // How late the push form of that rule may come (M9-04): until
  // `proteinPace.toHour`, or for a user who usually trains in the evening
  // until `hoursAfterStart` hours after the usual start (the workout, then
  // time to get home and eat), and never from `latestHour`, near bedtime.
  proteinNudgeWindow: { hoursAfterStart: 3, latestHour: 23 },
  // Food table matches shown on the manual screen for one search, best first.
  foodTableResults: 20,
  // The oil and sauce row on the photo confirm screen (M3-06). Table figures
  // for a cooked dish already hold its usual oil, so "usual" changes nothing;
  // "less" and "more" take away or add oil worth this share of the meal's
  // weight (3 g per 100 g: about 10 g, roughly a tablespoon, on a 350 g
  // plate), at the energy of fat (Atwater: 9 kcal per g). A rough rule, shown
  // as an estimate; the user can still edit the logged meal.
  oilSauce: { shareOfGrams: 0.03, kcalPerG: 9 },
  // The small / regular / large choice for an estimated item the model is
  // unsure of (M3-06), as shares of the food's typical serving.
  portionSizes: { small: 0.7, regular: 1, large: 1.4 },
  // Named servings one food may have ("1 scoop", "1 bowl").
  foodServingsMax: 6,
  // The target calculator (M4-01). Energy: resting energy by Mifflin-St Jeor
  // (Mifflin et al. 1990) times a physical activity factor (the FAO/WHO/UNU
  // 2004 PAL bands: 1.4 to 1.69 sedentary or light, 1.7 to 1.99 active, 2.0 to
  // 2.4 vigorous, with the commonly used 1.2 to 1.9 multipliers), plus the
  // phase's change. A surplus of 300 kcal suits a lean gain of about 0.25 to
  // 0.5% of body weight a week (Iraki et al. 2019); 400 kcal below balance is
  // a moderate cut. Protein in g per kg of body weight, inside the 1.6 to 2.2
  // range of Jäger et al. 2017, higher in a cut to keep muscle.
  estimate: {
    activityFactors: { sedentary: 1.2, light: 1.375, moderate: 1.55, high: 1.725, veryHigh: 1.9 },
    phaseKcal: { bulk: 300, maintain: 0, cut: -400 },
    proteinGPerKg: { bulk: 2.0, maintain: 1.8, cut: 2.2 },
    // Where the calculator's steppers start before any answer: a lifter of 22,
    // 170 cm and 65 kg; and one tap on them.
    start: { ageYears: 22, heightCm: 170, weightKg: 65 },
    step: { heightCm: 1, weightKg: 0.5 },
  },
  // When the goal weight is reached (M4-26). The pace is that of the last four
  // weeks and needs three of them: in a shorter span water and food in the gut
  // outweigh the tissue gained. `weightRate` also asks for eight weigh-ins.
  // Past a year the pace has changed long before.
  // Without a goal the sheet starts 5% from the average: four to five months at
  // the slowest rate of a bulk, far enough to see and near enough to believe.
  weightGoal: { rateDays: 28, rateMinSpanDays: 20, maxDaysAhead: 365, suggestPct: 5, stepKg: 0.5 },
  // Energy target calibration (M4-11, "Energy calibration" in
  // docs/design/progress.md). The weight trend is the least-squares slope of the
  // daily weights of the last `days` days, today included; it needs
  // `minWeighIns` weigh-ins at least `minSpanDays` apart (so the latest is
  // within the last week). The food log is the `days` days before today, of which
  // `minLoggedDays` must be full days (`fullDay`). Intake more than
  // `followKcal` short of the target in the needed direction means the target was not eaten, so it
  // is not changed. A suggestion moves the target by `stepKcal`, from the
  // target or from the intake when that is already past it, rounded to
  // `roundKcal`. Targets set within the last `days` days are left to settle.
  energyCalibration: {
    days: 21,
    minWeighIns: 8,
    minSpanDays: 14,
    minLoggedDays: 10,
    followKcal: 150,
    stepKcal: 150,
    roundKcal: 50,
  },
  // Body weight (M4-02). The trend is the average of the weigh-ins of the seven
  // days ending on each weigh-in; it, the weekly rate and the target range are
  // shown once this many weigh-ins exist. Target rates are % of body weight a
  // week: 0.25 to 0.5 for a lean gain (Iraki et al. 2019, off-season
  // recommendations for bodybuilders), 0.5 to 1 for a cut (Helms et al. 2014,
  // contest preparation), and within the gain's lower bound either side to
  // maintain.
  bodyWeight: {
    trendMinWeighIns: 7,
    // A week's figure is called an average from two weigh-ins; one is a reading.
    averageMinWeighIns: 2,
    // From the eighth day without a weigh-in, the week that the average covers
    // holds none, so its verdict no longer speaks of now. Someone who weighs
    // in once a week is on day seven when the next one is due.
    currentForDays: 7,
    // One tap on the weigh-in sheet's steppers: kg, body fat %, muscle kg.
    step: { weightKg: 0.1, bodyFatPct: 0.1, skeletalMuscleKg: 0.1 },
    // Where the optional scan fields start before a first scan: a lean young
    // man's body fat, and skeletal muscle as a share of body weight (about 45%
    // in InBody results for trained men). The user corrects both from their result sheet.
    scanStart: { bodyFatPct: 15, skeletalMuscleShare: 0.45 },
    // A new weigh-in this far from the average around it is asked about before
    // it is saved: 4% (2.6 kg at 64 kg) is beyond a day's swing from food, water
    // and clothes, and 1% a week is the fastest change a phase aims for.
    farFromAveragePct: { base: 4, perWeek: 1 },
    // How many weeks before the latest weigh-in the weight chart's target range covers.
    targetRangeWeeks: 4,
    targetRatePct: {
      bulk: { min: 0.25, max: 0.5 },
      maintain: { min: -0.25, max: 0.25 },
      cut: { min: -1, max: -0.5 },
    },
    // From this change a week against the phase's direction, the weight moves
    // the wrong way instead of too slowly. Less is what maintaining calls
    // steady: water and food alone move a weekly average that much.
    wrongWayPct: 0.25,
  },
  // Body circumferences (M4-18). `firstSites` are offered before anything has
  // been measured; `startCm` is where a site's stepper starts the first time,
  // round values near a lean young man's that the tape then corrects.
  bodyMeasurement: {
    stepCm: 0.5,
    firstSites: ['chest', 'leftArm', 'rightArm', 'waist'],
    startCm: {
      shoulders: 110,
      chest: 90,
      leftArm: 30,
      rightArm: 30,
      waist: 75,
      hips: 90,
      leftThigh: 50,
      rightThigh: 50,
      leftCalf: 35,
      rightCalf: 35,
    },
  },
  // Is the gain muscle (M9-11): the measuring days of the last `days` days, the
  // first and the last at least `minSpanDays` apart, each with `minWeighIns`
  // weigh-ins within `weighInDays` days. `untrainedWaistCmPerKg`: 24 sedentary
  // lean young men (60 kg) overfed for 100 days gained 8.1 kg, two thirds of it
  // fat, and 9 cm of waist (Bouchard et al. 1990,
  // doi:10.1056/NEJM199005243222101); Japanese men lost 3.45 cm with 3 kg
  // (Miyatake et al. 2007, doi:10.1265/ehpm.12.220). A waist that grew at most
  // `muscleShare` of that points to muscle when an arm or the chest grew too;
  // from `waistShare` it grew about as it does without training. Our choices,
  // set against the tape: one person repeating a waist measurement is off by
  // 0.7 cm at best (Verweij et al. 2013, doi:10.1017/S1368980012002741), so
  // under `minGainKg` the two cannot be told apart, and a limb or chest must
  // grow by `armGrewCm` or `chestGrewCm` to count. From `lossKg` down the weight
  // fell, so there is no gain to ask about; less is a day's water.
  gainVerdict: {
    days: 84,
    minSpanDays: 28,
    weighInDays: 3,
    minWeighIns: 2,
    growthSites: ['leftArm', 'rightArm', 'chest'],
    untrainedWaistCmPerKg: 1.1,
    minGainKg: 1.5,
    lossKg: 0.5,
    muscleShare: 0.5,
    waistShare: 0.8,
    armGrewCm: 0.5,
    chestGrewCm: 1,
  },
  // Weekly sets per muscle group (M4-08, "Muscle map" in
  // docs/design/progress.md). A completed set other than a warm-up counts 1 for
  // the exercise's primary muscle and `secondaryShare` for each secondary
  // one: fractional counting of indirect sets fits the dose-response data
  // best (Pelland et al. 2024). Zones follow the bands Schoenfeld, Ogborn and
  // Krieger 2017 compared (under 5, 5 to 9, 10 or more weekly sets): low
  // below `effective`, effective below `target`, the target zone up to and
  // including `high`, then high, where more sets add little (Pelland et al.
  // 2024). A group under `effective` reads as low only when it was trained as
  // a primary muscle within the last `directDays` days.
  muscleVolume: {
    days: 7,
    directDays: 28,
    secondaryShare: 0.5,
    zones: { effective: 5, target: 10, high: 20 },
  },
  // Low-volume nudge (M5-03, "Muscle map" in docs/design/progress.md): a group
  // trained directly within `muscleVolume.directDays` that stayed under the
  // effective band in each of the last `weeks` seven-day windows.
  lowMuscle: { weeks: 2 },
  // Plateau verdict (M4-13, "Plateau verdict" in docs/design/progress.md). An
  // exercise's estimated 1RM (most reps for a bodyweight one) is flat when its best workout is at least
  // `flatDays` days old, at least `minWorkouts` workouts followed it without
  // beating it, and the latest was within `activeDays` days (a lift no longer
  // trained is not stuck). The suggestion reads the primary muscle's average
  // weekly sets over the plateau's span (from the day after the best) against
  // the muscle volume zones: under the target zone add `addSets` sets a week;
  // over it take a lighter week (`lighterWeek` below). Inside the zone, when every working set of
  // the last `stuckWorkouts` workouts stopped at the bottom of the plan's rep
  // range, the weight drops by `dropShare` to build back up; otherwise a
  // lighter week too, as enough sets that stopped paying off point to fatigue.
  plateau: {
    flatDays: 21,
    minWorkouts: 3,
    activeDays: 14,
    addSets: 2,
    stuckWorkouts: 2,
    dropShare: 0.1,
  },
  // The lighter week (M9-10): for `days` days, about one round of a usual
  // plan, every exercise keeps its weight and does `share` of its sets. The
  // deload consensus of Bell et al. 2023 agrees on fewer sets and allows the
  // weight to stay; a week and half the sets are the common practice.
  lighterWeek: { days: 7, share: 0.5 },
  // Advice into the plan (M9-06): the extra sets a week go to the current
  // plan's exercises for the muscle, at most `perExercise` more than lately
  // done each over `exercises` exercises, and none past `maxSets` sets of one exercise: more
  // than a few hard sets of one lift in a session add little, so the rest is
  // better spent on another exercise. Planned sets not trained yet that cover
  // `pendingShare` of the extra sets are done first, before more are added.
  planSets: { perExercise: 2, exercises: 2, maxSets: 5, pendingShare: 0.5 },
  // Does the plan fit (M9-14): the groups named even when a plan has no exercise
  // for them, the ones every plan template trains, and the days a week a short
  // plan is taken to be trained until the user's own frequency is known.
  planFit: {
    mainGroups: ['chest', 'back', 'shoulders', 'quads', 'hamstrings'],
    assumedDaysPerWeek: 3,
  },
  // Swapping an exercise mid-workout (M9-08): how many exercises are offered,
  // and the points each earns for moving like the one it replaces (its share of
  // common secondary muscles), for having been trained before, and for using
  // other equipment than the one that is taken. A similar movement weighs more
  // than having been trained, so a press is not answered with a familiar fly.
  // `repeatedEquipment` is taken off when the list already offers that equipment.
  exerciseSwap: {
    options: 3,
    score: { movement: 3, trained: 2, otherEquipment: 1.5, repeatedEquipment: 1 },
  },
  // Strength standing (M8, ADR-0006): the fewest lifters a body-weight band of
  // the norms table may hold before it joins its neighbour. Its 5th and 95th
  // percentiles then rest on at least ten lifters each.
  strengthNormsMinCell: 200,
  // The standing itself: the best estimated 1RM of the last `days` days, against
  // a body weight of the last `weighInDays` days. A set of at most `fewReps`
  // reps gives the closest estimate (ADR-0006), so the best of those is used
  // when it reaches `fewRepsShare` of the best from any set. Below that it was
  // a tired last set or an easy one, not what the user can lift.
  strengthStanding: { days: 56, fewReps: 5, fewRepsShare: 0.95, weighInDays: 14 },
  // The volume page's weekly bars: how many weeks are drawn, and how many full
  // weeks before the current one the average hairline covers.
  weeklyVolume: { weeks: 12, averageWeeks: 8, minAverageWeeks: 2 },
  // Weekly report (M5-06): a logged day is on target when it met the protein
  // target and its energy was on the phase's side of the energy target, or
  // within `kcalTolerance` of it (either side when maintaining). The report
  // is written only for a week with a finished workout or a logged meal.
  // The job runs on Mondays at `runsAtUtc`, 08:00 in Malaysia
  // (infra/modules/scheduler). From `lighterShare` of its workouts in a lighter
  // week, the fewer sets were the plan, so the report says that in a fixed line.
  weeklyReport: { kcalTolerance: 0.05, lighterShare: 0.5, runsAtUtc: '00:00:00.000Z' },
  // "Since day one" (M7-09, docs/design/journey.md). Day one is the first
  // finished workout; weigh-ins up to `weighInLeadDays` before it count as its
  // weight. The first week is compared with the last seven days only once
  // they no longer overlap (`compareMinDays`); the `foodHabitDays` days around
  // each tell which of its days were fully logged (`fullDays`), since one week
  // is too short to show how many meals are usual; the weekly report reads as
  // many days up to its Sunday (`reportFoodStart`). The strength section lists up
  // to `lifts` exercises with at least `liftMinWorkouts` workouts. A week
  // continues the streak with at least `streakWorkouts` workouts (three full
  // body sessions a week is the usual beginner frequency).
  journey: {
    weighInLeadDays: 7,
    compareMinDays: 14,
    foodHabitDays: 28,
    lifts: 5,
    liftMinWorkouts: 2,
    streakWorkouts: 3,
  },
  // Milestones on the same page: workout counts, whole weeks of the streak,
  // each `weightGainStepKg` of the seven-day average above day one (only
  // while gaining), and each `liftStepKg` of a lift's estimated 1RM.
  milestones: {
    workouts: [10, 25, 50, 100, 150, 200, 300, 500],
    streakWeeks: [4, 8, 12, 26, 52],
    weightGainStepKg: 1,
    liftStepKg: 10,
  },
  // "换个说法" on the same page (M7-10): one fact at a time from the user's
  // eligible templates, never one of the last `noRepeat` shown. A unit grid
  // draws at most `maxCells` cells, choosing the smallest `cellSizes` step
  // that fits. A gap between two sets of a workout longer than `restMaxS` is
  // a break, not a rest, and is left out of the rest time. A start-time habit
  // needs `habitShare` of at least `habitMinWorkouts` workouts.
  funFacts: {
    noRepeat: 8,
    maxCells: 60,
    cellSizes: [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000],
    restMaxS: 600,
    habitShare: 0.6,
    habitMinWorkouts: 6,
  },
  // "它对你的了解" (M9-01): what the rules work out from the user's own log.
  // Usual training days: the weekdays trained in at least `dayShare` of the
  // last `dayWeeks` full weeks, once there are `dayMinWeeks` full weeks since
  // the first workout. Usual start: the median of the last `startWorkouts`
  // starts once there are `startMinWorkouts`, steady when `startSteadyShare`
  // of them lie within `startSteadyHours` of it. Rest: the gap between two
  // working sets of one slot less `repS` a rep of the later set (a 2-0-1
  // tempo), from the last `restWorkouts` workouts, needing `restMinGaps` gaps;
  // a change is suggested when the median differs from the planned rest by
  // `restChangeS` and `restChangeShare` of it, rounded to `restRoundS`. Lift
  // pace: the trend of each lift's estimated 1RM over the last `paceWeeks`
  // weeks, for lifts with `paceMinPoints` workouts spanning `paceMinDays`.
  learnedFacts: {
    dayWeeks: 8,
    dayMinWeeks: 3,
    dayShare: 0.5,
    startWorkouts: 20,
    startMinWorkouts: 6,
    startSteadyHours: 1,
    startSteadyShare: 0.6,
    repS: 3,
    restWorkouts: 10,
    restMinGaps: 20,
    restChangeS: 30,
    restChangeShare: 0.2,
    restRoundS: 15,
    paceWeeks: 12,
    paceMinPoints: 4,
    paceMinDays: 28,
    // Maintenance energy: the mean intake of the finished full days (`fullDay`) in
    // the last `energyDays` days, less the weight trend over them at
    // `kcalPerKg`, once there are `energyMinFoodDays` of them and the trend
    // holds (`weightRate`). 7700 kcal a kg is the usual rule of thumb for body
    // weight change (Hall 2008, Int J Obes 32:573), an average over fat and
    // lean tissue. Weekend protein compares Saturday and Sunday with the
    // weekdays over the full days of the last `proteinDays` days, needing
    // `proteinMinWeekend` weekend days and `proteinMinWeekdays` weekdays. The usual
    // breakfast is the food in at least `breakfastShare` of the breakfasts of
    // the last `breakfastDays` days, from `breakfastMin` breakfasts.
    energyDays: 28,
    energyMinFoodDays: 14,
    kcalPerKg: 7700,
    proteinDays: 28,
    proteinMinWeekend: 4,
    proteinMinWeekdays: 8,
    breakfastDays: 30,
    breakfastMin: 8,
    breakfastShare: 0.5,
  },
} as const

// The things fun facts compare the user's figures with. Every value names
// its source; a food names its bundled food table entry, and the user's own
// edit of that entry, when there is one, replaces its figures.
export const funFactReferences = {
  myviKg: {
    value: 1025,
    source: 'Perodua Myvi 1.5 AV (D51A) kerb weight, paultan.org car specifications',
  },
  boeing737Kg: {
    value: 41412,
    source:
      'Boeing 737-800 operating empty weight, Boeing 737NG Airplane Characteristics for Airport Planning, rev. C, section 2.1.3',
  },
  barbellKg: {
    value: 20,
    source: "Men's barbell, IWF Technical and Competition Rules & Regulations",
  },
  platesKg: {
    value: [20, 15, 10, 5, 2.5, 1.25],
    source:
      'Disc weights of the IWF Technical and Competition Rules & Regulations, with the 1.25 kg disc of common gym sets',
  },
  litreOfWaterKg: {
    value: 1,
    source:
      'One litre of water has a mass of about 1 kg (BIPM SI Brochure, 9th edition, the litre)',
  },
  batuCavesSteps: {
    value: 272,
    source: 'The 272 steps up to the Temple Cave at Batu Caves (Wikipedia, "Batu Caves")',
  },
  footballMatchMin: {
    value: 90,
    source: 'Two halves of 45 minutes, IFAB Laws of the Game, Law 7',
  },
  egg: {
    tableId: 'usda-173424',
    grams: 50,
    proteinPer100G: 12.6,
    kcalPer100G: 155,
    source: 'USDA FoodData Central 173424 (egg, whole, hard-boiled); one large egg is 50 g',
  },
  chickenBreast: {
    tableId: 'usda-171477',
    grams: 1000,
    proteinPer100G: 31,
    kcalPer100G: 165,
    source: 'USDA FoodData Central 171477 (chicken breast, meat only, roasted)',
  },
  riceBowl: {
    tableId: 'myfcd-101014',
    grams: 158.8,
    proteinPer100G: 2.3,
    kcalPer100G: 130,
    source: 'MyFCD 101014 (rice, cooked); one bowl of 10.5 × 5.3 cm is 158.8 g',
  },
  nasiLemak: {
    tableId: 'myfcd-221019',
    grams: 230,
    proteinPer100G: 4.2,
    kcalPer100G: 169,
    source: 'MyFCD 221019 (rice, coconut milk, nasi lemak); one plate is 230 g',
  },
} as const

// Sync limits (ADR-0003), shared so the client batches to what the server accepts.
export const adminConfig = {
  // The limits the admin page offers for one account; the first is the default.
  limitChoicesMb: [50, 100, 200],
  // Days of requests and errors the page shows.
  trafficDays: 14,
  // The owner's days. Malaysia has no daylight saving time.
  timeZone: 'Asia/Kuala_Lumpur',
  // From this share of its limit an account's space is shown as nearly full.
  nearLimitShare: 0.8,
  // Days after the owner declined a request for AI until the user may ask again.
  aiAskAgainDays: 30,
  // What Neon's free plan stores for one branch.
  databaseMaxBytes: 1_000_000_000,
} as const

export const syncConfig = {
  // Rows in one push request.
  pushBatchMax: 200,
  // Queued changes the device reads at a time to fill a push. Larger than a
  // batch, since a row changed several times has an entry for each change.
  outboxReadMax: 400,
  // Rows in one pull page.
  pullPageMax: 500,
  // How far a row's `updatedAt` may be ahead of the server clock. Phone clocks
  // are set from the network and are seconds off at most; a larger lead is a
  // wrong clock, whose rows would otherwise win every later conflict.
  clockSkewMs: 5 * 60 * 1000,
  // A failed sync retries after this delay, doubled after each further failure
  // up to the maximum; a returning connection or the app coming to the
  // foreground tries again at once.
  retryBaseMs: 5 * 1000,
  retryMaxMs: 5 * 60 * 1000,
  // What one account can hold in MB (millions of bytes), as the summed size of its synced rows in Postgres;
  // indexes add about 70%. The sample log takes 1.2 MB a year, and four times
  // that rate still leaves ten years (measured 2026-12-29, M2-15).
  // `sync_state.limit_mb` replaces it for one account (M2-16).
  accountMbMax: 50,
  // How long the app waits after a change before backing it up, so the sets of
  // a workout logged in quick succession go in one push.
  pushDelayMs: 3 * 1000,
  // A backup that has kept failing this long puts a card on Today
  // ("Accounts and backup" in docs/design/accounts.md).
  needsUserAfterMs: 24 * 60 * 60 * 1000,
  // A row the server refused is sent again after this long, or at once by a
  // new release of the app (M2-13).
  resendRefusedAfterMs: 24 * 60 * 60 * 1000,
} as const
