'use strict';

/* =========================
   Дневник тренировок — локальное PWA без зависимостей
   ========================= */

const DATA_KEY = 'wt_data_v1';
const BACKUP_KEY = 'wt_data_backup_v1';
const TIMER_KEY = 'wt_timer_v1';
const AUTO_BACKUP_KEY = 'wt_auto_backup_v1';
const SECURE_KEY = 'wt_secure_v1';
const INSTALL_HINT_KEY = 'wt_install_hint_dismissed';
const PAGE_TITLE = 'Дневник тренировок';

const MUSCLE_GROUPS = [
  { id: 'upper_chest', label: 'Верх груди' },
  { id: 'mid_chest', label: 'Середина груди' },
  { id: 'lower_chest', label: 'Низ груди' },
  { id: 'lats', label: 'Широчайшие' },
  { id: 'traps', label: 'Трапеции' },
  { id: 'rhomboids', label: 'Ромбовидные' },
  { id: 'teres_major', label: 'Большая круглая (спина)' },
  { id: 'front_delt', label: 'Передняя дельта' },
  { id: 'side_delt', label: 'Средняя дельта' },
  { id: 'rear_delt', label: 'Задняя дельта' },
  { id: 'biceps', label: 'Бицепс' },
  { id: 'triceps', label: 'Трицепс' },
  { id: 'quads', label: 'Квадрицепс' },
  { id: 'hamstrings', label: 'Задняя поверхность бедра' },
  { id: 'glutes', label: 'Ягодицы' },
  { id: 'calves', label: 'Икры' },
  { id: 'abs', label: 'Пресс' },
  { id: 'forearms', label: 'Предплечья' }
];
const UNGROUPED = { id: 'none', label: 'Без группы' };
const GROUP_LABELS = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g.id, g.label]));
GROUP_LABELS[UNGROUPED.id] = UNGROUPED.label;

const DELT_IDS = ['front_delt', 'side_delt', 'rear_delt'];
// Старые общие группы разворачиваются в анатомические части без потери истории.
const LEGACY_GROUP_MAP = {
  shoulders: DELT_IDS,
  chest: ['upper_chest', 'mid_chest', 'lower_chest'],
  back: ['lats', 'traps', 'rhomboids', 'teres_major']
};
const LEGACY_PRIMARY_MAP = {
  shoulders: 'front_delt', chest: 'mid_chest', back: 'lats'
};
// В недельном объёме каждая основная мышца считается за полный подход,
// а остальные задействованные — за полподхода: косвенная работа не раздувает объём.
const SECONDARY_VOLUME_FACTOR = 0.5;

// Стартовые цели недельного объёма. Части груди/спины считаются отдельно,
// потому что общая «грудь 9–15» не показывает, что весь объём ушёл в одну голову.
const VOLUME_TARGETS = {
  upper_chest: { min: 4, max: 10 }, mid_chest: { min: 6, max: 12 }, lower_chest: { min: 4, max: 8 },
  lats: { min: 9, max: 15 }, traps: { min: 6, max: 12 }, rhomboids: { min: 6, max: 12 },
  teres_major: { min: 4, max: 8 },
  front_delt: { min: 6, max: 12 }, side_delt: { min: 6, max: 12 }, rear_delt: { min: 6, max: 12 },
  biceps: { min: 6, max: 12 }, triceps: { min: 6, max: 12 },
  quads: { min: 6, max: 12 }, hamstrings: { min: 4, max: 9 }, glutes: { min: 4, max: 9 },
  calves: { min: 6, max: 12 }, abs: { min: 6, max: 12 }
};
const WEEKDAY_LABELS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

// Пресеты групповых дней: цели задаются в подходах на группу.
// erectors из ТЗ в текущей модели мышц отсутствует (разгибатели спины убраны),
// поэтому normalizeGroupTargets отбрасывает неизвестную группу при сохранении.
const GROUP_DAY_PRESETS = [
  { id: 'upper', name: 'Верх тела', targets: {
    upper_chest: 2, mid_chest: 3, lats: 4, rhomboids: 2,
    front_delt: 2, side_delt: 2, biceps: 3, triceps: 3
  } },
  { id: 'lower', name: 'Низ тела', targets: {
    quads: 4, hamstrings: 3, glutes: 3, calves: 2, abs: 3, erectors: 2
  } },
  { id: 'fullbody', name: 'Фулбоди', targets: {
    mid_chest: 3, lats: 3, quads: 3, hamstrings: 2, glutes: 2,
    front_delt: 1, biceps: 2, triceps: 2, abs: 2
  } }
];

// Замеры тела: значения хранятся в сантиметрах, вес — в килограммах, жир — в процентах.
const MEASURE_FIELDS = [
  { id: 'weight', label: 'Вес, кг', step: '0,1', graph: 'Вес' },
  { id: 'fat', label: 'Жир, %', step: '0,1', graph: 'Жир' },
  { id: 'waist', label: 'Талия, см', step: '0,1', graph: 'Талия' },
  { id: 'hips', label: 'Бёдра, см', step: '0,1', graph: 'Бёдра' },
  { id: 'chest', label: 'Грудь, см', step: '0,1', graph: 'Грудь' },
  { id: 'biceps', label: 'Бицепс, см', step: '0,1', graph: 'Бицепс' },
  { id: 'thigh', label: 'Бедро, см', step: '0,1', graph: 'Бедро' },
  { id: 'calf', label: 'Икра, см', step: '0,1', graph: 'Икра' },
  { id: 'shoulders', label: 'Плечи, см', step: '0,1', graph: 'Плечи' },
  { id: 'neck', label: 'Шея, см', step: '0,1', graph: 'Шея' }
];
const MEASURE_LABELS = Object.fromEntries(MEASURE_FIELDS.map((f) => [f.id, f.label]));
const MEASURE_GRAPH_FIELDS = MEASURE_FIELDS.filter((f) => f.graph);
// Разные замеры имеют разную частоту: вес можно писать еженедельно,
// полные обхваты — раз в 2–4 недели, и напоминания считаются раздельно.
const MEASUREMENT_ROUTINES = [
  { id: 'weight', label: 'Вес', fields: ['weight'], weeks: 1, options: [1, 2, 4] },
  { id: 'body', label: 'Полное тело', fields: MEASURE_FIELDS.map((f) => f.id), weeks: 4, options: [2, 3, 4] }
];
const MEASUREMENT_ROUTINE_IDS = MEASUREMENT_ROUTINES.map((r) => r.id);
const MAX_PHOTOS = 30;
const MAX_PHOTO_SOURCE = 15 * 1024 * 1024;
const MAX_PHOTO_STORED = 2 * 1024 * 1024;

// Темы: id пишется в data.settings.theme и в data-theme корневого элемента.
// meta — цвет системной плашки браузера и статус-бара.
const THEMES = [
  { id: 'system', label: 'Как в системе', meta: '#2563eb' },
  { id: 'light', label: 'Светлая', meta: '#2563eb' },
  { id: 'dark', label: 'Тёмная', meta: '#0b1120' },
  { id: 'sepia', label: 'Бежевая', meta: '#a14f2e' },
  { id: 'green', label: 'Зелёная', meta: '#157347' },
  { id: 'violet', label: 'Фиолетовая', meta: '#6d28d9' },
  { id: 'pink', label: 'Розовая', meta: '#db2777' },
  { id: 'beige', label: 'Песочная', meta: '#7c5f3d' },
  { id: 'ocean', label: 'Океан', meta: '#0e2b36' }
];
const THEME_IDS = new Set(THEMES.map((t) => t.id));

const EXERCISE_TYPES = [
  { id: 'weight', label: 'С весом' },
  { id: 'bodyweight', label: 'С весом тела (можно добавить пояс/блин)' },
  { id: 'timed', label: 'На время (секунды)' },
  { id: 'cardio', label: 'Кардио (минуты)' }
];

// Оборудование нужно, чтобы быстро найти замену, когда тренажёр занят.
// id хранится в библиотеке, подписи — только в интерфейсе.
const EQUIPMENT = [
  { id: 'any', label: 'Любое' },
  { id: 'barbell', label: 'Штанга' },
  { id: 'dumbbell', label: 'Гантели' },
  { id: 'machine', label: 'Тренажёр' },
  { id: 'cable', label: 'Блок' },
  { id: 'bodyweight', label: 'Свой вес' },
  { id: 'band', label: 'Резинка' },
  { id: 'cardio', label: 'Кардио' }
];

// Профиль кардио: равномерная работа, интервалы или подъёмы.
const CARDIO_PROFILES = [
  { id: 'steady', label: 'Ровно' },
  { id: 'intervals', label: 'Интервалы' },
  { id: 'hills', label: 'Подъёмы' }
];
function cardioProfileLabel(id) {
  return CARDIO_PROFILES.find((p) => p.id === id)?.label || '';
}

// Словарь для автоматической разметки старых и новых названий.
// Порядок важен: более конкретные шаблоны идут первыми.
const GROUP_DICTIONARY = [
  // Обратная бабочка — задняя дельта, а не грудная разметка «бабочки».
  { test: /обратн.*бабоч|reverse.*(fly|pec)|face.?pull|тяга.*лиц/i,
    groups: ['rear_delt', 'rhomboids', 'traps'], primaries: ['rear_delt', 'rhomboids'] },
  // Грудь: сначала наклон/деклин, затем горизонтальные жимы и общие названия.
  { test: /брусь|parallel/i, groups: ['lower_chest', 'mid_chest', 'triceps'], primaries: ['lower_chest'] },
  // «Наклон» отдельно означает наклон скамьи, а не любое движение «в наклоне»:
  // тяга гантели в наклоне — это спина, а не верх груди.
  { test: /жим.*наклон|наклон.*жим|инклайн|incline|верхн.*груд|верх.*груд|upper.*chest/i,
    groups: ['upper_chest', 'mid_chest', 'front_delt', 'triceps'], primaries: ['upper_chest', 'front_delt'] },
  { test: /деклин|decline|нижн.*груд|низ.*груд|lower.*chest/i,
    groups: ['lower_chest', 'mid_chest', 'triceps'], primaries: ['lower_chest'] },
  { test: /жим.*(л[её]ж|леж)|bench|flat|горизонт/i,
    groups: ['mid_chest', 'upper_chest', 'front_delt', 'triceps'], primaries: ['mid_chest', 'front_delt'] },
  { test: /отжима|push.?up/i,
    groups: ['mid_chest', 'upper_chest', 'front_delt', 'triceps'], primaries: ['mid_chest', 'upper_chest'] },
  { test: /развед.*(рук.*(груд|леж|блок)|груд|блок)|бабоч|pec.?deck|fly/i,
    groups: ['mid_chest', 'upper_chest', 'front_delt'], primaries: ['mid_chest'] },
  { test: /жим.*(ног|ногам|ногами)|жим ног|leg.?press/i, groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads'] },
  // Спина: становая — ягодицы и широчайшие, тяги — широчайшие и лопаточные мышцы.
  { test: /станова|станов|дедлифт|deadlift/i,
    groups: ['glutes', 'quads', 'hamstrings', 'lats', 'traps'], primaries: ['glutes', 'lats'] },
  { test: /гиперэкстенз|разгибан.*(спин|тулов)|hyperextension/i,
    groups: ['glutes', 'hamstrings', 'lats'], primaries: ['glutes'] },
  { test: /шраг|трапец|shrug/i, groups: ['traps'], primaries: ['traps'] },
  { test: /тяга.*(гантел|нижн|горизонт|сидя)|гребл|row/i,
    groups: ['rhomboids', 'lats', 'traps', 'teres_major', 'biceps'], primaries: ['rhomboids', 'lats'] },
  { test: /подтяг|pull.?up|тяга.*(верхн|блок)|lat.?pulldown|широчайш|lat\b/i,
    groups: ['lats', 'teres_major', 'rhomboids', 'biceps'], primaries: ['lats'] },
  { test: /к подбородк|upright.?row/i,
    groups: ['traps', 'side_delt', 'rear_delt', 'biceps', 'forearms'], primaries: ['traps', 'side_delt'] },
  { test: /присед|squat/i, groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads'] },
  { test: /выпад|lung/i, groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads'] },
  { test: /разгибан.*ног|extension/i, groups: ['quads'], primaries: ['quads'] },
  { test: /сгибан.*ног|leg.?curl/i, groups: ['hamstrings'], primaries: ['hamstrings'] },
  // Разведения и работа назад — отдельные головы дельты, их не смешиваем с жимами.
  { test: /задн.*(дельт|плеч)|rear.?delt|обратн.*развед|развед.*назад|face.?pull|тяга.*лиц/i,
    groups: ['rear_delt', 'rhomboids', 'traps'], primaries: ['rear_delt', 'rhomboids'] },
  { test: /развед.*рук|lateral.?raise|боков.*(press|жим)|махи.*рук/i, groups: ['side_delt'], primaries: ['side_delt'] },
  { test: /передн.*дельт|front.?delt/i, groups: ['front_delt'], primaries: ['front_delt'] },
  // Жим над головой — передняя дельта задаёт движение, средняя помогает.
  { test: /жим.*(голов|над|сидя|армейск|military|overhead)|плеч|дельта/i,
    groups: ['front_delt', 'side_delt', 'triceps'], primaries: ['front_delt', 'side_delt'] },
  // Румынская тяга — это в первую очередь задняя поверхность бедра и ягодицы,
  // а не «тяга» для спины.
  { test: /румынск|rumanian|romanian/i, groups: ['hamstrings', 'glutes'], primaries: ['hamstrings'] },
  { test: /тяга/i, groups: ['lats', 'rhomboids', 'traps', 'biceps'], primaries: ['lats'] },
  { test: /трицепс|французск|french.*press|разгибан.*рук|жим.*узким|узким.*хватом/i, groups: ['triceps'], primaries: ['triceps'] },
  { test: /бицепс|сгибан.*рук|подъ[её]м.*рук/i, groups: ['biceps'], primaries: ['biceps'] },
  { test: /икр|на носк|подъ[её]м.*носк/i, groups: ['calves'], primaries: ['calves'] },
  { test: /пресс|скручиван|планк|crunch/i, groups: ['abs'], primaries: ['abs'] },
  { test: /предплеч/i, groups: ['forearms'], primaries: ['forearms'] },
  { test: /ягод|glute/i, groups: ['glutes'], primaries: ['glutes'] },
  { test: /задн.*бедр|бицепс бедра|hamstring/i, groups: ['hamstrings'], primaries: ['hamstrings'] },
  { test: /квадрицепс|бедро|quad/i, groups: ['quads'], primaries: ['quads'] },
  { test: /спин|back/i,
    groups: ['lats', 'traps', 'rhomboids', 'teres_major'], primaries: ['lats'] },
  { test: /груд|chest/i, groups: ['mid_chest', 'upper_chest', 'lower_chest'], primaries: ['mid_chest'] }
];

// Готовые упражнения с выверенной разметкой: каталог можно добавить в свою библиотеку
// одной кнопкой, а точное совпадение названия сразу подставляет правильные мышцы.
const EXERCISE_CATALOG = [
  // Грудь
  { name: 'Жим штанги лёжа', groups: ['mid_chest', 'upper_chest', 'front_delt', 'triceps'], primaries: ['mid_chest', 'front_delt'] },
  { name: 'Жим гантелей лёжа', groups: ['mid_chest', 'upper_chest', 'front_delt', 'triceps'], primaries: ['mid_chest', 'front_delt'] },
  { name: 'Жим штанги на наклонной скамье', groups: ['upper_chest', 'mid_chest', 'front_delt', 'triceps'], primaries: ['upper_chest', 'front_delt'] },
  { name: 'Жим гантелей на наклонной скамье', groups: ['upper_chest', 'mid_chest', 'front_delt', 'triceps'], primaries: ['upper_chest', 'front_delt'] },
  { name: 'Отжимания', groups: ['mid_chest', 'upper_chest', 'front_delt', 'triceps'], primaries: ['mid_chest', 'upper_chest'] },
  { name: 'Бабочка', groups: ['mid_chest', 'upper_chest', 'front_delt'], primaries: ['mid_chest'] },
  { name: 'Разведение в блоке', groups: ['mid_chest', 'upper_chest', 'front_delt'], primaries: ['mid_chest'] },
  { name: 'Разведение гантелей лёжа', groups: ['mid_chest', 'upper_chest', 'front_delt'], primaries: ['mid_chest'] },
  { name: 'Кроссовер', groups: ['mid_chest', 'lower_chest', 'front_delt'], primaries: ['mid_chest'] },
  // Спина
  { name: 'Подтягивания', groups: ['lats', 'teres_major', 'rhomboids', 'traps', 'biceps', 'forearms'], primaries: ['lats'] },
  { name: 'Тяга верхнего блока', groups: ['lats', 'teres_major', 'rhomboids', 'biceps'], primaries: ['lats'] },
  { name: 'Тяга нижнего блока', groups: ['lats', 'rhomboids', 'traps', 'teres_major', 'biceps'], primaries: ['lats'] },
  { name: 'Тяга штанги в наклоне', groups: ['lats', 'rhomboids', 'traps', 'teres_major', 'biceps'], primaries: ['lats', 'rhomboids'] },
  { name: 'Тяга гантели в наклоне', groups: ['lats', 'rhomboids', 'traps', 'teres_major', 'biceps'], primaries: ['lats', 'rhomboids'] },
  { name: 'Разноимённая горизонтальная тяга', groups: ['lats', 'rhomboids', 'traps', 'teres_major', 'biceps'], primaries: ['lats', 'rhomboids'] },
  { name: 'Разноимённая тяга верха', groups: ['lats', 'rhomboids', 'traps', 'teres_major', 'biceps'], primaries: ['rhomboids', 'traps', 'lats'] },
  { name: 'Тяга Т-образной штанги', groups: ['lats', 'rhomboids', 'traps', 'teres_major', 'biceps'], primaries: ['lats', 'rhomboids'] },
  { name: 'Тяга штанги к подбородку', groups: ['traps', 'side_delt', 'rear_delt', 'biceps', 'forearms'], primaries: ['traps', 'side_delt'] },
  { name: 'Шраги', groups: ['traps'], primaries: ['traps'] },
  { name: 'Обратная бабочка', groups: ['rear_delt', 'rhomboids', 'traps'], primaries: ['rear_delt', 'rhomboids'] },
  { name: 'Становая тяга', groups: ['glutes', 'quads', 'hamstrings', 'lats', 'traps'], primaries: ['glutes', 'lats'] },
  { name: 'Румынская тяга', groups: ['hamstrings', 'glutes', 'lats', 'traps'], primaries: ['hamstrings'] },
  { name: 'Гиперэкстензия', groups: ['glutes', 'hamstrings', 'lats'], primaries: ['glutes'] },
  // Плечи
  { name: 'Жим штанги из-за головы сидя', groups: ['front_delt', 'side_delt', 'rear_delt', 'triceps'], primaries: ['side_delt', 'front_delt'] },
  { name: 'Жим гантелей сидя', groups: ['front_delt', 'side_delt', 'triceps'], primaries: ['front_delt', 'side_delt'] },
  { name: 'Разноимённый жим в блоке на плечи', groups: ['front_delt', 'side_delt', 'triceps'], primaries: ['front_delt', 'side_delt'] },
  { name: 'Жим штанги над головой', groups: ['front_delt', 'side_delt', 'triceps'], primaries: ['front_delt', 'side_delt'] },
  { name: 'Разведение гантелей в стороны', groups: ['side_delt'], primaries: ['side_delt'] },
  { name: 'Тяга лица', groups: ['rear_delt', 'rhomboids', 'traps'], primaries: ['rear_delt', 'rhomboids'] },
  // Руки
  { name: 'Подъём штанги на бицепс', groups: ['biceps', 'forearms'], primaries: ['biceps'] },
  { name: 'Гантели на бицепс', groups: ['biceps', 'forearms'], primaries: ['biceps'] },
  { name: 'Бицепс на блоке', groups: ['biceps', 'forearms'], primaries: ['biceps'] },
  { name: 'Молотковые гантели', groups: ['biceps', 'forearms'], primaries: ['forearms', 'biceps'] },
  { name: 'Французский жим', groups: ['triceps'], primaries: ['triceps'] },
  { name: 'Трицепс на блоке', groups: ['triceps'], primaries: ['triceps'] },
  { name: 'Разгибание рук в блоке', groups: ['triceps'], primaries: ['triceps'] },
  { name: 'Жим узким хватом', groups: ['triceps', 'mid_chest', 'front_delt'], primaries: ['triceps'] },
  // Ноги
  { name: 'Присед со штангой', groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads'] },
  { name: 'Болгарский присед', groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads'] },
  { name: 'Выпады с гантелями', groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads'] },
  { name: 'Жим ногами', groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads'] },
  { name: 'Жим ногами в тренажёре', groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads'] },
  { name: 'Разгибание ног сидя в блоке', groups: ['quads'], primaries: ['quads'] },
  { name: 'Сгибание ног лёжа на животе', groups: ['hamstrings'], primaries: ['hamstrings'] },
  { name: 'Подъём на носки', groups: ['calves'], primaries: ['calves'] },
  // Корпус
  { name: 'Скручивания', groups: ['abs'], primaries: ['abs'] },
  { name: 'Планка', groups: ['abs'], primaries: ['abs'], type: 'timed' },
  // Кардио: повторений нет, длительность вводится в минутах (внутри хранится в секундах).
  { name: 'Бег на беговой дорожке', groups: ['quads', 'hamstrings', 'glutes', 'calves'], primaries: ['quads', 'calves'], type: 'cardio', durationSec: 120 },
  { name: 'Ходьба на беговой дорожке', groups: ['quads', 'glutes', 'calves'], primaries: ['quads', 'calves'], type: 'cardio', durationSec: 180 },
  { name: 'Бег на улице', groups: ['quads', 'hamstrings', 'glutes', 'calves'], primaries: ['quads', 'calves'], type: 'cardio', durationSec: 600 },
  { name: 'Ходьба', groups: ['quads', 'glutes', 'calves'], primaries: ['quads', 'calves'], type: 'cardio', durationSec: 600 },
  { name: 'Велотренажёр', groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads', 'glutes'], type: 'cardio', durationSec: 300 },
  { name: 'Велосипед на улице', groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads', 'glutes'], type: 'cardio', durationSec: 900 },
  { name: 'Эллиптический тренажёр', groups: ['quads', 'glutes', 'hamstrings', 'rear_delt'], primaries: ['quads', 'glutes'], type: 'cardio', durationSec: 300 },
  { name: 'Гребной тренажёр', groups: ['lats', 'rhomboids', 'traps', 'quads', 'glutes'], primaries: ['lats', 'quads'], type: 'cardio', durationSec: 300 },
  { name: 'Степпер', groups: ['quads', 'glutes', 'calves'], primaries: ['quads', 'glutes'], type: 'cardio', durationSec: 240 },
  { name: 'Прыжки со скакалкой', groups: ['calves', 'quads'], primaries: ['calves'], type: 'cardio', durationSec: 120 },
  { name: 'Прыжки «джампинг джекс»', groups: ['side_delt', 'quads', 'calves'], primaries: ['quads', 'side_delt'], type: 'cardio', durationSec: 120 },
  { name: 'Берпи', groups: ['quads', 'glutes', 'mid_chest', 'front_delt', 'abs'], primaries: ['quads', 'front_delt'], type: 'cardio', durationSec: 120 },
  { name: 'Плавание', groups: ['lats', 'rhomboids', 'traps', 'rear_delt'], primaries: ['lats', 'rear_delt'], type: 'cardio', durationSec: 600 }
];

function guessEquipment(name, type = 'weight') {
  const s = String(name || '').toLowerCase();
  if (itemType({ type }) === 'cardio') return 'cardio';
  if (/резин|эспандер|band/i.test(s)) return 'band';
  if (/блок|кроссовер|канат/i.test(s)) return 'cable';
  if (/тренаж[её]р|жим ног|педаль/i.test(s)) return 'machine';
  if (/штанга|гриф|штанг/i.test(s)) return 'barbell';
  if (/гантел/i.test(s)) return 'dumbbell';
  if (/подтяг|отжима|плаунк|скручиван|выпад|присед с весом тела|свой вес/i.test(s)) return 'bodyweight';
  return 'any';
}
EXERCISE_CATALOG.forEach((e) => { e.equipment = e.equipment || guessEquipment(e.name, e.type); });

// Разминка перед основной тренировкой: суставы, мышцы и сухожилия.
// Длительность их тоже задаётся в секундах и показывается как «N мин».
const WARMUP_CATALOG = [
  { id: 'warm-neck', name: 'Суставная гимнастика: шея и плечи', durationSec: 60, note: 'Мягкие повороты и наклоны без рывков' },
  { id: 'warm-arms', name: 'Круговые движения руками', durationSec: 45, note: 'Вперёд и назад, амплитуда полная' },
  { id: 'warm-wrists', name: 'Разогрев кистей и запястий', durationSec: 45, note: 'Вращения и лёгкое потягивание' },
  { id: 'warm-hips', name: 'Вращение тазобедренных суставов', durationSec: 60, note: 'Тазом в обе стороны, без боли' },
  { id: 'warm-ankles', name: 'Голеностоп и ахиллово сухожилие', durationSec: 60, note: 'Вращения стоп и подъёмы на носки' },
  { id: 'warm-squat', name: 'Разогрев ног с весом тела', durationSec: 60, note: 'Неглубокие приседания для квадрицепсов и ягодиц' },
  { id: 'warm-lunge', name: 'Выпады с весом тела', durationSec: 60, note: 'Шаг вперёд, колено по направлению стопы' },
  { id: 'warm-band', name: 'Разогрев плеч с резинкой', durationSec: 60, note: 'Внешние вращения и тяга лопаток' },
  { id: 'warm-jump', name: 'Лёгкие прыжки / скакалка', durationSec: 60, note: 'Разогрев стоп и сухожилий' },
  { id: 'warm-plank', name: 'Планка — активация корпуса', durationSec: 30, note: 'Спина прямая, дыхание ровное' }
];

function catalogByName(name) {
  const key = String(name || '').trim().toLowerCase();
  return EXERCISE_CATALOG.find((e) => e.name.toLowerCase() === key) || null;
}

function catalogNameKey(name) { return String(name || '').trim().toLowerCase(); }
function isCatalogDeclined(name) { return (data.declinedExercises || []).includes(catalogNameKey(name)); }
// Каталог, которого ещё нет в библиотеке и который пользователь не исключил.
function catalogMissing() {
  return EXERCISE_CATALOG.filter((e) =>
    !data.exercises.some((x) => catalogNameKey(x.name) === catalogNameKey(e.name)) &&
    !isCatalogDeclined(e.name));
}

function catalogFields(ex) {
  return {
    groups: [...ex.groups], primaries: [...ex.primaries],
    primary: ex.primaries[0] || null, groupsManual: false,
    equipment: guessEquipment(ex.name, ex.type)
  };
}

function isCardioType(it) { return itemType(it) === 'cardio'; }

// Кардио вводится в минутах, но в данных хранится в секундах — как и timed.
function fmtMinutes(sec) {
  if (sec === null || sec === undefined || sec === '') return '';
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return '';
  return fmtNum(Math.round(n) / 60);
}

// Разминка лежит вне items: она не создаёт подходы и не влияет на объём/статистику.
// Пользовательские упражнения и правка длительности catalog-упражнений хранятся в items,
// а отмеченные чекбоксы — в done (id каталога или id своего упражнения).
function normalizeWarmup(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const custom = Array.isArray(source.items) ? source.items.filter((e) => e && typeof e === 'object') : [];
  const ids = new Set([...WARMUP_CATALOG.map((e) => e.id), ...custom.map((e) => e.id)]);
  const items = custom.filter((e) => !WARMUP_CATALOG.some((c) => c.id === e.id)).map((e) => {
    const id = typeof e.id === 'string' && e.id ? e.id : uid();
    const sec = num(e.durationSec);
    return {
      id,
      name: String(e.name || '').trim().slice(0, 80) || 'Упражнение для разминки',
      durationSec: sec === null ? 60 : Math.max(0, Math.round(sec))
    };
  });
  // Для каталога в items хранится только пользовательская длительность.
  custom.forEach((e) => {
    if (!WARMUP_CATALOG.some((c) => c.id === e.id)) return;
    const sec = num(e.durationSec);
    if (sec === null) return;
    const existing = items.find((x) => x.id === e.id);
    if (existing) existing.durationSec = Math.max(0, Math.round(sec));
    else items.push({ id: e.id, name: WARMUP_CATALOG.find((c) => c.id === e.id).name, durationSec: Math.max(0, Math.round(sec)) });
  });
  const done = Array.isArray(source.done)
    ? [...new Set(source.done.filter((id) => typeof id === 'string' && ids.has(id)))]
    : [];
  // Разминка включается явно. Старые копии с отметками/своими упражнениями сохраняют её включённой.
  const enabled = source.enabled === true ||
    (source.enabled === undefined && (done.length > 0 || items.length > 0));
  return { enabled, done, items };
}

function warmupEntries(warmup) {
  const w = warmup || { done: [], items: [] };
  const entries = WARMUP_CATALOG.map((c) => {
    const override = (w.items || []).find((it) => it.id === c.id);
    return {
      id: c.id, name: c.name, note: c.note,
      durationSec: override && Number.isFinite(override.durationSec) ? override.durationSec : c.durationSec,
      custom: false
    };
  });
  (w.items || []).forEach((it) => {
    if (WARMUP_CATALOG.some((c) => c.id === it.id)) return;
    entries.push({
      id: it.id, name: it.name || 'Упражнение для разминки', note: '',
      durationSec: Number.isFinite(it.durationSec) ? it.durationSec : 60, custom: true
    });
  });
  return entries;
}

function warmupStats(warmup) {
  const entries = warmupEntries(warmup);
  const done = Array.isArray(warmup?.done) ? warmup.done : [];
  return {
    total: entries.length,
    doneCount: entries.filter((e) => done.includes(e.id)).length,
    doneSec: entries.filter((e) => done.includes(e.id)).reduce((n, e) => n + (e.durationSec || 0), 0)
  };
}

function cloneWarmup(warmup, keepDone = false) {
  const source = warmup || { done: [], items: [] };
  const ids = new Map();
  (source.items || []).forEach((it) => ids.set(it.id,
    WARMUP_CATALOG.some((c) => c.id === it.id) ? it.id : uid()));
  return {
    enabled: source.enabled === true,
    done: keepDone ? (source.done || []).map((id) => ids.get(id) || id) : [],
    items: (source.items || []).map((it) => ({ ...it, id: ids.get(it.id) || uid() }))
  };
}

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function esc(value = '') {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function num(value) {
  if (value === '' || value === null || value === undefined) return null;
  const n = parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function fmtNum(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return Number.isInteger(v) ? String(v) : String(v).replace('.', ',');
}

function plural(n, forms) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

function dateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDate(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function fmtDate(s, withYear = false) {
  return parseDate(s).toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {})
  });
}

function dayLabel(s) {
  const today = dateStr();
  const yesterday = dateStr(new Date(Date.now() - 86400000));
  if (s === today) return `Сегодня, ${fmtDate(s)}`;
  if (s === yesterday) return `Вчера, ${fmtDate(s)}`;
  return fmtDate(s, true);
}

/* ---------- Иконки ---------- */

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 10v6M14 10v6"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  dumbbell: '<path d="M6 9v6M3 10v4M18 9v6M21 10v4M6 12h12"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-7"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.55-1.1 1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.1a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5.9Z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5Z"/>',
  download: '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v3h16v-3"/>',
  upload: '<path d="M12 17V5m0 0 4 4m-4-4-4 4M4 17v3h16v-3"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  play: '<path d="m8 5 11 7-11 7V5Z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1L11 5"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1L13 19"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  tape: '<path d="M3 8h18v8H3z"/><path d="M7 8v8M17 8v8"/><path d="M3 12h4M17 12h4"/>',
  camera: '<path d="M4 7h3l2-2h6l2 2h3v12H4z"/><circle cx="12" cy="13" r="4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'
};

function ic(name, cls = '') {
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

/* ---------- Данные ---------- */

function defaults() {
  return {
    version: 1,
    // Схема данных: 3 — добавились тип упражнения и время подхода (timed).
    schemaVersion: 3,
    settings: {
      theme: 'system', restSeconds: 90, alertType: 'inapp', notifyAsked: false,
      lockScreen: true, keepAwake: true, autoRest: true,
      rirTipSeen: false,
      reminderEnabled: false, reminderTime: '19:00', lastReminderDate: null,
      // last — ближайшая предыдущая тренировка; same_weekday — тот же день прошлой недели.
      comparisonMode: 'last',
      // Свой вес нужен для относительной силы в подтягиваниях/отжиманиях.
      bodyWeightKg: null,
      autoBackup: true, lastBackupAt: null,
      // Онбординг показываем только новым пользователям; старые данные без поля считаются пройденными.
      onboardingDone: false, fitnessGoal: null
    },
    // План живёт внутри data: попадает в JSON и в шифрованный контейнер.
    plan: {
      mode: 'rotation', days: [1, 3, 5], slots: [], groupSlots: {}, startIndex: 0,
      targets: {}, ranges: {}, deload: { active: false, until: null, autoKey: null }
    },
    // Замеры и фото тоже лежат внутри data — без отдельного localStorage-ключа.
    measurements: {
      entries: [],
      photos: [],
      reminder: { enabled: true, weeks: 4, lastNotified: null },
      routines: {
        weight: { enabled: true, weeks: 1, lastNotified: null },
        body: { enabled: true, weeks: 4, lastNotified: null }
      }
    },
    // Названия popular-упражнений, которые пользователь не хочет видеть.
    // Хранятся в данных: попадают в JSON/шифрование и не возвращаются при повторном добавлении каталога.
    declinedExercises: [],
    // Показывать ли блок popular-упражнений на экране «Мои упражнения».
    // Хранится рядом с declinedExercises: переживает перезапуск и бэкап.
    showPopularExercises: true,
    // Избранное и недавние упражнения для быстрого выбора в «Прогрессе».
    favoriteExercises: [],
    recentExerciseKeys: [],
    exercises: [],
    templates: [],
    workouts: []
  };
}

function normalizeData(raw) {
  const base = defaults();
  const d = { ...base, ...(raw || {}) };
  // Явная миграция: старые версии не знали про schemaVersion, groupsManual и типы упражнений.
  d.schemaVersion = 3;
  d.settings = { ...base.settings, ...((raw && raw.settings) || {}) };
  if (!THEME_IDS.has(d.settings.theme)) d.settings.theme = 'system';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.settings.reminderTime)) d.settings.reminderTime = '19:00';
  d.settings.reminderEnabled = d.settings.reminderEnabled === true;
  d.settings.autoBackup = d.settings.autoBackup === true;
  d.settings.rirTipSeen = d.settings.rirTipSeen === true;
  // Старые данные и бэкапы без поля онбординга считаем уже пройденными.
  d.settings.onboardingDone = raw && raw.settings && typeof raw.settings.onboardingDone === 'boolean'
    ? raw.settings.onboardingDone === true : true;
  d.settings.fitnessGoal = ['strength', 'tone', 'health'].includes(d.settings.fitnessGoal)
    ? d.settings.fitnessGoal : null;
  d.settings.comparisonMode = d.settings.comparisonMode === 'same_weekday' ? 'same_weekday' : 'last';
  const bodyWeight = num(d.settings.bodyWeightKg);
  d.settings.bodyWeightKg = bodyWeight !== null && bodyWeight > 0
    ? Math.min(500, Math.round(bodyWeight * 10) / 10) : null;

  // План: без bump схемы — normalizeData подтягивает поля для старых копий данных.
  const plan = { ...base.plan, ...((raw && raw.plan) || {}) };
  plan.mode = plan.mode === 'weekdays' ? 'weekdays' : 'rotation';
  plan.days = Array.isArray(plan.days)
    ? Array.from(new Set(plan.days.map(Number).filter((n) => n >= 1 && n <= 7))).sort((a, b) => a - b)
    : [1, 3, 5];
  if (!plan.days.length) plan.days = [1, 3, 5];
  // Слот может быть шаблоном (id в slots) или днём по группам мышц (groupSlots[index]).
  plan.slots = Array.isArray(plan.slots) ? plan.slots.map((id) => (typeof id === 'string' ? id : '')) : [];
  const rawGroupSlots = plan.groupSlots && typeof plan.groupSlots === 'object' && !Array.isArray(plan.groupSlots)
    ? plan.groupSlots : {};
  plan.groupSlots = {};
  Object.keys(rawGroupSlots).forEach((key) => {
    const index = Number(key);
    const entry = rawGroupSlots[key];
    if (!Number.isInteger(index) || index < 0 || !entry || typeof entry !== 'object') return;
    const targets = normalizeGroupTargets(entry.targets);
    if (!Object.keys(targets).length) return;
    plan.groupSlots[index] = {
      id: typeof entry.id === 'string' && entry.id ? entry.id : uid(),
      name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim().slice(0, 80) : `День ${index + 1}`,
      targets
    };
  });
  const maxSlot = Math.max(plan.slots.length, ...Object.keys(plan.groupSlots).map((n) => Number(n) + 1), 0);
  while (plan.slots.length < maxSlot) plan.slots.push('');
  plan.startIndex = Number.isInteger(plan.startIndex) && plan.startIndex >= 0 ? plan.startIndex : 0;
  plan.targets = { ...VOLUME_TARGETS, ...((plan.targets && typeof plan.targets === 'object') ? plan.targets : {}) };
  Object.keys(plan.targets).forEach((g) => {
    const t = plan.targets[g];
    const min = Math.round(Number(t?.min));
    const max = Math.round(Number(t?.max));
    if (!GROUP_LABELS[g] || !Number.isFinite(min) || !Number.isFinite(max) || min < 1 || max < min) {
      delete plan.targets[g];
    } else {
      plan.targets[g] = { min, max };
    }
  });
  plan.ranges = (plan.ranges && typeof plan.ranges === 'object' && !Array.isArray(plan.ranges))
    ? plan.ranges : {};
  Object.keys(plan.ranges).forEach((key) => {
    const r = plan.ranges[key];
    const min = Math.round(Number(r?.min));
    const max = Math.round(Number(r?.max));
    if (!Number.isFinite(min) || !Number.isFinite(max) || min < 1 || max < min || max > 50) {
      delete plan.ranges[key];
    } else {
      plan.ranges[key] = { min, max };
    }
  });
  const until = typeof plan.deload?.until === 'string' ? plan.deload.until : null;
  const autoKey = typeof plan.deload?.autoKey === 'string' ? plan.deload.autoKey : null;
  plan.deload = { active: plan.deload?.active === true, until, autoKey };
  d.plan = plan;

  // Замеры: без bump схемы, старые копии просто получают пустые разделы.
  const mr = (raw && raw.measurements) || {};
  const m = { ...base.measurements, ...mr };
  const validDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : dateStr();
  const measureVal = (field, v) => {
    const n = num(v);
    if (n === null) return null;
    const max = field === 'fat' ? 100 : field === 'weight' ? 1000 : 300;
    return Math.min(max, Math.round(n * 10) / 10);
  };
  m.entries = Array.isArray(m.entries) ? m.entries.filter((e) => e && typeof e === 'object').map((e) => {
    const entry = { id: e.id || uid(), date: validDate(e.date), notes: typeof e.notes === 'string' ? e.notes : '' };
    const filled = [];
    MEASURE_FIELDS.forEach((f) => {
      entry[f.id] = measureVal(f.id, e[f.id]);
      if (entry[f.id] !== null) filled.push(f.id);
    });
    // Старые записи без type: только вес → еженедельный замер, остальные → полное тело.
    entry.type = MEASUREMENT_ROUTINE_IDS.includes(e.type)
      ? e.type
      : (filled.length === 1 && filled[0] === 'weight' ? 'weight' : 'body');
    return entry;
  }).sort((a, b) => a.date.localeCompare(b.date)) : [];
  m.photos = Array.isArray(m.photos) ? m.photos.filter((p) =>
    p && typeof p === 'object' && typeof p.dataUrl === 'string' &&
    /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(p.dataUrl) &&
    p.dataUrl.length <= MAX_PHOTO_STORED
  ).map((p) => ({
    id: p.id || uid(), date: validDate(p.date),
    label: typeof p.label === 'string' && p.label.trim() ? p.label.trim().slice(0, 60) : 'Фото',
    note: typeof p.note === 'string' ? p.note.slice(0, 500) : '',
    dataUrl: p.dataUrl
  })).sort((a, b) => a.date.localeCompare(b.date)) : [];
  const validOptionalDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  m.reminder = {
    enabled: m.reminder?.enabled !== false,
    weeks: [2, 3, 4].includes(Number(m.reminder?.weeks)) ? Number(m.reminder.weeks) : 4,
    lastNotified: validOptionalDate(m.reminder?.lastNotified)
  };
  const storedRoutines = (mr.routines && typeof mr.routines === 'object') ? mr.routines : {};
  m.routines = {};
  MEASUREMENT_ROUTINES.forEach((r) => {
    const stored = storedRoutines[r.id] || {};
    const legacyMode = r.id === 'body';
    const weeks = Number(stored.weeks);
    m.routines[r.id] = {
      enabled: stored.enabled !== false && (!legacyMode || m.reminder.enabled),
      weeks: r.options.includes(weeks) ? weeks : (legacyMode ? m.reminder.weeks : r.weeks),
      lastNotified: validOptionalDate(stored.lastNotified) ||
        (legacyMode ? m.reminder.lastNotified : null)
    };
  });
  // Новым пользователям не показываем напоминание в первую же секунду:
  // отсчёт периода начинается с первого дня пользования приложением.
  if (!m.entries.length && !m.photos.length && !m.reminder.lastNotified) {
    m.reminder.lastNotified = dateStr();
    m.routines.weight.lastNotified = dateStr();
    m.routines.body.lastNotified = dateStr();
  }
  d.measurements = m;

  const declined = Array.isArray(raw?.declinedExercises) ? raw.declinedExercises : [];
  d.declinedExercises = [...new Set(declined
    .map((name) => String(name || '').trim().toLowerCase())
    .filter((name) => name && EXERCISE_CATALOG.some((e) => e.name.toLowerCase() === name)))];
  d.showPopularExercises = raw?.showPopularExercises === false ? false : true;
  const keyList = (value) => Array.isArray(value)
    ? [...new Set(value.map((v) => String(v || '').trim()).filter(Boolean))].slice(0, 30) : [];
  d.favoriteExercises = keyList(raw?.favoriteExercises);
  d.recentExerciseKeys = keyList(raw?.recentExerciseKeys);

  d.exercises = Array.isArray(raw?.exercises) ? raw.exercises : [];
  d.templates = Array.isArray(raw?.templates) ? raw.templates : [];
  d.workouts = Array.isArray(raw?.workouts) ? raw.workouts : [];

  // Сначала библиотека — чтобы старые тренировки могли подтянуть группы по id.
  d.exercises.forEach((e) => {
    e.id = e.id || uid();
    e.name = e.name || 'Упражнение';
    const guessed = groupsForExercise(e.name);
    e.groups = normalizeGroups(e.groups);
    // Ручной «Без группы» — осознанный выбор, словарь его не перезаписывает.
    e.groupsManual = e.groupsManual === true;
    if (!e.groups.length && !e.groupsManual && guessed.groups.length) {
      e.groups = guessed.groups;
    }
    const exercisePrimaries = [
      ...(Array.isArray(e.primaries) ? e.primaries : []),
      ...(Array.isArray(guessed.primaries) ? guessed.primaries : []),
      e.primary || guessed.primary
    ].filter(Boolean);
    e.primaries = normalizePrimaries(exercisePrimaries, e.groups);
    e.primary = e.primaries[0] || null;
    e.type = itemType(e);
    e.equipment = EQUIPMENT.some((x) => x.id === e.equipment)
      ? e.equipment : guessEquipment(e.name, e.type);
  });

  d.workouts.forEach((w) => {
    w.id = w.id || uid();
    w.date = w.date || dateStr();
    w.notes = w.notes || '';
    // Длительность необязательна: старые тренировки сохраняются без неё.
    w.startedAt = typeof w.startedAt === 'string' ? w.startedAt : null;
    w.finishedAt = typeof w.finishedAt === 'string' ? w.finishedAt : null;
    w.durationSec = Number.isFinite(w.durationSec) ? Math.max(0, Math.round(w.durationSec)) : null;
    // Привязка к плану нужна, чтобы ротация считалась по фактически выполненным слотам.
    w.planTemplateId = typeof w.planTemplateId === 'string' && w.planTemplateId ? w.planTemplateId : null;
    w.planSlot = Number.isInteger(w.planSlot) && w.planSlot >= 0 ? w.planSlot : null;
    w.planGroupId = typeof w.planGroupId === 'string' && w.planGroupId ? w.planGroupId : null;
    w.planGroupName = typeof w.planGroupName === 'string' ? w.planGroupName : '';
    w.planGroupTargets = normalizeGroupTargets(w.planGroupTargets);
    w.warmup = normalizeWarmup(w.warmup);
    w.items = Array.isArray(w.items) ? w.items : [];
    w.items.forEach((it) => {
      it.id = it.id || uid();
      it.name = it.name || 'Упражнение';
      it.type = itemType(it);
      it.note = it.note || '';
      it.restSeconds = it.restSeconds === undefined ? null : it.restSeconds;
      const g = groupsForItem(it, d.exercises);
      it.groups = g.groups;
      it.primaries = g.primaries;
      it.primary = g.primary;
      // Только явный выбор пользователя; пустой список сам по себе — не «Без группы».
      it.groupsManual = it.groupsManual === true;
      it.equipment = EQUIPMENT.some((x) => x.id === it.equipment)
        ? it.equipment : guessEquipment(it.name, it.type);
      normalizeSuperset(it);
      it.sets = Array.isArray(it.sets) ? it.sets : [];
      it.sets.forEach((s) => {
        s.id = s.id || uid();
        s.weight = s.weight === undefined ? '' : s.weight;
        s.reps = s.reps === undefined ? '' : s.reps;
        s.rir = normalizeRir(s.rir) ?? '';
        s.durationSec = Number.isFinite(s.durationSec) ? Math.max(0, Math.round(s.durationSec)) : null;
        s.speedKmh = num(s.speedKmh);
        s.inclinePct = num(s.inclinePct);
        s.distanceKm = num(s.distanceKm);
        s.paceSecPerKm = num(s.paceSecPerKm);
        s.profile = CARDIO_PROFILES.some((p) => p.id === s.profile) ? s.profile : 'steady';
        s.goal = normalizeGoal(s.goal);
        s.tag = s.tag || 'normal';
      });
    });
  });
  d.templates.forEach((t) => {
    t.id = t.id || uid();
    t.name = t.name || 'Шаблон';
    t.warmup = normalizeWarmup(t.warmup);
    t.items = Array.isArray(t.items) ? t.items : [];
    t.items.forEach((it) => {
      it.id = it.id || uid();
      it.name = it.name || 'Упражнение';
      it.type = itemType(it);
      it.note = it.note || '';
      it.restSeconds = it.restSeconds === undefined ? null : it.restSeconds;
      const g = groupsForItem(it, d.exercises);
      it.groups = g.groups;
      it.primaries = g.primaries;
      it.primary = g.primary;
      it.groupsManual = it.groupsManual === true;
      it.equipment = EQUIPMENT.some((x) => x.id === it.equipment)
        ? it.equipment : guessEquipment(it.name, it.type);
      normalizeSuperset(it);
      it.sets = Array.isArray(it.sets) ? it.sets : [];
      it.sets.forEach((s) => {
        s.id = s.id || uid();
        s.weight = s.weight === undefined ? '' : s.weight;
        s.reps = s.reps === undefined ? '' : s.reps;
        s.rir = normalizeRir(s.rir) ?? '';
        s.durationSec = Number.isFinite(s.durationSec) ? Math.max(0, Math.round(s.durationSec)) : null;
        s.speedKmh = num(s.speedKmh);
        s.inclinePct = num(s.inclinePct);
        s.distanceKm = num(s.distanceKm);
        s.paceSecPerKm = num(s.paceSecPerKm);
        s.profile = CARDIO_PROFILES.some((p) => p.id === s.profile) ? s.profile : 'steady';
        s.goal = normalizeGoal(s.goal);
        s.tag = s.tag || 'normal';
      });
    });
  });
  return d;
}

function loadData() {
  try {
    const raw = localStorage.getItem(DATA_KEY);
    return raw ? normalizeData(JSON.parse(raw)) : normalizeData(defaults());
  } catch (err) {
    console.warn('Не удалось загрузить данные:', err);
    return normalizeData(defaults());
  }
}

function readSecureBlob() {
  try {
    const raw = localStorage.getItem(SECURE_KEY);
    if (!raw) return null;
    const blob = JSON.parse(raw);
    if (blob?.v === 1 && blob.salt && blob.iv && blob.data) return blob;
  } catch (err) { /* битый контейнер ниже считаем отсутствующим */ }
  return null;
}

const initialSecureBlob = readSecureBlob();
let secureMode = !!initialSecureBlob;
let secureUnlocked = !secureMode;
let securePin = null;
let secureBlob = initialSecureBlob;
let secureWriteSeq = 0;
let data = secureMode ? defaults() : loadData();

function persistData() {
  if (secureMode && secureUnlocked) {
    persistSecure();
    return true;
  }
  if (secureMode) return false;
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
    return true;
  } catch (err) {
    console.warn('Не удалось сохранить данные:', err);
    toast('Не удалось сохранить данные — проверьте память браузера', 'error');
    return false;
  }
}

/* ---------- PIN и шифрование ---------- */

function subtleCrypto() {
  return (window.crypto && window.crypto.subtle) || null;
}

function b64encode(bytes) {
  let s = '';
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s);
}

function b64decode(value) {
  const s = atob(String(value || ''));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// PBKDF2 со 120 000 итераций не надо пересчитывать на каждую цифру веса.
// Ключ живёт в памяти до блокировки/смены PIN; в APK синхронный мост чистит
// свою копию того же ключа вызовом forgetSecureKeys().
const secureKeyCache = new Map();
const SECURE_KEY_CACHE_MAX = 4;

function secureCacheKey(pin, saltB64) {
  return `${pin}|${saltB64}`;
}

function cachedSecureKey(pin, saltB64) {
  return secureKeyCache.get(secureCacheKey(pin, saltB64)) || null;
}

function clearSecureKeyCache() {
  secureKeyCache.clear();
  const bridge = nativeBridge();
  if (bridge && typeof bridge.forgetSecureKeys === 'function') {
    try { bridge.forgetSecureKeys(); } catch (err) { /* ignore */ }
  }
}

async function deriveSecureKey(pin, salt, saltB64 = null) {
  const subtle = subtleCrypto();
  if (!subtle) throw new Error('Браузер не поддерживает шифрование');
  const cacheKey = saltB64 || b64encode(salt);
  const cached = cachedSecureKey(pin, cacheKey);
  if (cached) return cached;
  const material = await subtle.importKey('raw', new TextEncoder().encode(pin),
    'PBKDF2', false, ['deriveKey']);
  const key = await subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  secureKeyCache.delete(secureCacheKey(pin, cacheKey));
  secureKeyCache.set(secureCacheKey(pin, cacheKey), key);
  while (secureKeyCache.size > SECURE_KEY_CACHE_MAX) {
    secureKeyCache.delete(secureKeyCache.keys().next().value);
  }
  return key;
}

function nativeSecureBlob(pin, saltB64 = null) {
  const bridge = nativeBridge();
  if (!bridge || typeof bridge.encryptSecure !== 'function') return null;
  const raw = bridge.encryptSecure(JSON.stringify(data), pin, saltB64 || '');
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const blob = JSON.parse(raw);
    return blob?.v === 1 && blob.salt && blob.iv && blob.data ? blob : null;
  } catch (err) { return null; }
}

// В APK шифрование синхронное: запись в localStorage завершается в том же
// тике, что и изменение данных. В PWA остаётся WebCrypto (асинхронно).
async function makeSecureBlob(pin, saltB64 = null) {
  const native = nativeSecureBlob(pin, saltB64);
  if (native) return native;
  const subtle = subtleCrypto();
  if (!subtle) throw new Error('Браузер не поддерживает шифрование');
  const salt = saltB64 ? b64decode(saltB64)
    : window.crypto.getRandomValues(new Uint8Array(16));
  const saltText = saltB64 || b64encode(salt);
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveSecureKey(pin, salt, saltText);
  const cipher = await subtle.encrypt({ name: 'AES-GCM', iv }, key,
    new TextEncoder().encode(JSON.stringify(data)));
  return {
    v: 1,
    salt: b64encode(salt),
    iv: b64encode(iv),
    data: b64encode(new Uint8Array(cipher))
  };
}

function writeSecureBlob(blob) {
  localStorage.setItem(SECURE_KEY, JSON.stringify(blob));
  secureBlob = blob;
}

async function decryptSecureBlob(pin, blob) {
  const subtle = subtleCrypto();
  if (!subtle) throw new Error('Браузер не поддерживает шифрование');
  const key = await deriveSecureKey(pin, b64decode(blob.salt), blob.salt);
  const plain = await subtle.decrypt({ name: 'AES-GCM', iv: b64decode(blob.iv) }, key,
    b64decode(blob.data));
  return new TextDecoder().decode(plain);
}

// Записи идут последовательно: более ранняя зашифрованная копия не должна
// перезаписать свежую, если шифрование заняло больше времени.
function persistSecure() {
  if (!securePin) return false;
  const pin = securePin;
  const seq = ++secureWriteSeq;
  if (nativeBridge() && typeof nativeBridge().encryptSecure === 'function') {
    const blob = nativeSecureBlob(pin, secureBlob?.salt || null);
    if (blob && seq === secureWriteSeq && securePin === pin) {
      try { writeSecureBlob(blob); return true; }
      catch (err) { console.warn('Не удалось сохранить данные:', err); return false; }
    }
    return false;
  }
  makeSecureBlob(pin, secureBlob?.salt || null).then((blob) => {
    if (seq !== secureWriteSeq || securePin !== pin) return;
    try { writeSecureBlob(blob); }
    catch (err) { console.warn('Не удалось сохранить данные:', err); }
  }).catch((err) => {
    console.warn('Не удалось зашифровать данные:', err);
  });
  return true;
}

/* ---------- Биометрия для разблокировки PIN (Android) ---------- */

function biometricBridge() {
  const b = nativeBridge();
  return b && typeof b.biometricAvailable === 'function' ? b : null;
}

function biometricAvailable() {
  const b = biometricBridge();
  if (!b) return false;
  try { return !!b.biometricAvailable(); } catch (err) { return false; }
}

function biometricEnabled() {
  const b = biometricBridge();
  if (!b || typeof b.biometricEnabled !== 'function') return false;
  try { return !!b.biometricEnabled(); } catch (err) { return false; }
}

function disableBiometric() {
  const b = biometricBridge();
  if (b && typeof b.biometricDisable === 'function') {
    try { b.biometricDisable(); } catch (err) { /* ignore */ }
  }
}

/* ---------- Попытки PIN и автоблокировка ---------- */

const PIN_ATTEMPTS_KEY = 'wt_pin_attempts';
const PIN_LOCK_KEY = 'wt_pin_lock_until';
const PIN_MAX_ATTEMPTS = 5;
const PIN_LOCK_MS = 30 * 1000;
const AUTO_LOCK_KEY = 'wt_auto_lock_seconds';
const HIDDEN_AT_KEY = 'wt_hidden_at';

function storageGet(key) {
  try { return localStorage.getItem(key); } catch (err) { return null; }
}
function storageSet(key, value) {
  try { localStorage.setItem(key, String(value)); } catch (err) { /* ignore */ }
}
function storageRemove(key) {
  try { localStorage.removeItem(key); } catch (err) { /* ignore */ }
}

function pinLockRemaining() {
  const until = Number(storageGet(PIN_LOCK_KEY) || 0);
  return Math.max(0, until - Date.now());
}

function registerBadPin() {
  const attempts = Number(storageGet(PIN_ATTEMPTS_KEY) || 0) + 1;
  storageSet(PIN_ATTEMPTS_KEY, attempts);
  if (attempts >= PIN_MAX_ATTEMPTS) {
    storageSet(PIN_LOCK_KEY, Date.now() + PIN_LOCK_MS);
    storageRemove(PIN_ATTEMPTS_KEY);
    return PIN_LOCK_MS;
  }
  return 0;
}

function resetPinAttempts() {
  storageRemove(PIN_ATTEMPTS_KEY);
  storageRemove(PIN_LOCK_KEY);
}

function autoLockSeconds() {
  const value = Number(storageGet(AUTO_LOCK_KEY));
  return [0, 30, 60, 300].includes(value) ? value : 60;
}

function lockNow() {
  if (!secureMode) return;
  secureWriteSeq++;
  securePin = null;
  secureUnlocked = false;
  clearSecureKeyCache();
  resetPinAttempts();
  closeModal();
  const toastRoot = $('#toast-root');
  if (toastRoot) toastRoot.innerHTML = '';
  render();
}

function pinError(message, root = document) {
  const box = $('#pin-error', root) || $('#unlock-error', root);
  if (box) box.textContent = message;
  else toast(message, 'error');
}

function renderLockScreen() {
  applyTheme();
  const banner = $('#timer-banner');
  if (banner) { banner.classList.add('hidden'); banner.innerHTML = ''; }
  const nav = $('#bottom-nav');
  if (nav) nav.innerHTML = '';
  if (modalState) closeModal();
  $('#app').innerHTML = `
    <div class="lock-screen">
      <div class="card center mt-24">
        <h1>${ic('lock')} Дневник тренировок</h1>
        <p class="small muted">Данные зашифрованы. Введите PIN-код, чтобы продолжить.</p>
        <label class="field mt-16"><span>PIN-код</span>
          <input type="password" id="unlock-pin" inputmode="numeric" autocomplete="current-password"
            data-focus-key="unlock-pin" placeholder="••••">
        </label>
        <div class="small error-text mt-8" id="unlock-error"></div>
        <button type="button" class="btn btn-primary btn-block mt-12" data-action="unlock">${ic('lock')} Разблокировать</button>
        ${biometricAvailable() && biometricEnabled()
          ? `<button type="button" class="btn btn-soft btn-block mt-8" data-action="unlock-biometric">${ic('lock')} Войти по отпечатку или лицу</button>` : ''}
        <div class="small muted mt-16">PIN не восстанавливается. Если вы его забыли, используйте сохранённую JSON-копию.</div>
      </div>
    </div>`;
  const input = $('#unlock-pin');
  if (input) input.focus();
}

async function unlockWithPin() {
  const input = $('#unlock-pin');
  const pin = (input?.value || '').trim();
  pinErrorClear();
  const wait = pinLockRemaining();
  if (wait > 0) {
    pinError(`Слишком много попыток. Повторите через ${Math.ceil(wait / 1000)} с.`);
    if (input) input.value = '';
    return;
  }
  if (!/^\d{4,}$/.test(pin)) { pinError('PIN — минимум 4 цифры'); return; }
  if (!subtleCrypto() || !secureBlob) { pinError('Шифрование недоступно'); return; }
  try {
    const plain = await decryptSecureBlob(pin, secureBlob);
    data = normalizeData(JSON.parse(plain));
    securePin = pin;
    secureUnlocked = true;
    resetPinAttempts();
    storageRemove(HIDDEN_AT_KEY);
    startApp();
    toast('Данные расшифрованы', 'success');
  } catch (err) {
    const lockedFor = registerBadPin();
    pinError(lockedFor > 0
      ? `Слишком много попыток. Повторите через ${Math.ceil(lockedFor / 1000)} с.`
      : 'Неверный PIN-код');
    if (input) { input.value = ''; input.focus(); }
  }
}

function pinErrorClear() {
  const box = $('#unlock-error');
  if (box) box.textContent = '';
  return true;
}

// Локальная страховка раз в сутки: не заменяет выгрузку JSON, но спасает
// при случайной порче данных или неудачном импорте.
function maybeAutoBackup(force = false) {
  const s = data?.settings;
  // Пока включён PIN, незашифрованные копии не создаём; пока не пройден онбординг — тоже.
  if (secureMode || !s || !s.onboardingDone || (!s.autoBackup && !force)) return;
  const last = Date.parse(s.lastBackupAt || '');
  if (!force && Number.isFinite(last) && Date.now() - last < 24 * 60 * 60 * 1000) return;
  const snapshot = JSON.stringify(data);
  let storedLocal = false;
  try { localStorage.setItem(AUTO_BACKUP_KEY, snapshot); storedLocal = true; }
  catch (err) { storedLocal = false; }
  const bridge = nativeBridge();
  let storedNative = false;
  if (bridge && typeof bridge.writeAutoBackup === 'function') {
    try { bridge.writeAutoBackup(snapshot, `workout-auto-${dateStr()}.json`); storedNative = true; } catch (err) { /* ignore */ }
  }
  if (!storedLocal && !storedNative) return;
  s.lastBackupAt = new Date().toISOString();
  persistData();
}

function backupAgoText(iso) {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return '';
  const days = Math.floor(Math.max(0, Date.now() - t) / (24 * 60 * 60 * 1000));
  const when = new Date(t).toLocaleString('ru-RU');
  if (days === 0) return `сегодня (${when})`;
  if (days === 1) return `вчера (${when})`;
  return `${days} ${plural(days, ['день', 'дня', 'дней'])} назад (${when})`;
}

function nativeAutoBackup() {
  const bridge = nativeBridge();
  if (!bridge || typeof bridge.latestAutoBackup !== 'function') return null;
  try {
    const raw = bridge.latestAutoBackup();
    return typeof raw === 'string' && raw.trim().length > 10 ? raw : null;
  } catch (err) { return null; }
}

function hasAutoBackup() {
  try { if (localStorage.getItem(AUTO_BACKUP_KEY) !== null) return true; } catch (err) { /* ignore */ }
  return !!nativeAutoBackup();
}

function saveData() {
  maybeAutoDeload();
  persistData();
  maybeAutoBackup();
}

function syncReminder() {
  const s = data?.settings;
  if (!s) return;
  const bridge = nativeBridge();
  if (bridge && typeof bridge.setReminder === 'function') {
    const parts = String(s.reminderTime || '19:00').split(':').map(Number);
    try { bridge.setReminder(!!s.reminderEnabled, parts[0] || 0, parts[1] || 0); } catch (err) { /* ignore */ }
    return;
  }
  checkReminder();
}

// В браузере нельзя поставить будильник на закрытой вкладке — проверяем
// при запуске и при действиях пользователя, честно говоря об этом в настройках.
function checkReminder() {
  const s = data?.settings;
  if (secureMode && !secureUnlocked) return;
  if (!s) return;
  if (s.reminderEnabled && !nativeBridge()) {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (hhmm === s.reminderTime && s.lastReminderDate !== dateStr(now)) {
      s.lastReminderDate = dateStr(now);
      saveData();
      toast('Пора тренироваться!', 'success');
      if ('Notification' in window && Notification.permission === 'granted' && !document.hidden) {
        try { new Notification('Дневник тренировок', { body: 'Пора тренироваться!' }); } catch (err) { /* ignore */ }
      }
    }
  }
  checkMeasurementReminder();
}

// Напоминание о замерах — в приложении, без привязки к времени суток.
// Проверяется только на событиях приложения, поэтому jsdom не нагружается таймерами.
function measurementRoutine(id) {
  return MEASUREMENT_ROUTINES.find((r) => r.id === id) || null;
}

function measurementLastDate(routineId = 'body') {
  const m = data?.measurements;
  if (!m) return null;
  const entries = m.entries.filter((e) => (e.type || 'body') === routineId);
  const dates = entries.map((e) => e.date);
  // Фото относится к полному телу: вес не заменяет визуальный прогресс.
  if (routineId === 'body') dates.push(...m.photos.map((p) => p.date));
  dates.sort();
  return dates.length ? dates[dates.length - 1] : null;
}

function measurementReminderDue(routineId = 'body') {
  const r = data?.measurements?.routines?.[routineId];
  if (!r || !r.enabled) return false;
  const last = measurementLastDate(routineId);
  // Пользователь без единого замера не должен видеть «пора обновить» в первый же день:
  // отсчёт начинается с даты первого запуска, сохранённой в lastNotified.
  if (!last) return r.lastNotified !== dateStr();
  const days = (Date.now() - parseDate(last).getTime()) / 86400000;
  return days >= r.weeks * 7;
}

function syncLegacyMeasurementReminder() {
  const body = data?.measurements?.routines?.body;
  if (!body) return;
  data.measurements.reminder = {
    enabled: body.enabled, weeks: body.weeks, lastNotified: body.lastNotified
  };
}

function checkMeasurementReminder() {
  if (modalState) return;
  const today = dateStr();
  let changed = false;
  MEASUREMENT_ROUTINES.forEach((routine) => {
    const r = data?.measurements?.routines?.[routine.id];
    if (!r || !r.enabled || r.lastNotified === today || !measurementReminderDue(routine.id)) return;
    r.lastNotified = today;
    changed = true;
    toast(`Пора обновить: ${routine.label.toLowerCase()} — прошл${r.weeks === 1 ? 'а' : 'о'} ${r.weeks} ${plural(r.weeks, ['неделя', 'недели', 'недель'])}`, 'success');
  });
  if (changed) { syncLegacyMeasurementReminder(); saveData(); }
}

function loadTimer() {
  try {
    const t = JSON.parse(localStorage.getItem(TIMER_KEY));
    if (!t || !t.endAt) return null;
    return { ...t, paused: !!t.paused, leftMs: Number(t.leftMs) || 0 };
  } catch (err) {
    return null;
  }
}

let timer = loadTimer();
let timerInterval = null;
let audioCtx = null;
let silenceAudio = null;

function saveTimer() {
  try {
    if (timer) localStorage.setItem(TIMER_KEY, JSON.stringify(timer));
    else localStorage.removeItem(TIMER_KEY);
  } catch (err) { /* игнорируем */ }
}

/* ---------- UI состояние ---------- */

const nativeTimer = () => window.AndroidTimer || null;
const nativeBridge = () => window.AndroidBridge || null;

function notificationPermission() {
  const bridge = nativeBridge();
  if (bridge && typeof bridge.hasNotifications === 'function') {
    try { return !!bridge.hasNotifications(); } catch (err) { return false; }
  }
  return 'Notification' in window && Notification.permission === 'granted';
}

function requestNotifyPermission() {
  const bridge = nativeBridge();
  if (bridge && typeof bridge.requestNotifications === 'function') {
    try { bridge.requestNotifications(); } catch (err) { /* ignore */ }
    return;
  }
  if (!('Notification' in window)) { toast('Браузер не поддерживает уведомления', 'error'); return; }
  if (Notification.permission === 'denied') {
    toast('Разрешите уведомления в настройках браузера', 'error');
    return;
  }
  Notification.requestPermission().then(() => { saveData(); render(); });
}

window.notificationResult = function notificationResult(granted) {
  data.settings.notifyAsked = true;
  saveData();
  render();
  toast(granted ? 'Уведомления разрешены'
    : 'Уведомления не разрешены — включите их в настройках Android',
  granted ? 'success' : 'error');
};

window.timerStoppedFromNotification = function timerStoppedFromNotification() {
  if (!timer) return;
  timer = null;
  saveTimer();
  stopMediaSession(false);
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  renderTimerBanner();
};

function batteryOptimizationOff() {
  const bridge = nativeBridge();
  if (!bridge || typeof bridge.isIgnoringBatteryOptimizations !== 'function') return false;
  try { return !bridge.isIgnoringBatteryOptimizations(); } catch (err) { return false; }
}

function applyKeepAwake() {
  // Настройка разрешает удерживать экран, но включаем её только на экране тренировки.
  const onWorkout = ui.view === 'workout' && !!ui.workoutId;
  const enabled = !!data.settings.keepAwake && onWorkout;
  const bridge = nativeBridge();
  if (bridge && typeof bridge.setKeepAwake === 'function') {
    try { bridge.setKeepAwake(enabled); } catch (err) { /* ignore */ }
  }
}

function setKeepAwake(enabled) {
  data.settings.keepAwake = enabled;
  applyKeepAwake();
  saveData();
}

const ui = {
  view: 'workouts',
  onboardingStep: 0,
  workoutId: null,
  templateId: null,
  exerciseFilter: '',
  exerciseGroupFilter: 'all',
  exerciseEquipmentFilter: 'all',
  workoutSearch: '',
  pickerGroupFilter: 'all',
  progressGroupFilter: 'all',
  progressExerciseSearch: '',
  progressPickerMode: 'recent',
  progressTab: 'history',
  progressExerciseId: null,
  chartMetric: 'max',
  measurementMetric: 'weight',
  measurementType: 'weight',
  editingMeasurementId: null,
  settingsTab: 'theme',
  expandedExerciseGroups: new Set(),
  popularPanelOpen: false,
  muscleVolumeOpen: false
};

// Вкладки Настроек повторяют названия уже существующих разделов.
const SETTINGS_TABS = [
  { id: 'theme', label: 'Тема' },
  { id: 'rest', label: 'Отдых' },
  { id: 'reminder', label: 'Напоминание' },
  { id: 'security', label: 'Защита' },
  { id: 'backup', label: 'Резервная копия' }
];

/* ---------- Уведомления ---------- */

function toast(message, kind = '', action = null) {
  const root = $('#toast-root');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  const span = document.createElement('span');
  span.textContent = message;
  el.appendChild(span);
  if (action) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = action.label;
    btn.addEventListener('click', () => { action.onClick(); el.remove(); });
    el.appendChild(btn);
  }
  root.appendChild(el);
  setTimeout(() => el.remove(), action ? 5000 : 2800);
}

let modalState = null;

function openModal(opts) {
  modalState = opts;
  const cancel = opts.hideCancel ? '' : `<button type="button" class="btn-soft" data-action="modal-cancel">${esc(opts.cancelText || 'Отмена')}</button>`;
  $('#modal-root').innerHTML = `
    <div class="modal-overlay" data-action="modal-overlay">
      <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(opts.title)}">
        <h2>${esc(opts.title)}</h2>
        <div class="modal-body">${opts.body || ''}</div>
        <div class="modal-actions">
          ${cancel}
          ${(opts.extraActions || []).map((a, i) => `<button type="button" class="${a.className || 'btn-soft'}" data-action="modal-extra" data-extra="${i}">${esc(a.label)}</button>`).join('')}
          <button type="button" class="${opts.danger ? 'btn-danger' : 'btn-primary'}" data-action="modal-confirm">${esc(opts.confirmText || 'Готово')}</button>
        </div>
      </div>
    </div>`;
  if (opts.autofocus !== false) {
    const first = $('#modal-root input, #modal-root textarea');
    if (first) first.focus();
  }
}

function closeModal() {
  modalState = null;
  $('#modal-root').innerHTML = '';
}

function confirmDialog(title, text, confirmText, onYes) {
  openModal({
    title,
    body: `<p>${esc(text)}</p>`,
    confirmText,
    danger: true,
    onConfirm: () => { onYes(); return true; }
  });
}

function openRirHelp() {
  openModal({
    title: 'Что такое RIR',
    body: `
      <p><b>RIR</b> (Reps in Reserve) — сколько повторений вы могли бы ещё сделать до отказа. Это не число сделанных повторений, а ощущение «запаса» в конце подхода.</p>
      <p><b>0</b> — последнее повторение было почти предельным, ещё одного не вышло бы. <b>1–2</b> — осталось 1–2 повторения, хороший рабочий диапазон. <b>3 и больше</b> — подход был лёгким.</p>
      <p>Записывайте RIR сразу после подхода, пока ощущения свежи: в поле RIR рядом с весом и повторениями или кнопкой на плашке после отдыха. Заполнять можно не все подходы — пустое поле означает «не измерял».</p>
      <p><b>Как пользоваться:</b> RIR 0–1 — в следующий раз можно добавить 2,5 кг; RIR 2 — тот же вес и попробуйте +1 повторение; RIR 3+ — вес пока держим, добавляем повторения. Если RIR падает, а объём растёт неделю за неделей, это признак усталости — приложение подскажет делоад.</p>
      <p class="muted">RIR хранится только в ваших данных, рядом с тренировкой: попадает в JSON-копию и шифруется вместе с остальными данными при включённом PIN.</p>`,
    confirmText: 'Понятно',
    hideCancel: true
  });
}

/* ---------- Тема ---------- */

function resolvedThemeId() {
  const selected = THEME_IDS.has(data.settings.theme) ? data.settings.theme : 'system';
  const systemDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  return selected === 'system' ? (systemDark ? 'dark' : 'light') : selected;
}

function syncNativeSystemBars(themeId = resolvedThemeId()) {
  const bridge = nativeBridge();
  if (!bridge || typeof bridge.setLightStatusBars !== 'function') return;
  const dark = themeId === 'dark' || themeId === 'ocean';
  try { bridge.setLightStatusBars(!dark); } catch (err) { /* ignore */ }
}

function applyTheme() {
  const id = resolvedThemeId();
  document.documentElement.dataset.theme = id;
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = (THEMES.find((t) => t.id === id) || THEMES[0]).meta;
  // Во время тёмного сплэша значки статус-бара остаются светлыми; после него — по теме.
  if (!document.querySelector('#launch-splash')) syncNativeSystemBars(id);
}

/* ---------- Вспомогательное для тренировок ---------- */

function getWorkout(id) { return data.workouts.find((w) => w.id === id); }
function getItem(w, id) { return w?.items.find((it) => it.id === id); }
function getSet(item, id) { return item?.sets.find((s) => s.id === id); }
function getExercise(id) { return data.exercises.find((e) => e.id === id); }
function getTemplate(id) { return data.templates.find((t) => t.id === id); }

function exerciseKey(item) {
  return item.exerciseId ? `id:${item.exerciseId}` : `name:${String(item.name).trim().toLowerCase()}`;
}

function setsCount(w) {
  return w.items.reduce((n, it) => n + it.sets.length, 0);
}

function allExerciseKeys() {
  const map = new Map();
  data.exercises.forEach((e) => map.set(`id:${e.id}`, e.name));
  data.workouts.forEach((w) => w.items.forEach((it) => {
    const key = exerciseKey(it);
    if (!map.has(key)) map.set(key, it.name);
  }));
  return Array.from(map, ([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

function groupsForKey(key) {
  const ex = data.exercises.find((e) => `id:${e.id}` === key);
  if (ex) return normalizeGroups(ex.groups);
  for (const w of data.workouts) {
    for (const it of w.items) {
      if (exerciseKey(it) === key) return itemGroups(it);
    }
  }
  return [];
}

function workoutsForExercise(key) {
  return data.workouts
    .filter((w) => w.items.some((it) => exerciseKey(it) === key))
    .sort((a, b) => b.date.localeCompare(a.date));
}

const REST_OPTIONS = [45, 60, 75, 90, 120, 150, 180, 240, 300];

const SET_TAGS = [
  { id: 'normal', label: 'Обычный' },
  { id: 'warmup', label: 'Разминка' },
  { id: 'failure', label: 'До отказа' },
  { id: 'drop', label: 'Дроп-сет' },
  { id: 'superset', label: 'Суперсет' }
];

// CSV — таблица подходов: одна строка = один подход. Разделитель «;» удобен
// для русской версии Excel, где десятичная запятая не конфликтует с колонками.
const CSV_COLUMNS = [
  'date', 'exercise', 'exercise_id', 'type', 'groups', 'primary_groups', 'primary_group', 'weight', 'reps',
  'set_duration_sec', 'tag', 'rest_sec', 'item_note', 'workout_note', 'duration_sec',
  'started_at', 'finished_at', 'rir', 'speed_kmh', 'incline_pct',
  'distance_km', 'pace_sec_per_km', 'cardio_profile', 'equipment',
  'plan_day', 'plan_targets', 'plan_actual'
];

function normalizeGroups(value) {
  if (!Array.isArray(value)) return [];
  const ids = [];
  value.forEach((id) => {
    // Старые бэкапы хранили общие «Плечи», «Грудь» и «Спину». Разворачиваем их
    // в анатомические части, чтобы не потерять историю и не смешивать группы.
    if (LEGACY_GROUP_MAP[id]) ids.push(...LEGACY_GROUP_MAP[id]);
    else if (GROUP_LABELS[id]) ids.push(id);
  });
  return [...new Set(ids)];
}

// Цели группового дня: { groupId: подходы }. Ноль и мусор отбрасываем.
function normalizeGroupTargets(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  Object.keys(value).forEach((id) => {
    const sets = Math.round(Number(value[id]));
    if (GROUP_LABELS[id] && Number.isFinite(sets) && sets >= 1) out[id] = Math.min(20, sets);
  });
  return out;
}

function normalizePrimaries(value, groups, fallback = null) {
  const source = Array.isArray(value) ? value : [value];
  const ids = [];
  source.filter(Boolean).forEach((id) => {
    const mapped = LEGACY_PRIMARY_MAP[id] || id;
    if (GROUP_LABELS[mapped] && groups.includes(mapped)) ids.push(mapped);
  });
  if (!ids.length) {
    const first = fallback && groups.includes(fallback) ? fallback : groups[0];
    if (first) ids.push(first);
  }
  return [...new Set(ids)];
}

// Оставлено для старых вызовов: теперь основных мышц может быть несколько,
// а scalar primary всё ещё хранит первую из них для совместимости.
function normalizePrimary(value, groups) {
  return normalizePrimaries(value, groups)[0] || null;
}

function groupLabel(id) { return GROUP_LABELS[id] || UNGROUPED.label; }

function groupsForExercise(name) {
  const exact = catalogByName(name);
  if (exact) return catalogFields(exact);
  const text = String(name || '').toLowerCase();
  const hit = GROUP_DICTIONARY.find((x) => x.test.test(text));
  if (!hit) return { groups: [], primaries: [], primary: null };
  const groups = normalizeGroups(hit.groups);
  const primaries = normalizePrimaries(hit.primaries || hit.primary, groups);
  return { groups, primaries, primary: primaries[0] || null };
}

function groupsForItem(item, exercises = null) {
  const own = normalizeGroups(item?.groups);
  const result = (groups, primaries) => {
    const list = normalizePrimaries(primaries, groups);
    return { groups, primaries: list, primary: list[0] || null };
  };
  if (own.length) {
    return result(own, [
      ...(Array.isArray(item?.primaries) ? item.primaries : []),
      item?.primary
    ]);
  }
  const pool = exercises || (typeof data !== 'undefined' && data ? data.exercises : []);
  const linked = item?.exerciseId ? pool.find((e) => e.id === item.exerciseId) : null;
  // Ручная разметка важнее привязки к библиотеке: пользователь мог снять все группы
  // у упражнения, у которого в библиотеке группы есть.
  if (item?.groupsManual === true || linked?.groupsManual === true) {
    return { groups: [], primaries: [], primary: null };
  }
  if (linked && normalizeGroups(linked.groups).length) {
    const linkedGroups = normalizeGroups(linked.groups);
    return result(linkedGroups, [
      ...(Array.isArray(linked.primaries) ? linked.primaries : []),
      linked.primary
    ]);
  }
  return groupsForExercise(item?.name);
}

function itemGroups(item) { return groupsForItem(item).groups; }
function itemPrimaries(item) { return groupsForItem(item).primaries; }
function itemPrimary(item) { return groupsForItem(item).primary; }

// Вверх/вниз по списку упражнений: порядок читаем из текущего DOM-родителя,
// чтобы не тянуть лишние data-атрибуты.
function moveItemInList(list, el) {
  const current = el.closest('.exercise-block');
  const parent = current?.parentElement;
  if (!list || !current || !parent) return false;
  const blocks = $$('.exercise-block', parent);
  const from = blocks.indexOf(current);
  const step = el.dataset.action.endsWith('down') ? 1 : -1;
  const to = from + step;
  if (from < 0 || to < 0 || to >= blocks.length) return false;
  const id = el.dataset.id;
  const index = list.findIndex((it) => it.id === id);
  if (index < 0 || index + step < 0 || index + step >= list.length) return false;
  const [moved] = list.splice(index, 1);
  list.splice(index + step, 0, moved);
  return true;
}

function groupOrder(id) {
  const i = MUSCLE_GROUPS.findIndex((g) => g.id === id);
  return i < 0 ? MUSCLE_GROUPS.length : i;
}

function groupCounts(workout) {
  const counts = new Map();
  (workout?.items || []).forEach((it) => {
    if (isCardioType(it)) return;
    const groups = itemGroups(it);
    if (!groups.length) counts.set(UNGROUPED.id, (counts.get(UNGROUPED.id) || 0) + 1);
    else groups.forEach((g) => counts.set(g, (counts.get(g) || 0) + 1));
  });
  return Array.from(counts, ([id, count]) => ({ id, label: groupLabel(id), count }))
    .sort((a, b) => b.count - a.count || groupOrder(a.id) - groupOrder(b.id));
}

function groupChips(groups, primaries = [], cls = '') {
  const list = normalizeGroups(groups);
  const main = Array.isArray(primaries) ? primaries : primaries ? [primaries] : [];
  if (!list.length) return `<span class="muscle-chip muted-chip ${cls}">Без группы</span>`;
  return list.map((id) =>
    `<span class="muscle-chip ${main.includes(id) ? 'primary' : ''} ${cls}" ${main.includes(id) ? 'title="Основная мышца"' : ''}>${esc(groupLabel(id))}</span>`
  ).join('');
}

function groupSummary(workout, compact = false) {
  const rows = groupCounts(workout);
  if (!rows.length) return '';
  return `<div class="group-summary ${compact ? 'compact' : ''}">${rows.map((r) =>
    `<span class="group-count"><span class="muscle-chip">${esc(r.label)}</span><b>${r.count}</b></span>`
  ).join('')}</div>`;
}

function muscleVolumeBodyHtml(w) {
  const rows = workoutGroupVolume(w).sort((a, b) =>
    b.weightedVolume - a.weightedVolume || b.weightedSets - a.weightedSets ||
    groupOrder(a.id) - groupOrder(b.id));
  const maxVolume = Math.max(0, ...rows.map((r) => r.weightedVolume));
  const maxSets = Math.max(0, ...rows.map((r) => r.weightedSets));
  return `
    <div class="muscle-volume-list">
      ${rows.map((r) => {
        // Если тоннажа нет (своё тело, время), полоска показывает подходы.
        const pct = maxVolume > 0
          ? Math.round(r.weightedVolume / maxVolume * 100)
          : maxSets > 0 ? Math.round(r.weightedSets / maxSets * 100) : 0;
        return `
        <div class="group-stat muscle-volume-row">
          <div class="row-between">
            <span class="muscle-chip">${esc(r.label)}</span>
            <span class="small muted">${fmtNum(r.weightedVolume)} кг · ${fmtNum(r.weightedSets)} подх.</span>
          </div>
          <div class="group-bar"><span style="width:${Math.max(2, pct)}%"></span></div>
        </div>`;
      }).join('')}
    </div>
    <div class="small muted mt-8">Основная мышца получает полный объём, второстепенные — половину. Кардио в силовой объём не входит, упражнения на время считаются подходами.</div>`;
}

function workoutMuscleVolumeCard(w) {
  const rows = workoutGroupVolume(w);
  if (!rows.length) return '';
  return `
    <details class="card muscle-volume-card mt-12" id="workout-muscle-volume" ${ui.muscleVolumeOpen ? 'open' : ''}>
      <summary>
        <span class="card-title">Объём по мышцам</span>
        <span class="small muted">${rows.length} ${plural(rows.length, ['группа', 'группы', 'групп'])}</span>
      </summary>
      <div id="workout-muscle-volume-body">${muscleVolumeBodyHtml(w)}</div>
    </details>`;
}

// Правка веса/повторений меняет только тело карточки: поле ввода не должно
// отсоединяться от документа, иначе сломаются change и автоотдых.
function refreshWorkoutMuscleVolume(w) {
  if (ui.view !== 'workout' || getWorkout(ui.workoutId) !== w) return;
  const body = $('#workout-muscle-volume-body');
  if (body) body.innerHTML = muscleVolumeBodyHtml(w);
}

function groupFilterChips(current, action) {
  const options = [{ id: 'all', label: 'Все' }, ...MUSCLE_GROUPS, UNGROUPED];
  return `<div class="group-filter">${options.map((g) => `
    <button type="button" data-action="${action}" data-group="${g.id}" class="muscle-filter ${current === g.id ? 'active' : ''}">${esc(g.label)}</button>`
  ).join('')}</div>`;
}

function matchesGroupFilter(groups, filter) {
  if (!filter || filter === 'all') return true;
  if (filter === UNGROUPED.id) return !groups.length;
  return groups.includes(filter);
}

function groupEditorHtml(groups = [], primaries = []) {
  const chosen = normalizeGroups(groups);
  const main = normalizePrimaries(primaries, chosen);
  return `
    <div class="small muted mb-8">Отметьте все задействованные мышцы. Основных может быть несколько — например, жим лёжа нагружает среднюю часть груди и переднюю дельту.</div>
    <div class="small muted mb-8">Задействованные мышцы</div>
    <div class="group-filter" id="group-editor-chips" data-touched="false">
      ${MUSCLE_GROUPS.map((g) => `<button type="button" data-action="group-toggle" data-group="${g.id}" class="muscle-filter ${chosen.includes(g.id) ? 'active' : ''}">${esc(g.label)}</button>`).join('')}
    </div>
    <div class="small muted mt-12 mb-8">Основные мышцы (считаются за полный подход)</div>
    <div class="group-filter" id="group-primary-chips">
      ${MUSCLE_GROUPS.map((g) => `<button type="button" data-action="primary-toggle" data-group="${g.id}" class="muscle-filter ${main.includes(g.id) ? 'active' : ''}">${esc(g.label)}</button>`).join('')}
    </div>`;
}

function readGroupEditor(root) {
  const groups = $$('#group-editor-chips .muscle-filter.active', root).map((el) => el.dataset.group);
  const primaries = $$('#group-primary-chips .muscle-filter.active', root)
    .map((el) => el.dataset.group)
    .filter((id) => groups.includes(id));
  const touched = $('#group-editor-chips', root)?.dataset.touched === 'true';
  return {
    groups,
    primaries,
    primary: primaries[0] || null,
    // Пустой список после ручного снятия всех групп — это «Без группы», а не «ещё не разметили».
    groupsManual: groups.length === 0 && touched
  };
}

function applySuggestedGroups(name) {
  const root = $('#modal-root');
  if (!root) return;
  const box = $('#group-editor-chips', root);
  if (!box || box.dataset.touched === 'true' ||
      $$('.muscle-filter.active', box).length) return;
  const guess = groupsForExercise(name);
  if (!guess.groups.length) return;
  $$('#group-editor-chips .muscle-filter', root).forEach((el) => {
    if (guess.groups.includes(el.dataset.group)) el.classList.add('active');
  });
  $$('#group-primary-chips .muscle-filter', root).forEach((el) => {
    if (guess.primaries.includes(el.dataset.group)) el.classList.add('active');
  });
}

function openGroupEditor(title, initialGroups, initialPrimaries, onSave) {
  openModal({
    title,
    body: groupEditorHtml(initialGroups, initialPrimaries),
    confirmText: 'Сохранить',
    onConfirm: (root) => {
      const result = readGroupEditor(root);
      onSave(result);
      return true;
    }
  });
}

// Перенос разметки между библиотекой, шаблонами, тренировками и CSV.
function groupFieldsFor(source) {
  const groups = normalizeGroups(source?.groups);
  const primaries = normalizePrimaries(source?.primaries || source?.primary, groups);
  return {
    groups,
    primaries,
    primary: primaries[0] || null,
    groupsManual: source?.groupsManual === true
  };
}

function itemType(it) {
  return EXERCISE_TYPES.some((t) => t.id === it?.type) ? it.type : 'weight';
}
function isWeightType(it) { return itemType(it) === 'weight'; }
function isBodyweightType(it) { return itemType(it) === 'bodyweight'; }
// Прогрессия считается и для веса, и для добавленного веса (пояс, блин).
function isProgressiveType(it) { return isWeightType(it) || isBodyweightType(it); }

// Суперсет — пара упражнений со общим отдыхом. Ссылка идёт на id напарника,
// поэтому при копировании тренировки достаточно перестроить id самих упражнений.
function normalizeSuperset(it) {
  const partner = typeof it?.supersetId === 'string' && it.supersetId ? it.supersetId : null;
  it.supersetId = partner && partner !== it.id ? partner : null;
  it.supersetSlot = it.supersetId ? (it.supersetSlot === 'B' ? 'B' : 'A') : null;
}

function supersetPartner(items, item) {
  if (!item?.supersetId) return null;
  return (items || []).find((x) => x.id === item.supersetId) || null;
}

function clearSuperset(items, item) {
  const partnerId = item?.supersetId;
  if (!partnerId) return;
  (items || []).forEach((x) => {
    if (x.id === partnerId || x.id === item.id) {
      x.supersetId = null;
      x.supersetSlot = null;
    }
  });
}

function pairSuperset(items, first, second) {
  if (!first || !second || first.id === second.id) return;
  clearSuperset(items, first);
  clearSuperset(items, second);
  first.supersetId = second.id;
  first.supersetSlot = 'A';
  second.supersetId = first.id;
  second.supersetSlot = 'B';
}

// Копия тренировки/шаблона: суперсет необходимо перенаправить на новые id.
function cloneItemsWithSupersets(items) {
  const ids = new Map();
  items.forEach((it) => ids.set(it.id, uid()));
  return items.map((it) => ({
    ...it,
    id: ids.get(it.id),
    supersetId: it.supersetId ? (ids.get(it.supersetId) || null) : null,
    supersetSlot: it.supersetId ? (it.supersetSlot === 'B' ? 'B' : 'A') : null
  }));
}

// Единый путь создания тренировки из шаблона: обычный старт и старт из плана.
// Шаблон хранит цель, тренировка — только факт. Значения шаблона уходят в goal
// и показываются плейсхолдерами, поэтому новая тренировка всегда пустая.
function workoutFromGroupDay(day, extra = {}) {
  return {
    id: uid(),
    date: dateStr(),
    notes: '',
    ...extra,
    planTemplateId: null,
    planGroupId: day?.id || null,
    planGroupName: day?.name || 'День по группам',
    planGroupTargets: normalizeGroupTargets(day?.targets),
    warmup: cloneWarmup(null),
    items: []
  };
}

function workoutFromTemplate(tpl, extra = {}) {
  return {
    id: uid(),
    date: dateStr(),
    notes: '',
    ...extra,
    warmup: cloneWarmup(tpl.warmup),
    items: cloneItemsWithSupersets(tpl.items.map((it) => ({
      exerciseId: it.exerciseId || null,
      name: it.name,
      type: itemType(it),
      equipment: exerciseEquipment(it),
      note: it.note || '',
      restSeconds: it.restSeconds ?? null,
      ...groupFieldsFor(it),
      supersetId: it.supersetId || null,
      supersetSlot: it.supersetSlot || null,
      sets: (it.sets && it.sets.length ? it.sets : [blankSet(itemType(it))])
        .map((s) => ({
          id: uid(),
          weight: '', reps: '', rir: '',
          durationSec: itemType(it) === 'timed' || itemType(it) === 'cardio' ? '' : null,
          speedKmh: itemType(it) === 'cardio' ? '' : null,
          inclinePct: itemType(it) === 'cardio' ? '' : null,
          distanceKm: null, paceSecPerKm: null, profile: itemType(it) === 'cardio' ? 'steady' : null,
          // RIR относится к конкретной попытке: в новую тренировку он не переносится.
          goal: normalizeGoal({
            weight: s.weight, reps: s.reps, durationSec: s.durationSec,
            speedKmh: s.speedKmh, inclinePct: s.inclinePct,
            distanceKm: s.distanceKm, paceSecPerKm: s.paceSecPerKm, profile: s.profile
          }),
          tag: setTag(s)
        }))
    })))
  };
}

function setTag(s) { return s?.tag || 'normal'; }
// RIR (reps in reserve) — целое число 0..10. null означает некорректный ввод.
function normalizeRir(value) {
  if (value === '' || value === null || value === undefined) return '';
  const n = Number(String(value).replace(',', '.').trim());
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  return rounded >= 0 && rounded <= 10 ? rounded : null;
}
function rirLabel(value) {
  const rir = normalizeRir(value);
  return rir === '' || rir === null ? '' : `RIR ${rir}`;
}
function withRir(text, s) {
  const rir = rirLabel(s?.rir);
  return rir ? `${text} · ${rir}` : text;
}
function rirAdvice(value) {
  const rir = normalizeRir(value);
  if (rir === '' || rir === null) return '';
  if (rir <= 1) return `RIR ${rir} — почти отказ: в следующий раз можно добавить 2,5 кг.`;
  if (rir <= 2) return `RIR ${rir} — рабочий диапазон: сохраните вес и попробуйте +1 повторение.`;
  return `RIR ${rir}+ — легко: повторите вес или добавьте 1–2 повторения.`;
}
function workoutRirValues(w) {
  const out = [];
  (w?.items || []).forEach((it) => workingSets(it).forEach((s) => {
    const rir = normalizeRir(s.rir);
    if (rir !== '' && rir !== null) out.push(rir);
  }));
  return out;
}
function avgRir(w) {
  const vals = workoutRirValues(w);
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10) / 10 : null;
}
const DAY_MS = 86400000;
function weekStartOf(value) {
  const d = value instanceof Date
    ? new Date(value.getTime())
    : new Date(`${String(value || '').slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dateStr(d);
}
function statsForWorkouts(list) {
  const result = { count: 0, volume: 0, sets: 0, rirCount: 0, rirAvg: null };
  let rirSum = 0;
  (list || []).filter(workoutHasData).forEach((w) => {
    result.count++;
    result.volume += workoutVolume(w);
    (w.items || []).forEach((it) => { result.sets += it.sets.length; });
    workoutRirValues(w).forEach((v) => { rirSum += v; result.rirCount++; });
  });
  result.rirAvg = result.rirCount ? Math.round(rirSum / result.rirCount * 10) / 10 : null;
  return result;
}
// Ранняя усталость: RIR падает, а объём растёт — пора задуматься о делоаде
// раньше, чем случится два провала по повторениям.
function fatigueSignal() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const curFrom = dateStr(new Date(today.getTime() - 13 * DAY_MS));
  const prevFrom = dateStr(new Date(today.getTime() - 27 * DAY_MS));
  const prevTo = dateStr(new Date(today.getTime() - 14 * DAY_MS));
  const inRange = (from, to) => data.workouts.filter((w) => w.date >= from && w.date <= to);
  const cur = statsForWorkouts(inRange(curFrom, dateStr(today)));
  const prev = statsForWorkouts(inRange(prevFrom, prevTo));
  if (cur.rirCount < 2 || prev.rirCount < 2 || prev.volume <= 0) return null;
  const rirDrop = Math.round((prev.rirAvg - cur.rirAvg) * 10) / 10;
  const growth = Math.round((cur.volume - prev.volume) / prev.volume * 100);
  if (rirDrop < 0.5 || growth < 10) return null;
  return {
    rirDrop, growth,
    text: `За 2 недели средний RIR упал на ${fmtNum(rirDrop)}, а объём вырос на ${growth}%. Похоже на накопление усталости — рассмотрите делоад.`
  };
}
// Каждый пустой подход получает собственный id — нельзя переиспользовать один объект.
function blankSet(type = 'weight') {
  const t = itemType({ type });
  const cardio = t === 'cardio';
  return {
    id: uid(),
    weight: '',
    reps: '',
    rir: '',
    durationSec: t === 'timed' || cardio ? '' : null,
    speedKmh: cardio ? '' : null,
    inclinePct: cardio ? '' : null,
    distanceKm: null,
    paceSecPerKm: null,
    profile: cardio ? 'steady' : null,
    goal: null,
    tag: 'normal'
  };
}

// Цель из шаблона лежит отдельно от факта: в тренировке это только плейсхолдер.
function normalizeGoal(value) {
  if (!value || typeof value !== 'object') return null;
  const goal = {};
  ['weight', 'reps', 'durationSec', 'speedKmh', 'inclinePct', 'distanceKm', 'paceSecPerKm'].forEach((k) => {
    if (value[k] !== undefined && value[k] !== null && value[k] !== '') goal[k] = value[k];
  });
  if (CARDIO_PROFILES.some((p) => p.id === value.profile)) goal.profile = value.profile;
  return Object.keys(goal).length ? goal : null;
}
function isWarmup(s) { return setTag(s) === 'warmup'; }
function setVolume(s, type = 'weight') {
  if (isWarmup(s) || type !== 'weight') return 0;
  return (num(s.weight) ?? 0) * (num(s.reps) ?? 0);
}
function itemVolume(it) { return it.sets.reduce((n, s) => n + setVolume(s, itemType(it)), 0); }
function workoutVolume(w) { return w.items.reduce((n, it) => n + itemVolume(it), 0); }

// Длительность тренировки: завершённая берётся из сохранённого значения,
// незавершённая считается до текущего момента.
function workoutDuration(w) {
  if (!w || !w.startedAt) return 0;
  if (Number.isFinite(w.durationSec)) return Math.max(0, Math.round(w.durationSec));
  const start = new Date(w.startedAt).getTime();
  const end = w.finishedAt ? new Date(w.finishedAt).getTime() : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  return Math.max(0, Math.round((end - start) / 1000));
}
function durationText(sec) {
  const mins = Math.floor(Math.max(0, sec) / 60);
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return hours ? `${hours} ч ${rest} мин` : `${mins} мин`;
}
function timeLabel(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function sameWeekdayDate(date) {
  const d = parseDate(date);
  d.setDate(d.getDate() - 7);
  return dateStr(d);
}

function comparisonMode() {
  return data?.settings?.comparisonMode === 'same_weekday' ? 'same_weekday' : 'last';
}

function comparisonLabel() {
  return comparisonMode() === 'same_weekday' ? 'в тот же день прошлой недели' : 'к прошлой';
}

function referenceWorkout(date, excludeWorkoutId = null) {
  if (!date) return null;
  if (comparisonMode() === 'same_weekday') {
    const target = sameWeekdayDate(date);
    return data.workouts
      .filter((x) => x.id !== excludeWorkoutId && workoutHasData(x) && x.date === target)
      .sort((a, b) => String(b.startedAt || '').localeCompare(String(a.startedAt || '')))[0] || null;
  }
  return data.workouts
    .filter((x) => x.id !== excludeWorkoutId && workoutHasData(x) && x.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date) ||
      String(b.startedAt || '').localeCompare(String(a.startedAt || '')))[0] || null;
}

function referenceItem(key, excludeWorkoutId, beforeDate) {
  const ref = referenceWorkout(beforeDate, excludeWorkoutId);
  if (ref) return ref.items.find((it) => exerciseKey(it) === key) || null;
  if (comparisonMode() === 'same_weekday') return null;
  const w = workoutsForExercise(key).find((x) => x.id !== excludeWorkoutId &&
    (!beforeDate || x.date < beforeDate));
  return w ? w.items.find((it) => exerciseKey(it) === key) || null : null;
}

function lastItemFor(key, excludeWorkoutId, beforeDate) {
  return referenceItem(key, excludeWorkoutId, beforeDate);
}

function lastSetFor(key, excludeWorkoutId, beforeDate) {
  const item = lastItemFor(key, excludeWorkoutId, beforeDate);
  if (!item) return null;
  const sets = item.sets.filter((s) => !isWarmup(s) && setHasValue(s));
  return sets.length ? sets[sets.length - 1] : null;
}

function workoutHasData(w) {
  if (String(w.notes || '').trim()) return true;
  if (w.warmup?.enabled && ((w.warmup.done || []).length || (w.warmup.items || []).length)) return true;
  return (w.items || []).some((it) =>
    String(it.note || '').trim() || it.sets.some(setHasValue));
}

function pruneEmptyWorkouts() {
  const before = data.workouts.length;
  // Текущая пустая сессия тоже удаляется при выходе — ждать следующего запуска не нужно.
  data.workouts = data.workouts.filter(workoutHasData);
  if (data.workouts.length !== before) saveData();
}

function bestOtherWeight(key, setId) {
  let best = 0;
  data.workouts.forEach((w) => w.items.forEach((it) => {
    if (exerciseKey(it) !== key) return;
    it.sets.forEach((s) => {
      if (s.id === setId || isWarmup(s)) return;
      best = Math.max(best, num(s.weight) ?? 0);
    });
  }));
  return best;
}

function oneRepMax(set) {
  const weight = num(set.weight) ?? 0;
  const reps = num(set.reps) ?? 0;
  if (weight <= 0) return 0;
  return weight * (1 + Math.min(reps, 30) / 30);
}

function bestOtherOneRep(key, setId) {
  let best = 0;
  data.workouts.forEach((w) => w.items.forEach((it) => {
    if (exerciseKey(it) !== key || !isWeightType(it)) return;
    it.sets.forEach((s) => {
      if (s.id === setId || isWarmup(s)) return;
      best = Math.max(best, oneRepMax(s));
    });
  }));
  return best;
}

function recordsFor(key) {
  const all = [];
  data.workouts.forEach((w) => w.items.forEach((it) => {
    if (exerciseKey(it) !== key || !isWeightType(it)) return;
    it.sets.forEach((s) => {
      if (isWarmup(s)) return;
      const weight = num(s.weight) ?? 0;
      const reps = num(s.reps) ?? 0;
      if (weight > 0 || reps > 0) all.push({ weight, reps, date: w.date, setId: s.id });
    });
  }));
  if (!all.length) return null;

  const best = all.reduce((a, b) => (b.weight > a.weight ? b : a));
  const oneRep = all.filter((s) => s.reps === 1).sort((a, b) => b.weight - a.weight)[0] || null;
  const estimate = all.reduce((a, b) => {
    const value = b.weight * (1 + b.reps / 30);
    return value > a.value ? { value, set: b } : a;
  }, { value: 0, set: null });

  return { best, oneRep, estimate };
}

/* ---------- План и прогрессия ---------- */

function weekdayNumber(date = new Date()) { return (date.getDay() + 6) % 7 + 1; } // 1 = Пн, 7 = Вс
function weekdayLabel(n) { return WEEKDAY_LABELS[Number(n) - 1] || ''; }

function weekBounds(base = new Date()) {
  const d = new Date(base);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const from = dateStr(d);
  d.setDate(d.getDate() + 6);
  return { from, to: dateStr(d) };
}

function weekKey(date) { return weekBounds(parseDate(date)).from; }

function weeklyStreak() {
  const counts = new Map();
  data.workouts.filter(workoutHasData).forEach((w) => {
    const key = weekKey(w.date);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  let cursor = weekBounds().from;
  // Текущая неделя может быть неполной — начинаем со предыдущей, если в ней уже 3+.
  if ((counts.get(cursor) || 0) < 3) {
    const d = parseDate(cursor);
    d.setDate(d.getDate() - 7);
    cursor = dateStr(d);
  }
  let streak = 0;
  while ((counts.get(cursor) || 0) >= 3) {
    streak++;
    const d = parseDate(cursor);
    d.setDate(d.getDate() - 7);
    cursor = dateStr(d);
  }
  return streak;
}

function planTemplates() {
  return data.plan.slots.map((id) => getTemplate(id)).filter(Boolean);
}

function planGroupSlot(index) {
  return data.plan?.groupSlots?.[index] || null;
}

function planSlotCount() {
  let max = data.plan?.slots?.length || 0;
  Object.keys(data.plan?.groupSlots || {}).forEach((key) => {
    const index = Number(key);
    if (Number.isInteger(index) && index >= 0) max = Math.max(max, index + 1);
  });
  return max;
}

function planSlotAt(index) {
  const template = getTemplate(data.plan.slots[index]);
  const group = planGroupSlot(index);
  if (!template && !group) return null;
  return { index, template, group, kind: template ? 'template' : 'groups' };
}

function planSlotEntries() {
  const entries = [];
  for (let i = 0; i < planSlotCount(); i++) {
    const entry = planSlotAt(i);
    if (entry) entries.push(entry);
  }
  return entries;
}

function planTargetsText(targets) {
  return MUSCLE_GROUPS.filter((g) => targets && targets[g.id])
    .map((g) => `${g.label} ${targets[g.id]}`).join(' · ');
}

function dayGroupChipsHtml(selected = []) {
  const chosen = normalizeGroups(selected);
  return `<div class="group-filter" id="day-group-chips">
    ${MUSCLE_GROUPS.map((g) => `<button type="button" data-action="day-group-toggle" data-group="${g.id}" class="muscle-filter ${chosen.includes(g.id) ? 'active' : ''}">${esc(g.label)}</button>`).join('')}
  </div>`;
}

function readDayGroupChips(root) {
  return $$('#day-group-chips .muscle-filter.active', root).map((el) => el.dataset.group);
}

function updateDayGroupHint(root = null) {
  const scope = root || document;
  const hint = $('#day-group-hint', scope);
  if (!hint) return;
  const active = $$('#day-group-chips .muscle-filter.active', scope).length;
  if (active > 0) {
    hint.textContent = `Выбрано групп: ${active}`;
    hint.classList.add('hidden');
  } else {
    hint.textContent = 'Выберите хотя бы одну группу';
    hint.classList.remove('hidden');
  }
}

function groupDayPresetById(id) {
  return GROUP_DAY_PRESETS.find((p) => p.id === id) || null;
}

function openGroupDayEditor(slotIndex, options = {}) {
  const standalone = options.standalone === true;
  const existing = standalone ? null : planGroupSlot(slotIndex);
  const selected = existing ? MUSCLE_GROUPS.filter((g) => existing.targets[g.id]).map((g) => g.id) : [];
  const defaultName = standalone ? 'Тренировка по группам' : 'День по группам';
  openModal({
    title: existing ? 'День по группам мышц' : (standalone ? 'Тренировка по группам' : 'Новый день по группам мышц'),
    body: `
      <label class="field"><span>Название дня</span>
        <input type="text" id="day-name" value="${esc(existing?.name || defaultName)}" placeholder="Например, Верх тела" data-focus-key="day-name" maxlength="80">
      </label>
      <div class="row wrap mt-8" id="day-presets">
        <span class="small muted">Пресеты:</span>
        ${GROUP_DAY_PRESETS.map((p) => `<button type="button" class="btn btn-soft btn-sm" data-action="day-preset" data-preset="${p.id}">${esc(p.name)}</button>`).join('')}
      </div>
      <div class="small muted mt-12 mb-8">Отметьте мышцы, которые тренируете в этот день. Упражнения выберете в зале — приложение покажет, сколько подходов ещё осталось на группу.</div>
      ${dayGroupChipsHtml(selected)}
      <div class="small muted mt-8" id="day-group-hint">Выберите хотя бы одну группу</div>
      <div class="small muted mt-8">Если нужной мышцы нет в списке — выберите ближайшую часть (например, «Середина груди»).</div>`,
    confirmText: 'Далее',
    onConfirm: (root) => {
      const name = ($('#day-name', root)?.value || '').trim() || defaultName;
      const groups = readDayGroupChips(root);
      if (!groups.length) { toast('Выберите хотя бы одну группу мышц', 'error'); return false; }
      const preset = groupDayPresetById(root.dataset?.preset || '');
      const presetTargets = preset ? normalizeGroupTargets(preset.targets) : {};
      const targets = {};
      groups.forEach((g) => {
        targets[g] = presetTargets[g] || existing?.targets?.[g] || 3;
      });
      setTimeout(() => openGroupDaySetsEditor(slotIndex, {
        id: existing?.id || uid(), name, targets, groups
      }, options), 0);
      return true;
    }
  });
  updateDayGroupHint();
}

function openGroupDaySetsEditor(slotIndex, draft, options = {}) {
  openModal({
    title: 'Подходы на группы',
    body: `
      <div class="small muted mb-12">${esc(draft.name)} · сколько рабочих подходов запланировать на каждую группу. Упражнения и оборудование выберете уже в зале.</div>
      ${draft.groups.map((id) => `
        <div class="day-target-row">
          <span class="grow">${esc(groupLabel(id))}</span>
          <input type="number" id="day-sets-${id}" min="1" max="20" step="1" inputmode="numeric" value="${draft.targets[id] || 3}" aria-label="Подходов на ${esc(groupLabel(id))}">
        </div>`).join('')}
      <div class="small muted mt-12">Подходы засчитываются по группам мышц выбранных упражнений: основная мышца — 1 подход, остальные задействованные — 0,5. Разминочные подходы не входят в зачёт.</div>`,
    confirmText: 'Сохранить',
    onConfirm: (root) => {
      const targets = {};
      draft.groups.forEach((id) => {
        const v = Math.round(Number($(`#day-sets-${id}`, root)?.value));
        targets[id] = Number.isFinite(v) && v >= 1 ? Math.min(20, v) : 3;
      });
      if (options.standalone) {
        // Разовая тренировка по группам не создаёт слот в data.plan.
        const nw = workoutFromGroupDay({ ...draft, targets }, { planSlot: null });
        data.workouts.push(nw);
        saveData();
        ui.workoutId = nw.id;
        ui.view = 'workout';
        render();
        toast(`Начата тренировка: ${draft.name}`, 'success');
        return true;
      }
      const index = Number.isInteger(slotIndex) ? slotIndex : planSlotCount();
      while (data.plan.slots.length <= index) data.plan.slots.push('');
      data.plan.slots[index] = '';
      if (!data.plan.groupSlots || typeof data.plan.groupSlots !== 'object') data.plan.groupSlots = {};
      data.plan.groupSlots[index] = { id: draft.id, name: draft.name, targets };
      saveData();
      render();
      toast(`Слот ${index + 1}: ${draft.name}`, 'success');
      return true;
    }
  });
}

// Ротация считается по фактически выполненным слотам: пропущенный день не создаёт долг.
function planNextIndex() {
  const entries = planSlotEntries();
  if (!entries.length) return 0;
  const last = data.workouts
    .filter((w) => workoutHasData(w) && w.date <= dateStr() &&
      ((Number.isInteger(w.planSlot) && w.planSlot >= 0) || w.planTemplateId))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))[0];
  if (last) {
    let pos = Number.isInteger(last.planSlot) ? entries.findIndex((e) => e.index === last.planSlot) : -1;
    if (pos < 0 && last.planTemplateId) {
      pos = entries.findIndex((e) => e.template && e.template.id === last.planTemplateId);
    }
    if (pos >= 0) return entries[(pos + 1) % entries.length].index;
  }
  return entries[data.plan.startIndex % entries.length].index;
}

function planNext(date = new Date()) {
  const entries = planSlotEntries();
  if (!entries.length) return null;
  const today = dateStr(date);

  if (data.plan.mode === 'weekdays') {
    const days = [...data.plan.days].sort((a, b) => a - b);
    if (!days.length) return null;
    const n = weekdayNumber(date);
    const todayIdx = days.indexOf(n);
    if (todayIdx >= 0) {
      const entry = entries[todayIdx % entries.length];
      return { ...entry, slot: entry.index, isToday: true, day: n, date: today };
    }
    const nextDay = days.find((d) => d > n) ?? days[0];
    const nextIdx = days.indexOf(nextDay);
    const target = new Date(date);
    let shift = nextDay - n;
    if (shift <= 0) shift += 7;
    target.setDate(target.getDate() + shift);
    const entry = entries[nextIdx % entries.length];
    return { ...entry, slot: entry.index, isToday: false, day: nextDay, date: dateStr(target) };
  }

  const slot = planNextIndex();
  const entry = entries.find((e) => e.index === slot) || entries[0];
  return { ...entry, slot: entry.index, isToday: true, day: null, date: today };
}

function planTodayDone(date = dateStr()) {
  return data.workouts.some((w) => w.date === date &&
    ((Number.isInteger(w.planSlot) && w.planSlot >= 0) || w.planTemplateId));
}

function planDeloadActive() {
  const d = data.plan.deload || {};
  return d.active === true && (!d.until || d.until >= dateStr());
}

function planTarget(group) {
  return data.plan.targets[group] || VOLUME_TARGETS[group] || { min: 9, max: 15 };
}

function planRange(key) {
  const r = data.plan.ranges[key];
  return r && Number.isFinite(r.min) && Number.isFinite(r.max) ? r : { min: 6, max: 8 };
}

function roundWeight(n) { return Math.round((Number(n) + Number.EPSILON) / 2.5) * 2.5; }
function reducedWeight(n) { return Math.max(2.5, roundWeight(Number(n) * 0.9)); }

function workingSets(item) {
  return (item?.sets || []).filter((s) => !isWarmup(s) && setHasValue(s));
}

function planMissStreak(key, excludeWorkoutId, beforeDate, range) {
  let streak = 0;
  for (const w of workoutsForExercise(key)) {
    if (w.id === excludeWorkoutId || (beforeDate && w.date >= beforeDate)) continue;
    const item = w.items.find((it) => exerciseKey(it) === key);
    const sets = workingSets(item).filter((s) => isWeightType(item));
    if (!sets.length) continue;
    const reps = sets.map((s) => num(s.reps) ?? 0);
    if (reps.some((r) => r < range.min)) streak++;
    else break;
  }
  return streak;
}

function progressionFor(item, workout) {
  if (!item || !isProgressiveType(item)) return null;
  const key = exerciseKey(item);
  const prevItem = lastItemFor(key, workout?.id, workout?.date);
  const prevSets = workingSets(prevItem).filter((s) => isBodyweightType(item)
    ? (num(s.reps) ?? 0) > 0 : (num(s.weight) ?? 0) > 0);
  if (!prevSets.length) return null;

  const range = planRange(key);
  const last = prevSets[prevSets.length - 1];
  const weight = num(last.weight) ?? 0;
  const reps = prevSets.map((s) => num(s.reps) ?? 0);
  const misses = planMissStreak(key, workout?.id, workout?.date, range);
  let suggested = weight;
  let note = `Цель ${range.min}–${range.max} повт.`;

  if (planDeloadActive()) {
    suggested = reducedWeight(weight);
    note = 'Делоад: вес −10%, вернитесь к технике';
  } else if (misses >= 2) {
    suggested = reducedWeight(weight);
    note = `${misses} тренировки ниже ${range.min} повт. — снизьте на 10% и отработайте технику`;
  } else if (reps.every((r) => r >= range.max)) {
    suggested = roundWeight(weight + 2.5);
    note = `Все подходы ${range.max}+ — добавьте 2,5 кг и начните с ${range.min}`;
  } else if (reps.some((r) => r < range.min)) {
    note = `Доберите ${range.min} повт. во всех подходах, вес не меняем`;
  }

  const bwFlag = isBodyweightType(item);
  const prevText = prevSets.map((s) => `${bwFlag ? '+' : ''}${fmtNum(s.weight)}×${fmtNum(s.reps)}`).join(' · ');
  return {
    key, prevText, weight, suggested, range, misses, note,
    bodyweight: bwFlag,
    text: `Сегодня ${bwFlag ? '+' : ''}${fmtNum(suggested)} кг × ${range.min}–${range.max} · ${note}`
  };
}

// Упражнения, реально выбранные в групповых тренировках за последние дни.
// Нужны для прогрессии и делоада: шаблоны плана могут вообще не использовать
// те упражнения, что человек делает в зале.
function recentGroupExercises(days = 28) {
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - days);
  const from = dateStr(since);
  const map = new Map();
  data.workouts.forEach((w) => {
    if (!w || w.date < from) return;
    const isGroup = !!(w.planGroupId || w.planGroupName ||
      Object.keys(normalizeGroupTargets(w.planGroupTargets)).length);
    if (!isGroup) return;
    (w.items || []).forEach((it) => {
      const key = exerciseKey(it);
      if (!map.has(key)) map.set(key, it.name);
    });
  });
  return Array.from(map, ([key, name]) => ({ key, name }));
}

function planDeloadSuggestion() {
  const keys = new Set();
  planTemplates().forEach((t) => t.items.forEach((it) => keys.add(exerciseKey(it))));
  recentGroupExercises(28).forEach((it) => keys.add(it.key));
  let worst = 0;
  let name = '';
  keys.forEach((key) => {
    const miss = planMissStreak(key, null, null, planRange(key));
    if (miss > worst) { worst = miss; name = key.startsWith('id:') ? (getExercise(key.slice(3))?.name || '') : key.slice(5); }
  });
  return { needed: worst >= 2, misses: worst, name };
}

// Включаем делоад один раз на серию провалов: autoKey не даёт включить его
// повторно при каждом сохранении или сразу после ручного завершения.
function maybeAutoDeload() {
  const deload = data.plan?.deload;
  if (!deload || deload.active || deload.autoKey) return;
  const suggestion = planDeloadSuggestion();
  if (!suggestion.needed) return;
  const until = new Date();
  until.setDate(until.getDate() + 14);
  deload.active = true;
  deload.until = dateStr(until);
  deload.autoKey = `${suggestion.name}|${suggestion.misses}`;
  toast('Автоматически включён делоад на 2 недели', 'success');
}

const FULLBODY_PRESET = [
  { id: 'preset-tpl-a', name: 'Фулбоди A', items: [
    { key: 'squat', name: 'Присед со штангой', groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads'], rest: 120, reps: '6' },
    { key: 'bench', name: 'Жим лёжа', groups: ['mid_chest', 'upper_chest', 'front_delt', 'triceps'], primaries: ['mid_chest', 'front_delt'], rest: 120, reps: '6' },
    { key: 'row-low', name: 'Тяга нижнего блока', groups: ['rhomboids', 'lats', 'traps', 'teres_major', 'biceps'], primaries: ['rhomboids', 'lats'], rest: 120, reps: '6' },
    { key: 'ohp', name: 'Жим сидя', groups: ['front_delt', 'side_delt', 'triceps'], primaries: ['front_delt', 'side_delt'], rest: 90, reps: '8' },
    { key: 'curl', name: 'Подъём на бицепс', groups: ['biceps'], primaries: ['biceps'], rest: 75, reps: '10' },
    { key: 'plank', name: 'Планка', groups: ['abs'], primaries: ['abs'], type: 'timed', rest: 60, reps: '1' }
  ] },
  { id: 'preset-tpl-b', name: 'Фулбоди B', items: [
    { key: 'deadlift', name: 'Становая тяга', groups: ['glutes', 'quads', 'hamstrings', 'lats', 'traps'], primaries: ['glutes', 'lats'], rest: 120, reps: '5' },
    { key: 'pullup', name: 'Подтягивания', groups: ['lats', 'teres_major', 'rhomboids', 'biceps'], primaries: ['lats'], type: 'bodyweight', rest: 120, reps: '6' },
    { key: 'legpress', name: 'Жим ног', groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads'], rest: 120, reps: '8' },
    { key: 'dbbench', name: 'Жим гантелей лёжа', groups: ['mid_chest', 'upper_chest', 'front_delt', 'triceps'], primaries: ['mid_chest', 'front_delt'], rest: 120, reps: '8' },
    { key: 'dbrow', name: 'Тяга гантели в наклоне', groups: ['rhomboids', 'lats', 'traps', 'teres_major', 'biceps'], primaries: ['rhomboids', 'lats'], rest: 90, reps: '8' },
    { key: 'calves', name: 'Подъём на носки', groups: ['calves'], primaries: ['calves'], rest: 60, reps: '12' }
  ] },
  { id: 'preset-tpl-c', name: 'Фулбоди C', items: [
    { key: 'lunge', name: 'Выпады', groups: ['quads', 'glutes', 'hamstrings'], primaries: ['quads'], rest: 120, reps: '8' },
    { key: 'military', name: 'Жим над головой', groups: ['front_delt', 'side_delt', 'triceps'], primaries: ['front_delt', 'side_delt'], rest: 120, reps: '6' },
    { key: 'rearfly', name: 'Разведение рук назад', groups: ['rear_delt', 'rhomboids', 'traps'], primaries: ['rear_delt', 'rhomboids'], rest: 60, reps: '12' },
    { key: 'latpulldown', name: 'Тяга верхнего блока', groups: ['lats', 'teres_major', 'rhomboids', 'biceps'], primaries: ['lats'], rest: 120, reps: '8' },
    { key: 'dips', name: 'Отжимания на брусьях', groups: ['lower_chest', 'mid_chest', 'triceps'], primaries: ['lower_chest'], type: 'bodyweight', rest: 90, reps: '8' },
    { key: 'rdl', name: 'Румынская тяга', groups: ['hamstrings', 'glutes'], primaries: ['hamstrings'], rest: 120, reps: '8' },
    { key: 'crunch', name: 'Скручивания', groups: ['abs'], primaries: ['abs'], type: 'bodyweight', rest: 60, reps: '12' }
  ] }
];

function ensureFullbodyPreset() {
  const ids = [];
  FULLBODY_PRESET.forEach((preset) => {
    const exerciseIds = preset.items.map((spec) => {
      const lower = spec.name.toLowerCase();
      let ex = data.exercises.find((e) => String(e.name).trim().toLowerCase() === lower);
      if (!ex) {
        ex = {
          id: `preset-ex-${spec.key}`, name: spec.name,
          ...groupFieldsFor({ groups: spec.groups, primaries: spec.primaries }),
          type: spec.type || 'weight'
        };
        data.exercises.push(ex);
      }
      return ex.id;
    });

    let tpl = getTemplate(preset.id) || data.templates.find((t) => t.name === preset.name);
    if (!tpl) {
      tpl = {
        id: preset.id,
        name: preset.name,
        items: preset.items.map((spec, idx) => {
          const type = spec.type || 'weight';
          return {
            id: uid(), exerciseId: exerciseIds[idx], name: spec.name, type, note: '',
            restSeconds: spec.rest,
            ...groupFieldsFor({ groups: spec.groups, primaries: spec.primaries }),
            supersetId: null, supersetSlot: null,
            sets: [0, 1, 2].map(() => ({ ...blankSet(type), reps: spec.reps }))
          };
        })
      };
      data.templates.push(tpl);
    }
    ids.push(tpl.id);
  });
  return ids;
}

/* ---------- Рендер ---------- */

/* ---------- Онбординг первого запуска ---------- */

const ONBOARDING_STEPS = 3;

function finishOnboarding(nextView) {
  data.settings.onboardingDone = true;
  ui.onboardingStep = 0;
  if (nextView) ui.view = nextView;
  saveData();
  render();
  if (nextView === 'plan') toast('Настройте план тренировок');
}

function renderOnboarding() {
  applyTheme();
  const banner = $('#timer-banner');
  if (banner) { banner.classList.add('hidden'); banner.innerHTML = ''; }
  const nav = $('#bottom-nav');
  if (nav) nav.innerHTML = '';
  if (modalState) closeModal();
  document.body.classList.remove('timer-active');
  const step = Math.max(0, Math.min(ONBOARDING_STEPS - 1, Number(ui.onboardingStep) || 0));
  const goal = data.settings.fitnessGoal;
  const dots = Array.from({ length: ONBOARDING_STEPS }, (_, i) =>
    `<span class="onboarding-dot${i === step ? ' active' : ''}"></span>`).join('');
  let body = '';
  if (step === 0) {
    body = `
      <h1>Добро пожаловать!</h1>
      <p class="muted">Дневник тренировок записывает подходы, считает прогресс и подсказывает, что тренировать сегодня. Ответьте на пару вопросов — или пропустите, всё можно настроить позже.</p>
      <div class="card mt-16">
        <h3 class="mt-0">Какая у вас цель?</h3>
        <div class="row wrap">
          ${[['strength', 'Сила и мышцы'], ['tone', 'Тонус и форма'], ['health', 'Поддерживать здоровье']].map(([id, label]) =>
            `<button type="button" class="btn btn-sm ${goal === id ? 'btn-primary' : 'btn-soft'}" data-action="onboarding-goal" data-goal="${id}">${label}</button>`).join('')}
        </div>
        <div class="small muted mt-8">Это подсказка для старта, её можно изменить позже.</div>
      </div>`;
  } else if (step === 1) {
    body = `
      <h1>План тренировок</h1>
      <p class="muted">План подсказывает, что делать сегодня: по дням недели или плавающей ротацией. Дни можно собрать по группам мышц с целями по подходам или из своих шаблонов.</p>
      <div class="card mt-16">
        <button type="button" class="btn btn-soft btn-sm" data-action="onboarding-open-plan">${ic('calendar', 'sm')} Открыть план</button>
        <div class="small muted mt-8">План необязателен — можно просто начинать тренировки вручную.</div>
      </div>`;
  } else {
    body = `
      <h1>Как вводить подход</h1>
      <p class="muted">В тренировке у каждого упражнения есть строки подходов. Заполняйте вес и повторения — остальное приложение посчитает само.</p>
      <div class="card mt-16">
        <div class="onboarding-example tiny muted"><span>№</span><span>Вес, кг</span><span>Повт.</span><span>RIR</span></div>
        <div class="onboarding-example"><span class="set-num">1</span><span>60</span><span>8</span><span>2</span></div>
        <div class="small muted mt-8">RIR — сколько повторений осталось до отказа (0–10). После подхода запустится таймер отдыха, а прошлые результаты видны подсказкой.</div>
      </div>`;
  }
  $('#app').innerHTML = `
    <div class="onboarding">
      <div class="row-between onboarding-top">
        <div class="onboarding-dots">${dots}</div>
        <button type="button" class="btn btn-ghost btn-sm" data-action="onboarding-skip">Пропустить</button>
      </div>
      ${body}
      <div class="row onboarding-actions">
        ${step > 0 ? `<button type="button" class="btn btn-soft" data-action="onboarding-prev">Назад</button>` : ''}
        ${step < ONBOARDING_STEPS - 1
          ? `<button type="button" class="btn btn-primary grow" data-action="onboarding-next">Далее</button>`
          : `<button type="button" class="btn btn-primary grow" data-action="onboarding-finish">${ic('check', 'sm')} Начать</button>`}
      </div>
      <div class="small muted center mt-16">Шаг ${step + 1} из ${ONBOARDING_STEPS}</div>
    </div>`;
}

function render(opts = {}) {
  applyTheme();
  // Заблокированное состояние не должно показывать никаких данных тренировок.
  if (secureMode && !secureUnlocked) { renderLockScreen(); return; }
  if (!data.settings.onboardingDone) { renderOnboarding(); return; }

  const active = document.activeElement;
  let focusKey = opts.focusKey || active?.dataset?.focusKey || null;
  let selStart = null, selEnd = null;
  if (active && focusKey && typeof active.selectionStart === 'number') {
    selStart = active.selectionStart;
    selEnd = active.selectionEnd;
  }

  renderNav();
  renderTimerBanner();

  const app = $('#app');
  switch (ui.view) {
    case 'workouts': app.innerHTML = viewWorkouts(); break;
    case 'workout': app.innerHTML = viewWorkout(); break;
    case 'plan': app.innerHTML = viewPlan(); break;
    case 'exercises': app.innerHTML = viewExercises(); break;
    case 'templates': app.innerHTML = viewTemplates(); break;
    case 'template': app.innerHTML = viewTemplate(); break;
    case 'progress': app.innerHTML = viewProgress(); break;
    case 'measurements': app.innerHTML = viewMeasurements(); break;
    case 'settings': app.innerHTML = viewSettings(); break;
    default: app.innerHTML = viewWorkouts();
  }

  if (focusKey) {
    const el = $$('[data-focus-key]').find((n) => n.dataset.focusKey === focusKey);
    if (el) {
      el.focus();
      if (selStart !== null && typeof el.setSelectionRange === 'function') {
        try { el.setSelectionRange(selStart, selEnd); } catch (err) { /* ignore */ }
      }
    }
  }
  applyKeepAwake();
}

function renderNav() {
  const items = [
    { view: 'workouts', label: 'Тренировки', icon: 'list' },
    { view: 'plan', label: 'План', icon: 'calendar' },
    { view: 'exercises', label: 'Упражнения', icon: 'dumbbell' },
    { view: 'templates', label: 'Шаблоны', icon: 'layers' },
    { view: 'progress', label: 'Прогресс', icon: 'chart' },
    { view: 'measurements', label: 'Замеры', icon: 'tape' },
    { view: 'settings', label: 'Настройки', icon: 'settings' }
  ];
  const active = ui.view === 'workout' ? 'workouts' : ui.view === 'template' ? 'templates' : ui.view;
  $('#bottom-nav').innerHTML = items.map((it) => `
    <button type="button" data-action="nav" data-view="${it.view}" class="${active === it.view ? 'active' : ''}">
      ${ic(it.icon)}<span>${it.label}</span>
    </button>`).join('');
}

function todayPlanCard() {
  const next = planNext();
  if (!next) {
    return `<div class="card plan-today">
      <div class="card-title">План тренировок</div>
      <div class="card-sub mt-8">Настройте сплит и приложение будет подсказывать, что тренировать сегодня.</div>
      <button type="button" class="btn btn-soft btn-sm mt-12" data-action="nav" data-view="plan">${ic('calendar', 'sm')} Настроить план</button>
    </div>`;
  }
  const weekdays = data.plan.mode === 'weekdays';
  const nextName = next.template?.name || next.group?.name || 'Тренировка';
  const title = next.isToday
    ? (weekdays ? `Сегодня: ${esc(nextName)}` : `Следующая: ${esc(nextName)}`)
    : `Следующий слот: ${weekdayLabel(next.day)} · ${esc(nextName)}`;
  const baseSub = weekdays
    ? (next.isToday ? `${weekdayLabel(next.day)} · по расписанию` : `${weekdayLabel(next.day)}, ${fmtDate(next.date)}`)
    : 'Плавающая ротация · пропуск не сбрасывает цикл';
  const sub = [baseSub, next.group ? planTargetsText(next.group.targets) : '']
    .filter(Boolean).join(' · ');
  const streak = weeklyStreak();
  const deload = planDeloadSuggestion();
  return `<div class="card plan-today">
    <div class="row-between">
      <div class="grow">
        <div class="card-title">${title}</div>
        <div class="card-sub">${esc(sub)}</div>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-action="plan-start">${ic('play', 'sm')} Начать</button>
    </div>
    <div class="row wrap tiny muted mt-8">
      <span class="tag">${streak} ${plural(streak, ['неделя', 'недели', 'недель'])} по 3+ тренировки</span>
      ${planTodayDone() ? '<span class="tag">сегодня по плану уже тренировались</span>' : ''}
      ${planDeloadActive() ? '<span class="tag">делоад активен</span>' : ''}
    </div>
    ${deload.needed ? `<div class="deload-hint mt-8">${esc(deload.name || 'Упражнения плана')}: ${deload.misses} тренировки ниже минимума. Подумайте о делоаде.</div>` : ''}
  </div>`;
}

/* ---------- Подсказка установки PWA ---------- */

let deferredInstallPrompt = null;

function isStandalonePwa() {
  try {
    if (navigator.standalone === true) return true;
    return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  } catch (err) { return false; }
}

function isIosBrowser() {
  const ua = navigator.userAgent || '';
  // iPadOS 13+ притворяется Macintosh, но сообщает о сенсорном вводе.
  return /iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1);
}

function installHintKind() {
  if (nativeBridge() || isStandalonePwa() || storageGet(INSTALL_HINT_KEY) === '1') return null;
  if (isIosBrowser()) return 'ios';
  if (deferredInstallPrompt) return 'android';
  return null;
}

function installHintCard() {
  const kind = installHintKind();
  if (!kind) return '';
  return `
    <div class="card install-hint mt-12">
      <div><b>${kind === 'ios' ? 'Добавьте дневник на главный экран' : 'Установите дневник на телефон'}</b></div>
      <div class="small muted mt-8">${kind === 'ios'
        ? 'Откройте страницу в Safari, нажмите «Поделиться» → «На главный экран». Так приложение откроется с домашнего экрана; офлайн и уведомления на iOS требуют 16.4 или новее.'
        : 'Приложение откроется отдельным окном и будет работать без интернета.'}</div>
      ${kind === 'android'
        ? `<button type="button" class="btn btn-primary btn-block mt-8" data-action="install-app">${ic('download')} Установить приложение</button>`
        : ''}
      <button type="button" class="btn btn-ghost btn-sm mt-8" data-action="install-hint-dismiss">Не показывать</button>
    </div>`;
}

/* ---------- Обновление приложения ---------- */

let swRegistration = null;
// idle — ещё не проверяли, checking — идёт запрос, ready — новая версия загружена,
// current — обновлений нет, error — проверить не удалось.
let swUpdateState = 'idle';

function setupServiceWorker(reg) {
  swRegistration = reg;
  if (!reg || typeof reg.addEventListener !== 'function') return;
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      // Первая установка тоже проходит через installed — обновлением считаем только замену воркера.
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        swUpdateState = 'ready';
        render();
      }
    });
  });
}

function waitForRegistration() {
  if (swRegistration) return Promise.resolve(swRegistration);
  const ready = navigator.serviceWorker && navigator.serviceWorker.ready
    ? navigator.serviceWorker.ready.catch(() => null)
    : Promise.resolve(null);
  const timeout = new Promise((resolve) => { setTimeout(() => resolve(null), 4000); });
  return Promise.race([ready, timeout]);
}

async function checkForUpdate() {
  if (swUpdateState === 'checking') return;
  swUpdateState = 'checking';
  render();

  const reg = await waitForRegistration();
  if (!reg || typeof reg.update !== 'function') {
    swUpdateState = 'error';
    render();
    toast('Не удалось проверить обновление', 'error');
    return;
  }
  if (reg !== swRegistration) setupServiceWorker(reg);

  let found = false;
  const onFound = () => { found = true; };
  const pending = () => reg.installing || reg.waiting;
  const finish = (state) => {
    reg.removeEventListener('updatefound', onFound);
    swUpdateState = state;
    render();
  };

  reg.addEventListener('updatefound', onFound);
  try {
    await reg.update();
  } catch (err) {
    finish('error');
    toast('Не удалось проверить обновление', 'error');
    return;
  }
  if (found || pending()) { finish('ready'); return; }
  // Браузер может сообщить о найденной версии чуть позже ответа update().
  setTimeout(() => { if (swUpdateState === 'checking') finish(found || pending() ? 'ready' : 'current'); }, 1500);
}

function updateStatusText() {
  switch (swUpdateState) {
    case 'checking': return 'Проверяем обновление…';
    case 'ready': return 'Обновление загружено. Перезапустите приложение, чтобы применить его.';
    case 'current': return 'У вас последняя версия.';
    case 'error': return 'Не удалось проверить обновление. Проверьте подключение к интернету.';
    default: return '';
  }
}

function updateCard() {
  const canCheck = serviceWorkerAvailable();
  const status = updateStatusText();
  return `
    <div class="card">
      <h3>Приложение и обновления</h3>
      <div class="small muted">Приложение один раз открылось онлайн — дальше работает без интернета. Данные при этом остаются только на этом телефоне.</div>
      ${nativeBridge() ? '<div class="small muted mt-8">В APK обновления приходят вместе с новой версией приложения.</div>' : ''}
      ${canCheck ? `
        <button type="button" class="btn btn-soft btn-block mt-12" data-action="check-update">${ic('reset')} Проверить обновление</button>
        ${status ? `<div class="small muted mt-8">${status}</div>` : ''}
        ${swUpdateState === 'ready' ? `<button type="button" class="btn btn-primary btn-block mt-8" data-action="reload-app">${ic('play')} Перезапустить приложение</button>` : ''}` : ''}
      ${!nativeBridge() && !canCheck ? '<div class="small muted mt-8">Офлайн-кэш и проверка обновлений включаются после открытия страницы по HTTPS.</div>' : ''}
    </div>`;
}

function viewWorkouts() {
  const q = ui.workoutSearch.trim().toLowerCase();
  const workouts = data.workouts.filter((w) => {
    if (!workoutHasData(w)) return false;
    if (!q) return true;
    const haystack = [dayLabel(w.date), w.date, w.notes || '',
      ...w.items.map((it) => it.name)].join(' ').toLowerCase();
    return haystack.includes(q);
  }).sort((a, b) => b.date.localeCompare(a.date));

  const months = new Map();
  workouts.forEach((w) => {
    const key = monthKey(w.date);
    if (!months.has(key)) months.set(key, []);
    months.get(key).push(w);
  });

  const card = (w) => `
    <div class="card clickable" data-action="open-workout" data-id="${w.id}">
      <div class="row-between">
        <div class="grow">
          <div class="card-title">${esc(dayLabel(w.date))}</div>
          <div class="card-sub">${w.items.length} ${plural(w.items.length, ['упражнение', 'упражнения', 'упражнений'])} · ${setsCount(w)} ${plural(setsCount(w), ['подход', 'подхода', 'подходов'])} · Объём ${fmtNum(workoutVolume(w))} кг${workoutDuration(w) ? ` · ${durationText(workoutDuration(w))}` : ''}</div>
          ${groupSummary(w, true)}
        </div>
        <button type="button" class="icon-btn sm danger" data-action="delete-workout" data-id="${w.id}" aria-label="Удалить тренировку">${ic('trash', 'sm')}</button>
      </div>
      ${w.notes ? `<div class="small muted mt-8">${esc(w.notes)}</div>` : ''}
      <button type="button" class="btn btn-soft btn-sm mt-8" data-action="repeat-workout" data-id="${w.id}">${ic('copy', 'sm')} Повторить тренировку</button>
    </div>`;

  return `
    <div class="page-head">
      <div><h1>Тренировки</h1><div class="small muted">Всё хранится только на этом телефоне</div></div>
    </div>
    ${todayPlanCard()}
    ${installHintCard()}
    <button type="button" class="btn btn-primary btn-block" data-action="new-workout">${ic('plus')} Новая тренировка</button>
    <button type="button" class="btn btn-soft btn-block mt-8" data-action="pick-template">${ic('layers')} Начать из шаблона</button>
    <button type="button" class="btn btn-soft btn-block mt-8" data-action="start-group-workout">${ic('dumbbell')} Начать по группам</button>
    <input type="search" id="history-search" data-focus-key="history-search" class="mt-12" placeholder="Поиск по дате, упражнению или заметке" value="${esc(ui.workoutSearch)}" aria-label="Поиск тренировок">
    <div class="small muted mt-8">${workouts.length} ${plural(workouts.length, ['тренировка', 'тренировки', 'тренировок'])}${q ? ' найдено' : ''} · сгруппировано по месяцам</div>

    <div class="mt-16">
      ${workouts.length ? [...months.entries()].map(([month, list]) => `
        <h3 class="section-title">${esc(monthLabel(month))} <span class="muted">· ${list.length}</span></h3>
        ${list.map(card).join('')}`).join('') : `
        <div class="empty">
          ${ic('dumbbell')}
          <div>${q ? 'Ничего не найдено' : 'Пока нет тренировок'}</div>
          <div class="small mt-8">${q ? 'Попробуйте другой запрос' : 'Нажмите «Новая тренировка», чтобы начать'}</div>
        </div>`}
    </div>`;
}

function previousWorkoutFor(w) {
  return referenceWorkout(w.date, w.id);
}

function workoutSummaryCard(w) {
  if (!w.finishedAt) return '';
  const rir = avgRir(w);
  const prev = previousWorkoutFor(w);
  const delta = prev ? workoutVolume(w) - workoutVolume(prev) : null;
  const advice = rir === null
    ? 'Заполните RIR в подходах — подсказки веса станут точнее.'
    : rirAdvice(rir);
  const fatigue = fatigueSignal();
  const weekKey = weekStartOf(w.date);
  const week = statsForWorkouts(data.workouts.filter((x) => weekStartOf(x.date) === weekKey));
  return `
    <div class="card summary-card mt-12">
      <h3 class="mt-0">Итоги тренировки</h3>
      <div class="summary-grid">
        <div><span>Объём</span><b>${fmtNum(workoutVolume(w))} кг</b>${delta === null || !prev ? '' : `<small>${delta >= 0 ? '+' : '−'}${fmtNum(Math.abs(delta))} кг ${comparisonLabel()}</small>`}</div>
        <div><span>Подходы</span><b>${setsCount(w)}</b></div>
        <div><span>Средний RIR</span><b>${rir === null ? '—' : fmtNum(rir)}</b></div>
        <div><span>Время</span><b>${durationText(workoutDuration(w))}</b></div>
      </div>
      <div class="small mt-8">${esc(advice)}</div>
      <h3 class="mt-16">Итоги недели</h3>
      <div class="small muted">${week.count} ${plural(week.count, ['тренировка', 'тренировки', 'тренировок'])} · ${fmtNum(week.volume)} кг · ${week.sets} ${plural(week.sets, ['подход', 'подхода', 'подходов'])} · средний RIR ${week.rirAvg === null ? '—' : fmtNum(week.rirAvg)}</div>
      ${fatigue ? `<div class="fatigue-hint mt-8">${esc(fatigue.text)}</div>` : ''}
      ${groupPlanFactHtml(w)}
    </div>`;
}

function rirTipCard(w) {
  if (data.settings.rirTipSeen || !w.items.some((it) => it.sets.length)) return '';
  if (workoutRirValues(w).length) return '';
  return `
    <div class="card rir-tip mt-12">
      <div class="row-between">
        <div><b>RIR — это запас до отказа</b><div class="small muted">0 — почти отказ, 3+ — легко. Записывайте сразу после подхода: так подсказки веса и делоад будут точнее.</div></div>
        <button type="button" class="btn btn-ghost btn-sm" data-action="rir-help">Подробнее</button>
      </div>
      <button type="button" class="btn btn-soft btn-sm mt-8" data-action="rir-tip-dismiss">Понятно, больше не показывать</button>
    </div>`;
}

function warmupBlockHtml(host, template = false) {
  const warmup = normalizeWarmup(host?.warmup);
  if (!warmup.enabled) {
    return `
      <section class="card warmup-card warmup-off mt-16">
        <div class="row-between">
          <div>
            <div class="card-title">Разминка</div>
            <div class="small muted">${template
              ? 'Здесь можно собрать свою разминку. Пока выключена — не появляется в тренировках и ни о чём не напоминает'
              : 'Выключена — не мешает тренировке. Включите, если сегодня разминаетесь'}</div>
          </div>
          <button type="button" class="btn btn-soft btn-sm" data-action="warmup-toggle">${ic('plus', 'sm')} Включить</button>
        </div>
      </section>`;
  }
  const stats = warmupStats(warmup);
  const durationField = template ? 'template-warmup-duration' : 'warmup-duration';
  return `
    <section class="card warmup-card mt-16">
      <div class="row-between">
        <div>
          <div class="card-title">Разминка ${template ? 'шаблона' : ''}</div>
          <div class="small muted">Отмечено ${stats.doneCount} из ${stats.total} · ${stats.doneSec ? durationText(stats.doneSec) : 'время не отмечено'}</div>
        </div>
        <div class="row wrap">
          <button type="button" class="btn btn-ghost btn-sm" data-action="warmup-all">${ic('check', 'sm')} Отметить всё</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="warmup-clear">Сбросить</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="warmup-toggle">Выключить</button>
        </div>
      </div>
      <div class="small muted mt-8">Суставы, мышцы и сухожилия перед основной тренировкой. Можно убрать ненужные упражнения и добавить свои. Разминка не создаёт подходы, не влияет на объём и недельные цели.</div>
      <div class="warmup-list mt-12">
        ${warmupEntries(warmup).map((e) => {
          const done = warmup.done.includes(e.id);
          return `
          <div class="warmup-row ${done ? 'done' : ''}">
            <label class="warmup-check">
              <input type="checkbox" data-field="warmup-done" data-id="${esc(e.id)}" ${done ? 'checked' : ''} aria-label="${esc(e.name)}">
              <span>${esc(e.name)}</span>
            </label>
            <span class="warmup-time"><input type="text" inputmode="decimal" data-field="${durationField}" data-id="${esc(e.id)}" value="${esc(fmtMinutes(e.durationSec))}" aria-label="Длительность: ${esc(e.name)}"> мин</span>
            ${e.note ? `<span class="small muted warmup-note">${esc(e.note)}</span>` : ''}
            ${e.custom ? `<button type="button" class="icon-btn sm" data-action="warmup-remove" data-id="${esc(e.id)}" aria-label="Удалить упражнение разминки">${ic('trash', 'sm')}</button>` : ''}
          </div>`;
        }).join('')}
      </div>
      <button type="button" class="btn btn-soft btn-sm mt-12" data-action="warmup-add">${ic('plus', 'sm')} Своё упражнение для разминки</button>
    </section>`;
}

function workoutDurationCardHtml(w) {
  return `
    <div class="row-between">
      <div>
        <div class="card-title">Длительность</div>
        <div class="small muted">${!w.startedAt
          ? 'Отсчёт начнётся с первого подхода'
          : w.finishedAt
            ? `${timeLabel(w.startedAt)} — ${timeLabel(w.finishedAt)} · ${durationText(workoutDuration(w))}`
            : `Начато в ${timeLabel(w.startedAt)} · идёт ${durationText(workoutDuration(w))}`}</div>
      </div>
      ${!w.startedAt
        ? `<button type="button" class="btn btn-soft btn-sm" data-action="workout-start">${ic('play', 'sm')} Начать</button>`
        : w.finishedAt
          ? `<button type="button" class="btn btn-ghost btn-sm" data-action="workout-reset">Сбросить</button>`
          : `<button type="button" class="btn btn-primary btn-sm" data-action="workout-finish">${ic('check', 'sm')} Завершить</button>`}
    </div>`;
}

// Обновляем только карточку времени: полный render во время ввода отсоединяет
// поле от документа и ломает change/автоотдых.
function refreshWorkoutDurationCard(w) {
  if (ui.view !== 'workout' || getWorkout(ui.workoutId) !== w) return;
  const card = $('#workout-duration-card');
  if (card) card.innerHTML = workoutDurationCardHtml(w);
}

function workoutGroupProgress(w) {
  const targets = normalizeGroupTargets(w?.planGroupTargets);
  const done = {};
  Object.keys(targets).forEach((id) => { done[id] = 0; });
  (w?.items || []).forEach((it) => {
    const groups = itemGroups(it);
    const primaries = itemPrimaries(it);
    // Зачёт идёт по рабочим подходам: вес/повторения или длительность
    // (планка, кардио). Разминочные подходы и теги «разминка» не считаются.
    const sets = (it.sets || []).filter((s) => !isWarmup(s) &&
      ((num(s.weight) ?? 0) > 0 || (num(s.reps) ?? 0) > 0 ||
        (num(s.durationSec) ?? 0) > 0 || (num(s.distanceKm) ?? 0) > 0));
    groups.forEach((g) => {
      if (Object.prototype.hasOwnProperty.call(done, g)) {
        done[g] += sets.length * (primaries.includes(g) ? 1 : 0.5);
      }
    });
  });
  return { targets, done };
}

function groupRemainingText(value, target) {
  const done = Number(value) || 0;
  const goal = Number(target) || 0;
  if (done > goal + 1e-9) return 'Цель выполнена';
  if (done >= goal - 1e-9) return 'Цель закрыта';
  const remaining = Math.max(0.5, Math.ceil((goal - done) * 2 - 1e-9) / 2);
  const word = Number.isInteger(remaining)
    ? plural(remaining, ['подход', 'подхода', 'подходов']) : 'подхода';
  return `Осталось ${fmtNum(remaining)} ${word}`;
}

function groupPlanFactHtml(w) {
  const { targets, done } = workoutGroupProgress(w);
  const ids = Object.keys(targets).sort((a, b) => groupOrder(a) - groupOrder(b));
  if (!ids.length) return '';
  let planTotal = 0;
  let factTotal = 0;
  const fmtDiff = (diff) => (diff > 0 ? `+${fmtNum(diff)}` : diff < 0 ? `−${fmtNum(Math.abs(diff))}` : '0');
  const rows = ids.map((id) => {
    const plan = targets[id];
    const fact = Math.round((done[id] || 0) * 100) / 100;
    planTotal += plan;
    factTotal += fact;
    const pct = plan ? Math.round(fact / plan * 100) : 0;
    return `<div class="row-between small plan-fact-row">
      <span class="muscle-chip">${esc(groupLabel(id))}</span>
      <span>план ${plan} · факт ${fmtNum(fact)} · ${pct}% (${fmtDiff(Math.round((fact - plan) * 100) / 100)})</span>
    </div>`;
  }).join('');
  factTotal = Math.round(factTotal * 100) / 100;
  const totalPct = planTotal ? Math.round(factTotal / planTotal * 100) : 0;
  return `<div class="plan-fact mt-12">
    <div class="small muted mb-8">План и факт по группам (взвешенные подходы)</div>
    ${rows}
    <div class="small mt-8"><b>Итого:</b> план ${planTotal} · факт ${fmtNum(factTotal)} · ${totalPct}% (${fmtDiff(Math.round((factTotal - planTotal) * 100) / 100)})</div>
  </div>`;
}

function workoutGroupPlanCardBody(w) {
  const targets = normalizeGroupTargets(w?.planGroupTargets);
  const ids = Object.keys(targets).sort((a, b) => groupOrder(a) - groupOrder(b));
  const isGroupDay = !!w?.planGroupName || !!w?.planGroupId || ids.length > 0;
  if (!isGroupDay) return '';
  const { done } = workoutGroupProgress(w);
  const allDone = ids.every((id) => (done[id] || 0) >= targets[id]);
  const warmup = normalizeWarmup(w?.warmup);
  const wstats = warmupStats(warmup);
  return `
    <div class="row-between">
      <h3 class="mt-0">План по группам мышц</h3>
      ${allDone ? '<span class="tag">план выполнен</span>' : ''}
    </div>
    <div class="small muted mb-12">${esc(w.planGroupName || 'День по группам')} · тренажёр занят? Выберите любое другое упражнение на ту же группу — подходы засчитаются сюда. Разминочные подходы не входят в зачёт.</div>
    ${warmup.enabled ? `<div class="small muted mb-12" id="group-warmup-note">Разминка отдельно: отмечено ${wstats.doneCount} из ${wstats.total}${wstats.doneSec ? ` · ${durationText(wstats.doneSec)}` : ''} и в зачёт плана по группам не входит.</div>` : ''}
    ${ids.map((id) => {
      const target = targets[id];
      const value = done[id] || 0;
      const pct = Math.min(100, Math.round(value / Math.max(target, 1) * 100));
      const status = value >= target ? 'ok' : 'low';
      const items = (w.items || []).filter((it) => itemGroups(it).includes(id));
      const remainingText = groupRemainingText(value, target);
      return `<div class="volume-row plan-group-row" data-plan-group="${id}">
        <div class="row-between small">
          <span class="muscle-chip">${esc(groupLabel(id))}</span>
          <span class="volume-value ${status}">${fmtNum(value)} / ${target} ${plural(target, ['подход', 'подхода', 'подходов'])}</span>
        </div>
        <div class="group-bar"><span class="${status}" style="width:${pct}%"></span></div>
        <div class="row wrap mt-8 group-target-controls">
          <span class="small muted">Цель, подходов:</span>
          <button type="button" class="icon-btn sm" data-action="group-target-dec" data-group="${id}" aria-label="Уменьшить цель" ${target <= 1 ? 'disabled' : ''}>−</button>
          <b class="group-target-value" data-group="${id}">${target}</b>
          <button type="button" class="icon-btn sm" data-action="group-target-inc" data-group="${id}" aria-label="Увеличить цель" ${target >= 20 ? 'disabled' : ''}>+</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="group-target-remove" data-group="${id}">Убрать группу</button>
        </div>
        ${items.length ? `<div class="group-plan-items mt-8">
          ${items.map((it) => `<div class="row-between small group-plan-item">
            <span class="grow">${esc(it.name)}</span>
            <button type="button" class="btn btn-soft btn-sm" data-action="find-replacement" data-id="${it.id}" data-group="${id}">Заменить</button>
          </div>`).join('')}
        </div>` : ''}
        <div class="row wrap mt-8">
          <button type="button" class="btn btn-soft btn-sm" data-action="pick-group-exercise" data-group="${id}">${ic('plus', 'sm')} Подобрать упражнение · ${esc(remainingText)}</button>
        </div>
      </div>`;
    }).join('')}
    <div class="row wrap mt-12">
      <button type="button" class="btn btn-soft btn-sm" data-action="group-target-add">${ic('plus', 'sm')} Добавить группу</button>
    </div>
    ${groupPlanFactHtml(w)}`;
}

function workoutGroupPlanCard(w) {
  const body = workoutGroupPlanCardBody(w);
  if (!body) return '';
  return `<div class="card plan-group-card" id="workout-group-plan-card">${body}</div>`;
}

// Перерисовываем только карточку группового плана: поля ввода ниже не отсоединяются.
function refreshWorkoutGroupCard(w) {
  if (ui.view !== 'workout' || getWorkout(ui.workoutId) !== w) return;
  const card = $('#workout-group-plan-card');
  if (card) card.innerHTML = workoutGroupPlanCardBody(w);
}

function addWorkoutItem(target, payload, options = {}) {
  if (!target || !payload) return null;
  const item = {
    id: uid(),
    exerciseId: payload.id || null,
    name: payload.name,
    type: payload.type || 'weight',
    equipment: payload.equipment || guessEquipment(payload.name, payload.type),
    note: '',
    sets: []
  };
  const prevItem = lastItemFor(exerciseKey(item), target.id, target.date);
  item.type = payload.type || prevItem?.type || 'weight';
  const hint = lastSetFor(exerciseKey(item), target.id, target.date);
  item.note = prevItem?.note || '';
  item.restSeconds = prevItem?.restSeconds ?? null;
  const guessed = groupsForExercise(item.name);
  let groups = normalizeGroups(payload.groups);
  if (!groups.length) groups = normalizeGroups(prevItem?.groups);
  if (!groups.length && !(payload.groupsManual || prevItem?.groupsManual)) {
    groups = guessed.groups;
  }
  if (options.group && !groups.includes(options.group)) groups = [...groups, options.group];
  const manualForce = !!options.group && !normalizeGroups(payload.groups).length;
  const main = [
    ...(Array.isArray(payload.primaries) ? payload.primaries : []),
    payload.primary,
    ...(Array.isArray(prevItem?.primaries) ? prevItem.primaries : []),
    prevItem?.primary,
    ...guessed.primaries
  ].filter(Boolean);
  item.groups = groups;
  item.primaries = normalizePrimaries(main, groups, options.group || null);
  item.primary = item.primaries[0] || null;
  item.groupsManual = groups.length === 0 && (payload.groupsManual || prevItem?.groupsManual === true);
  if (manualForce && options.group && !groups.includes(options.group)) item.groupsManual = true;
  const baseSet = { ...blankSet(itemType(item)), goal: normalizeGoal(hint) };
  if (isCardioType(item) && !baseSet.goal) {
    baseSet.goal = normalizeGoal({ durationSec: catalogByName(item.name)?.durationSec });
  }
  baseSet.tag = hint ? setTag(hint) : 'normal';
  const count = Math.max(1, Math.min(5, Math.round(Number(options.sets) || 1)));
  for (let i = 0; i < count; i++) item.sets.push({ ...baseSet, id: uid() });
  target.items.push(item);
  return item;
}

function viewWorkout() {
  const w = getWorkout(ui.workoutId);
  if (!w) { ui.view = 'workouts'; return viewWorkouts(); }

  return `
    <button type="button" class="btn btn-ghost btn-sm back-btn" data-action="back-to-workouts">${ic('back', 'sm')} К тренировкам</button>
    <div class="page-head">
      <div><h1>Тренировка</h1><div class="small muted">${w.items.length} ${plural(w.items.length, ['упражнение', 'упражнения', 'упражнений'])} · ${setsCount(w)} ${plural(setsCount(w), ['подход', 'подхода', 'подходов'])} · Объём ${fmtNum(workoutVolume(w))} кг</div></div>
      <button type="button" class="icon-btn" data-action="rir-help" aria-label="Что такое RIR" title="Что такое RIR">${ic('info')}</button>
      <button type="button" class="icon-btn" data-action="delete-workout" data-id="${w.id}" aria-label="Удалить тренировку">${ic('trash')}</button>
    </div>
    <div class="card mt-12" id="workout-duration-card">${workoutDurationCardHtml(w)}</div>
    ${rirTipCard(w)}
    ${workoutSummaryCard(w)}
    ${groupSummary(w)}
    ${workoutMuscleVolumeCard(w)}
    ${workoutGroupPlanCard(w)}

    <label class="field"><span>Дата</span><input type="date" data-field="workout-date" data-id="${w.id}" value="${w.date}"></label>
    <label class="field"><span>Заметка к тренировке</span><textarea data-field="workout-note" data-id="${w.id}" placeholder="Настроение, самочувствие, план...">${esc(w.notes)}</textarea></label>

    ${warmupBlockHtml(w)}
    <h3 class="section-title mt-24">Основные упражнения</h3>

    <div class="mt-16">
      ${w.items.length ? w.items.map((it) => {
        const key = exerciseKey(it);
        const ref = referenceWorkout(w.date, w.id);
        const prevItem = lastItemFor(key, w.id, w.date);
        const type = itemType(it);
        const prevSets = prevItem ? prevItem.sets.filter((s) => !isWarmup(s) &&
          ((num(s.weight) ?? 0) > 0 || (num(s.reps) ?? 0) > 0 ||
            (num(s.durationSec) ?? 0) > 0)) : [];
        const hintText = prevSets.map((s) => setHint(s, type)).join(' · ');
        const prog = progressionFor(it, w);
        return `
        <div class="exercise-block">
          <h3 class="exercise-title mb-0">${esc(it.name)}</h3>
          <div class="row wrap item-actions mt-8">
            <button type="button" class="icon-btn sm" data-action="find-replacement" data-id="${it.id}" aria-label="Найти замену" title="Занято? Найти замену">${ic('reset', 'sm')}</button>
            <button type="button" class="icon-btn sm" data-action="toggle-favorite" data-key="${esc(key)}" aria-label="В избранное" title="В избранное">${data.favoriteExercises.includes(key) ? '★' : '☆'}</button>
            ${it.supersetId ? `<button type="button" class="icon-btn sm btn-primary" data-action="superset" data-id="${it.id}" aria-label="Разъединить суперсет" title="Разъединить суперсет">${ic('link', 'sm')}</button>` : ''}
            <button type="button" class="btn btn-soft btn-sm item-more-btn" data-action="item-more" data-id="${it.id}" aria-label="Ещё действия" title="Ещё действия">⋯ Ещё</button>
          </div>
          <div class="row wrap mt-8">${it.supersetId ? `<span class="muscle-chip">Суперсет ${it.supersetSlot === 'B' ? 'B' : 'A'} · общий отдых</span>` : ''}${groupChips(itemGroups(it), itemPrimaries(it))}</div>
          ${hintText ? `<div class="prev-hint">${comparisonMode() === 'same_weekday'
            ? `Прошлую неделю${ref ? ` (${fmtDate(ref.date)})` : ''}:`
            : 'Прошлый раз:'} ${esc(hintText)}${type === 'weight' ? ' кг' : ''}</div>` : ''}
          ${prog ? `<div class="progress-hint ${prog.suggested !== prog.weight ? 'changed' : ''}">${esc(prog.text)}</div>` : ''}
          <div class="row wrap mt-8">
            ${prog ? `<button type="button" class="btn btn-soft btn-sm" data-action="apply-progression" data-id="${it.id}">${ic('check', 'sm')} Принять ${prog.bodyweight ? '+' : ''}${fmtNum(prog.suggested)} кг</button>` : ''}
            ${prevSets.length ? `<button type="button" class="btn btn-soft btn-sm" data-action="fill-previous" data-id="${it.id}">${ic('copy', 'sm')} Как в прошлый раз</button>` : ''}
          </div>
          <div class="small muted mt-8">${type === 'cardio'
            ? 'Кардио: длительность в минутах, скорость, дистанция, темп и профиль. Объём не считается.'
            : type === 'weight'
              ? `Объём: ${fmtNum(itemVolume(it))} кг`
              : type === 'bodyweight'
                ? `Вес тела${data.settings.bodyWeightKg ? ` ${fmtNum(data.settings.bodyWeightKg)} кг` : ''} + добавление (пояс, блин). Относительная сила — в графике «Прогресс».`
                : 'Упражнение на время — объём не считается'}</div>
          <input type="text" class="mt-8" data-field="item-note" data-id="${it.id}" value="${esc(it.note)}" placeholder="Заметка к упражнению">
          <label class="field mt-8"><span>Отдых после подхода</span>
            <select class="inline-input" data-field="item-rest" data-id="${it.id}" aria-label="Время отдыха для упражнения">
              <option value="" ${!it.restSeconds ? 'selected' : ''}>Общий — ${data.settings.restSeconds} сек</option>
              ${REST_OPTIONS.map((v) => `<option value="${v}" ${Number(it.restSeconds) === v ? 'selected' : ''}>${v} сек</option>`).join('')}
              ${it.restSeconds && !REST_OPTIONS.includes(Number(it.restSeconds)) ? `<option value="${it.restSeconds}" selected>${esc(String(it.restSeconds))} сек</option>` : ''}
            </select>
          </label>
          <div class="set-head mt-8 ${type === 'cardio' ? 'cardio-head' : ''}"><span>№</span><span>${type === 'cardio' ? 'Минуты' : type === 'timed' ? 'Время, сек' : type === 'bodyweight' ? 'Добавление, кг' : 'Вес, кг'}</span><span>${type === 'cardio' ? 'Скорость, км/ч' : 'Повт.'}</span><span>${type === 'cardio' ? 'Наклон, %' : 'RIR'}</span><span></span><span></span></div>
          ${it.sets.map((s, i) => {
            const type = itemType(it);
            const cardio = type === 'cardio';
            const isPR = isWeightType(it) && !isWarmup(s) && oneRepMax(s) > 0 &&
              oneRepMax(s) > bestOtherOneRep(key, s.id) + 0.001;
            const goal = s.goal || {};
            const weightPlaceholder = prog ? fmtNum(prog.suggested)
              : (goal.weight !== undefined ? fmtNum(goal.weight) : '0');
            const repsPlaceholder = goal.reps !== undefined ? esc(String(goal.reps))
              : (prog ? fmtNum(prog.range.min) : '0');
            const firstInput = cardio
              ? `<input type="text" inputmode="decimal" data-field="duration-min" data-id="${s.id}" data-item="${it.id}" value="${esc(fmtMinutes(s.durationSec))}" placeholder="${goal.durationSec !== undefined ? esc(fmtMinutes(goal.durationSec)) : '10'}" data-focus-key="d-${s.id}" aria-label="Длительность в минутах">`
              : type === 'timed'
                ? `<input type="text" inputmode="numeric" data-field="duration" data-id="${s.id}" data-item="${it.id}" value="${esc(s.durationSec ?? '')}" placeholder="${goal.durationSec !== undefined ? esc(String(goal.durationSec)) : '60'}" data-focus-key="d-${s.id}" aria-label="Время в секундах">`
                : `<input type="text" inputmode="decimal" data-field="weight" data-id="${s.id}" data-item="${it.id}" value="${esc(s.weight)}" placeholder="${type === 'bodyweight' ? (goal.weight !== undefined ? fmtNum(goal.weight) : 'пояс') : weightPlaceholder}" title="${prog ? esc(prog.note) : type === 'bodyweight' ? 'Добавленный вес: пояс, блин и т.п.' : 'Вес в килограммах'}" data-focus-key="w-${s.id}" aria-label="${type === 'bodyweight' ? 'Добавленный вес' : 'Вес'}">`;
            const valueInputs = cardio
              ? `<input type="text" inputmode="decimal" data-field="speed" data-id="${s.id}" data-item="${it.id}" value="${esc(s.speedKmh ?? '')}" placeholder="${goal.speedKmh !== undefined ? esc(fmtNum(goal.speedKmh)) : '—'}" aria-label="Скорость, км/ч">
                 <input type="text" inputmode="decimal" data-field="incline" data-id="${s.id}" data-item="${it.id}" value="${esc(s.inclinePct ?? '')}" placeholder="${goal.inclinePct !== undefined ? esc(fmtNum(goal.inclinePct)) : '—'}" aria-label="Наклон, проценты">`
              : `<input type="text" inputmode="numeric" data-field="reps" data-id="${s.id}" data-item="${it.id}" value="${esc(s.reps)}" placeholder="${repsPlaceholder}" data-focus-key="r-${s.id}" aria-label="Повторения">
                 <input type="text" inputmode="numeric" data-field="rir" data-id="${s.id}" data-item="${it.id}" value="${esc(s.rir ?? '')}" placeholder="—" title="RIR — сколько повторений осталось до отказа (0–10)" aria-label="RIR (запас повторений)">`;
            const cardioExtra = cardio ? `
              <label class="tiny">Дистанция <input type="text" inputmode="decimal" data-field="distance" data-id="${s.id}" data-item="${it.id}" value="${esc(s.distanceKm ?? '')}" placeholder="${goal.distanceKm !== undefined ? esc(fmtNum(goal.distanceKm)) : '—'}" aria-label="Дистанция, км"> км</label>
              <label class="tiny">Темп <input type="text" inputmode="decimal" data-field="pace" data-id="${s.id}" data-item="${it.id}" value="${esc(fmtMinutes(s.paceSecPerKm))}" placeholder="${goal.paceSecPerKm !== undefined ? esc(fmtMinutes(goal.paceSecPerKm)) : '—'}" aria-label="Темп, минут на километр"> мин/км</label>
              <select class="inline-input" data-field="cardio-profile" data-id="${s.id}" data-item="${it.id}" aria-label="Профиль кардио">
                ${CARDIO_PROFILES.map((p) => `<option value="${p.id}" ${(s.profile || 'steady') === p.id ? 'selected' : ''}>${p.label}</option>`).join('')}
              </select>${goal.profile && goal.profile !== (s.profile || 'steady')
                ? `<span class="small muted">Цель: ${cardioProfileLabel(goal.profile)}</span>` : ''}` : '';
            return `
            <div class="set-row ${cardio ? 'cardio-row' : ''}">
              <span class="set-num">${i + 1}</span>
              ${firstInput}
              ${valueInputs}
              <button type="button" class="icon-btn sm" data-action="copy-set" data-item="${it.id}" data-id="${s.id}" aria-label="Добавить пустой подход" title="Добавить пустой подход с той же целью">${ic('copy', 'sm')}</button>
              <button type="button" class="icon-btn sm" data-action="delete-set" data-item="${it.id}" data-id="${s.id}" aria-label="Удалить подход">${ic('trash', 'sm')}</button>
            </div>
            <div class="row tiny muted wrap set-tools">
              ${isPR ? '<span class="pr-badge">Личный рекорд</span>' : ''}
              <button type="button" class="icon-btn sm" data-action="move-set-up" data-item="${it.id}" data-id="${s.id}" aria-label="Подход выше" title="Выше">${ic('up', 'sm')}</button>
              <button type="button" class="icon-btn sm" data-action="move-set-down" data-item="${it.id}" data-id="${s.id}" aria-label="Подход ниже" title="Ниже">${ic('down', 'sm')}</button>
              <select class="inline-input set-tag" data-field="set-tag" data-id="${s.id}" data-item="${it.id}" aria-label="Тип подхода">
                ${SET_TAGS.map((tag) => `<option value="${tag.id}" ${setTag(s) === tag.id ? 'selected' : ''}>${tag.label}</option>`).join('')}
              </select>
              ${cardioExtra}
              ${cardio ? '' : [-2.5, 2.5, -5, 5].map((delta) => `<button type="button" class="adjust-btn" data-action="weight-adjust" data-delta="${delta}" data-item="${it.id}" data-id="${s.id}" aria-label="Вес ${delta > 0 ? '+' : ''}${fmtNum(delta)} кг">${delta > 0 ? '+' : ''}${fmtNum(delta)}</button>`).join('')}
              <button type="button" class="adjust-btn rest-btn" data-action="rest" data-name="${esc(it.name)}" data-item="${it.id}" data-seconds="${it.restSeconds || data.settings.restSeconds}">${ic('clock', 'sm')} Отдых ${it.restSeconds || data.settings.restSeconds}с</button>
            </div>`;
          }).join('')}
          <div class="row mt-8 wrap">
            <button type="button" class="btn btn-soft btn-sm" data-action="add-set" data-id="${it.id}">${ic('plus', 'sm')} Добавить подход</button>
          </div>
        </div>`;
      }).join('') : `<div class="empty">${ic('dumbbell')}<div>Добавьте первое упражнение</div></div>`}
    </div>

    <div class="row wrap mt-24">
      <button type="button" class="btn btn-primary grow" data-action="add-exercise">${ic('plus')} Добавить упражнение</button>
      <button type="button" class="btn btn-soft" data-action="save-as-template">${ic('layers')} В шаблон</button>
    </div>`;
}

function viewExercises() {
  const q = ui.exerciseFilter.trim().toLowerCase();
  const list = data.exercises
    .filter((e) => e.name.toLowerCase().includes(q) &&
      (ui.exerciseEquipmentFilter === 'all' || exerciseEquipment(e) === ui.exerciseEquipmentFilter) &&
      matchesGroupFilter(normalizeGroups(e.groups), ui.exerciseGroupFilter))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  const usage = new Map();
  data.workouts.forEach((w) => w.items.forEach((it) => {
    if (!it.exerciseId) return;
    usage.set(it.exerciseId, (usage.get(it.exerciseId) || 0) + 1);
  }));

  const sections = new Map();
  list.forEach((e) => {
    const main = normalizePrimaries(e.primaries || e.primary, normalizeGroups(e.groups));
    const ids = main.length ? main : [UNGROUPED.id];
    ids.forEach((primary) => {
      if (!sections.has(primary)) sections.set(primary, []);
      sections.get(primary).push(e);
    });
  });
  const ordered = [...sections.entries()].sort((a, b) => groupOrder(a[0]) - groupOrder(b[0]));
  const missing = catalogMissing();
  const declined = (data.declinedExercises || [])
    .map((name) => EXERCISE_CATALOG.find((e) => catalogNameKey(e.name) === name))
    .filter(Boolean);
  const showPopular = data.showPopularExercises !== false;

  return `
    <div class="page-head">
      <div><h1>Мои упражнения</h1><div class="small muted">Названия сохраняются и не переписываются</div></div>
      <button type="button" class="btn btn-soft btn-sm popular-toggle" data-action="toggle-popular-block"
        aria-pressed="${showPopular}" aria-label="Показывать популярные упражнения"
        title="${showPopular ? 'Скрыть блок популярных упражнений' : 'Показать блок популярных упражнений'}">${showPopular ? 'Скрыть популярные' : 'Показать популярные'}</button>
    </div>
    <input type="search" id="library-search" data-focus-key="library-search" placeholder="Поиск упражнения" value="${esc(ui.exerciseFilter)}">
    ${groupFilterChips(ui.exerciseGroupFilter, 'library-group-filter')}
    <label class="field mt-8"><span>Оборудование</span>
      <select id="library-equipment">
        <option value="all" ${ui.exerciseEquipmentFilter === 'all' ? 'selected' : ''}>Любое оборудование</option>
        ${EQUIPMENT.map((eq) => `<option value="${eq.id}" ${ui.exerciseEquipmentFilter === eq.id ? 'selected' : ''}>${esc(eq.label)}</option>`).join('')}
      </select>
    </label>
    ${showPopular ? `
    <button type="button" class="btn btn-soft btn-block mt-12" data-action="add-popular-exercises" ${missing.length ? '' : 'disabled'}>${ic('layers')} ${missing.length ? `Популярные упражнения (${missing.length})` : 'Все популярные упражнения уже в библиотеке'}</button>
    <div class="small muted mt-8">${EXERCISE_CATALOG.length} распространённых упражнений с готовой разметкой мышц. Свои названия и правки останутся как есть.</div>
    <details class="card popular-panel mt-12" ${ui.popularPanelOpen ? 'open' : ''}>
      <summary class="card-title">Выбрать или исключить популярные</summary>
      <div class="small muted mt-8">«Не использовать» убирает упражнение из предложений и из общей кнопки. Вернуть его можно здесь же.</div>
      <div class="popular-list mt-12">
        ${missing.length ? missing.map((e) => `
          <div class="popular-row">
            <span class="grow">${esc(e.name)}</span>
            <button type="button" class="btn btn-ghost btn-sm" data-action="add-popular-one" data-name="${esc(e.name)}">Добавить</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="decline-popular" data-name="${esc(e.name)}">Не использовать</button>
          </div>`).join('') : '<div class="small muted">Все доступные упражнения уже в библиотеке.</div>'}
      </div>
      ${declined.length ? `
        <div class="small muted mt-12">Исключено: ${declined.length}</div>
        <div class="popular-list">
          ${declined.map((e) => `
            <div class="popular-row">
              <span class="grow muted">${esc(e.name)}</span>
              <button type="button" class="btn btn-ghost btn-sm" data-action="restore-popular" data-name="${esc(e.name)}">Вернуть</button>
            </div>`).join('')}
        </div>` : ''}
    </details>` : ''}
    <button type="button" class="btn btn-primary btn-block mt-12" data-action="new-exercise">${ic('plus')} Добавить упражнение</button>
    <div class="mt-16">
      ${ordered.length ? ordered.map(([groupId, items]) => `
        <h3 class="section-title">${esc(groupLabel(groupId))} <span class="muted">· ${items.length}</span></h3>
        ${items.map((e) => {
          const groups = normalizeGroups(e.groups);
          const main = normalizePrimaries(e.primaries || e.primary, groups);
          const ordered = [...main, ...groups.filter((g) => !main.includes(g))];
          const expanded = ui.expandedExerciseGroups.has(e.id);
          const shown = expanded ? ordered : ordered.slice(0, 4);
          const extra = Math.max(0, ordered.length - 4);
          const count = usage.get(e.id) || 0;
          const typeLabels = { weight: 'С весом', bodyweight: 'Свой вес', timed: 'На время', cardio: 'Кардио' };
          const typeLabel = typeLabels[itemType(e)] || EXERCISE_TYPES.find((t) => t.id === itemType(e))?.label || '';
          const groupChip = (id) => `<span class="muscle-chip ${main.includes(id) ? 'primary' : ''}" title="${esc(groupLabel(id))}${main.includes(id) ? ' — основная мышца' : ''}">${esc(groupLabel(id))}</span>`;
          return `
          <div class="card exercise-card">
            <div class="exercise-card-head">
              <div class="exercise-card-info">
                <div class="card-title">${esc(e.name)}</div>
                <div class="card-sub">${count} ${plural(count, ['тренировка', 'тренировки', 'тренировок'])}</div>
              </div>
            </div>
            <div class="exercise-card-actions">
              <button type="button" class="btn btn-soft btn-sm" data-action="edit-exercise-type" data-id="${e.id}">${ic('clock', 'sm')} Тип</button>
              <button type="button" class="btn btn-soft btn-sm" data-action="edit-exercise-equipment" data-id="${e.id}">${ic('reset', 'sm')} Оборудование</button>
              <button type="button" class="icon-btn exercise-card-more" data-action="exercise-more" data-id="${e.id}" aria-label="Ещё действия" title="Ещё действия">⋯</button>
            </div>
            <div class="exercise-card-chips">
              <span class="muscle-chip">${esc(typeLabel)}</span>
              <span class="muscle-chip">${esc(equipmentLabel(exerciseEquipment(e)))}</span>
              ${shown.map(groupChip).join('')}
              ${extra ? `<button type="button" class="muscle-chip chip-toggle" data-action="toggle-exercise-groups" data-id="${e.id}" data-focus-key="exercise-groups-${e.id}">${expanded ? 'Свернуть' : `+${extra}`}</button>` : ''}
            </div>
          </div>`;
        }).join('')}`
      ).join('') : `<div class="empty">${ic('dumbbell')}<div>${q || ui.exerciseGroupFilter !== 'all' || ui.exerciseEquipmentFilter !== 'all' ? 'Ничего не найдено' : 'Список пуст'}</div></div>`}
    </div>`;
}

function viewTemplates() {
  return `
    <div class="page-head">
      <div><h1>Шаблоны</h1><div class="small muted">Готовые наборы упражнений</div></div>
    </div>
    <button type="button" class="btn btn-primary btn-block" data-action="new-template">${ic('plus')} Новый шаблон</button>
    <div class="mt-16">
      ${data.templates.length ? data.templates.map((t) => `
        <div class="card">
          <div class="row-between">
            <div class="grow"><div class="card-title">${esc(t.name)}</div>
              <div class="card-sub">${t.items.length ? esc(t.items.map((it) => it.name).join(' · ')) : 'Нет упражнений'}</div>
            </div>
            <button type="button" class="icon-btn sm" data-action="open-template" data-id="${t.id}" aria-label="Редактировать">${ic('edit', 'sm')}</button>
            <button type="button" class="icon-btn sm" data-action="delete-template" data-id="${t.id}" aria-label="Удалить">${ic('trash', 'sm')}</button>
          </div>
          <button type="button" class="btn btn-soft btn-sm btn-block mt-12" data-action="use-template" data-id="${t.id}">${ic('play', 'sm')} Начать тренировку</button>
        </div>`).join('') : `<div class="empty">${ic('layers')}<div>Нет шаблонов</div><div class="small mt-8">Сохраните набор упражнений из тренировки кнопкой «В шаблон»</div></div>`}
    </div>`;
}

function viewTemplate() {
  const t = getTemplate(ui.templateId);
  if (!t) { ui.view = 'templates'; return viewTemplates(); }
  return `
    <button type="button" class="btn btn-ghost btn-sm back-btn" data-action="back-to-templates">${ic('back', 'sm')} К шаблонам</button>
    <div class="page-head"><div><h1>Шаблон</h1></div>
      <button type="button" class="icon-btn" data-action="delete-template" data-id="${t.id}" aria-label="Удалить">${ic('trash')}</button>
    </div>
    <label class="field"><span>Название</span><input type="text" data-field="template-name" data-id="${t.id}" value="${esc(t.name)}" data-focus-key="template-name"></label>
    ${warmupBlockHtml(t, true)}
    <h3 class="section-title mt-24">Основные упражнения</h3>
    ${t.items.length ? t.items.map((it) => `
      <div class="exercise-block">
        <div class="row-between">
          <div class="grow"><h3 class="mb-0">${esc(it.name)}</h3></div>
          <button type="button" class="icon-btn sm" data-action="move-template-item-up" data-id="${it.id}" aria-label="Выше" title="Выше">${ic('up', 'sm')}</button>
          <button type="button" class="icon-btn sm" data-action="move-template-item-down" data-id="${it.id}" aria-label="Ниже" title="Ниже">${ic('down', 'sm')}</button>
          <button type="button" class="icon-btn sm ${it.supersetId ? 'btn-primary' : ''}" data-action="superset-template" data-id="${it.id}" aria-label="Суперсет" title="Суперсет">${ic('link', 'sm')}</button>
          <button type="button" class="icon-btn sm" data-action="edit-template-item-groups" data-id="${it.id}" aria-label="Группы мышц">${ic('layers', 'sm')}</button>
          <button type="button" class="icon-btn sm" data-action="remove-template-item" data-id="${it.id}" aria-label="Убрать упражнение">${ic('trash', 'sm')}</button>
        </div>
        <div class="row wrap mt-8">${it.supersetId ? `<span class="muscle-chip">Суперсет ${it.supersetSlot === 'B' ? 'B' : 'A'} · общий отдых</span>` : ''}${groupChips(itemGroups(it), itemPrimaries(it))}</div>
        <label class="field mt-8"><span>Отдых после подхода</span>
          <select class="inline-input" data-field="template-item-rest" data-id="${it.id}" aria-label="Время отдыха для упражнения">
            <option value="" ${!it.restSeconds ? 'selected' : ''}>Общий — ${data.settings.restSeconds} сек</option>
            ${REST_OPTIONS.map((v) => `<option value="${v}" ${Number(it.restSeconds) === v ? 'selected' : ''}>${v} сек</option>`).join('')}
            ${it.restSeconds && !REST_OPTIONS.includes(Number(it.restSeconds)) ? `<option value="${it.restSeconds}" selected>${esc(String(it.restSeconds))} сек</option>` : ''}
          </select>
        </label>
        <div class="small muted mt-8">Здесь хранится цель. В тренировке эти значения станут плейсхолдерами, а фактические подходы начнутся пустыми.</div>
        <div class="set-head mt-8 ${itemType(it) === 'cardio' ? 'cardio-head' : ''}"><span>№</span><span>${itemType(it) === 'cardio' ? 'Минуты' : itemType(it) === 'timed' ? 'Время, сек' : itemType(it) === 'bodyweight' ? 'Добавление, кг' : 'Вес, кг'}</span><span>${itemType(it) === 'cardio' ? 'Скорость, км/ч' : 'Повт.'}</span><span>${itemType(it) === 'cardio' ? 'Наклон, %' : 'RIR цели'}</span><span></span><span></span></div>
        ${it.sets.length ? it.sets.map((s, i) => {
          const type = itemType(it);
          const cardio = type === 'cardio';
          const firstInput = cardio
            ? `<input type="text" inputmode="decimal" data-field="template-duration-min" data-id="${it.id}" data-set="${s.id}" value="${esc(fmtMinutes(s.durationSec))}" placeholder="10" aria-label="Минуты в шаблоне">`
            : type === 'timed'
              ? `<input type="text" inputmode="numeric" data-field="template-duration" data-id="${it.id}" data-set="${s.id}" value="${esc(s.durationSec ?? '')}" placeholder="60" aria-label="Время в шаблоне">`
              : `<input type="text" inputmode="decimal" data-field="template-weight" data-id="${it.id}" data-set="${s.id}" value="${esc(s.weight ?? '')}" placeholder="${type === 'bodyweight' ? 'пояс' : '0'}" aria-label="${type === 'bodyweight' ? 'Добавление в шаблоне' : 'Вес в шаблоне'}">`;
          const valueInputs = cardio
            ? `<input type="text" inputmode="decimal" data-field="template-speed" data-id="${it.id}" data-set="${s.id}" value="${esc(s.speedKmh ?? '')}" placeholder="—" aria-label="Скорость в шаблоне">
               <input type="text" inputmode="decimal" data-field="template-incline" data-id="${it.id}" data-set="${s.id}" value="${esc(s.inclinePct ?? '')}" placeholder="—" aria-label="Наклон в шаблоне">`
            : `<input type="text" inputmode="numeric" data-field="template-reps" data-id="${it.id}" data-set="${s.id}" value="${esc(s.reps ?? '')}" placeholder="0" aria-label="Повторения в шаблоне">
               <input type="text" inputmode="numeric" data-field="template-rir" data-id="${it.id}" data-set="${s.id}" value="${esc(s.rir ?? '')}" placeholder="—" title="Целевой RIR в шаблоне; в тренировке RIR записывается заново" aria-label="RIR в шаблоне">`;
          const cardioExtra = cardio ? `
            <label class="tiny">Дистанция <input type="text" inputmode="decimal" data-field="template-distance" data-id="${it.id}" data-set="${s.id}" value="${esc(s.distanceKm ?? '')}" placeholder="—" aria-label="Дистанция в шаблоне"> км</label>
            <label class="tiny">Темп <input type="text" inputmode="decimal" data-field="template-pace" data-id="${it.id}" data-set="${s.id}" value="${esc(fmtMinutes(s.paceSecPerKm))}" placeholder="—" aria-label="Темп в шаблоне"> мин/км</label>
            <select class="inline-input" data-field="template-cardio-profile" data-id="${it.id}" data-set="${s.id}" aria-label="Профиль кардио в шаблоне">
              ${CARDIO_PROFILES.map((p) => `<option value="${p.id}" ${(s.profile || 'steady') === p.id ? 'selected' : ''}>${p.label}</option>`).join('')}
            </select>` : '';
          return `
          <div class="set-row ${cardio ? 'cardio-row' : ''}">
            <span class="set-num">${i + 1}</span>
            ${firstInput}
            ${valueInputs}
            <button type="button" class="icon-btn sm" data-action="template-copy-set" data-id="${it.id}" data-set="${s.id}" aria-label="Добавить пустую цель">${ic('copy', 'sm')}</button>
            <button type="button" class="icon-btn sm" data-action="template-delete-set" data-id="${it.id}" data-set="${s.id}" aria-label="Удалить подход">${ic('trash', 'sm')}</button>
          </div>
          <div class="row tiny muted wrap set-tools">
            <button type="button" class="icon-btn sm" data-action="move-set-up" data-item="${it.id}" data-set="${s.id}" aria-label="Подход выше" title="Выше">${ic('up', 'sm')}</button>
            <button type="button" class="icon-btn sm" data-action="move-set-down" data-item="${it.id}" data-set="${s.id}" aria-label="Подход ниже" title="Ниже">${ic('down', 'sm')}</button>
            <select class="inline-input set-tag" data-field="template-set-tag" data-id="${s.id}" data-item="${it.id}" aria-label="Тип подхода">
              ${SET_TAGS.map((tag) => `<option value="${tag.id}" ${setTag(s) === tag.id ? 'selected' : ''}>${tag.label}</option>`).join('')}
            </select>
            ${cardioExtra}
          </div>`;
        }).join('') : '<div class="small muted">Подходов нет</div>'}
        <button type="button" class="btn btn-ghost btn-sm mt-8" data-action="template-add-set" data-id="${it.id}">${ic('plus', 'sm')} Добавить подход</button>
      </div>`).join('') : '<div class="small muted">Пока пусто</div>'}
    <button type="button" class="btn btn-soft btn-block mt-16" data-action="add-exercise-to-template" data-id="${t.id}">${ic('plus')} Добавить упражнение</button>
    <button type="button" class="btn btn-primary btn-block mt-12" data-action="use-template" data-id="${t.id}">${ic('play')} Начать тренировку по шаблону</button>`;
}

function viewPlan() {
  const plan = data.plan;
  const next = planNext();
  const bounds = weekBounds();
  const stats = groupStatsFor(bounds.from, bounds.to);
  const groups = MUSCLE_GROUPS.filter((g) => plan.targets[g.id]);
  const keys = [];
  planTemplates().forEach((t) => t.items.forEach((it) => {
    const key = exerciseKey(it);
    if (!keys.some((k) => k.key === key)) keys.push({ key, name: it.name });
  }));
  recentGroupExercises(28).forEach((it) => {
    if (!keys.some((k) => k.key === it.key)) keys.push(it);
  });
  const deload = planDeloadSuggestion();

  return `
    <div class="page-head"><div><h1>План</h1><div class="small muted">Сплит, ротация и прогрессия без привязки к серверу</div></div></div>
    ${todayPlanCard()}

    <div class="card">
      <h3>Расписание</h3>
      <div class="segmented">
        <button type="button" data-action="plan-mode" data-mode="rotation" class="${plan.mode === 'rotation' ? 'active' : ''}">Плавающая ротация</button>
        <button type="button" data-action="plan-mode" data-mode="weekdays" class="${plan.mode === 'weekdays' ? 'active' : ''}">Дни недели</button>
      </div>
      <div class="small muted mt-8">${plan.mode === 'rotation'
        ? 'После C снова A. Пропущенный день не создаёт долг: ротация считается по выполненным тренировкам.'
        : 'Шаблоны привязаны к выбранным дням по порядку. Пропуск не переносит тренировку на другой день.'}</div>
      ${plan.mode === 'weekdays' ? `
        <div class="small muted mt-12">Тренировочные дни</div>
        <div class="day-toggles mt-8">
          ${WEEKDAY_LABELS.map((label, i) => {
            const n = i + 1;
            return `<button type="button" data-action="plan-day" data-day="${n}" class="${plan.days.includes(n) ? 'active' : ''}">${label}</button>`;
          }).join('')}
        </div>` : ''}
    </div>

    <div class="card">
      <div class="row-between">
        <h3 class="mb-0">Слоты плана</h3>
        <button type="button" class="btn btn-soft btn-sm" data-action="plan-preset">${ic('reset', 'sm')} Фулбоди A/B/C</button>
      </div>
      <div class="small muted mt-8">${next ? `Следующий слот: ${esc(next.template?.name || next.group?.name || '')}` : 'Добавьте минимум один слот'}</div>
      <div class="mt-12">
        ${planSlotCount() ? Array.from({ length: planSlotCount() }, (_, i) => {
          const tpl = getTemplate(plan.slots[i]);
          const grp = planGroupSlot(i);
          const isCurrent = next?.slot === i;
          return `<div class="plan-slot ${isCurrent ? 'current' : ''}">
            <div class="grow">
              <div class="plan-slot-label">Слот ${i + 1}${isCurrent ? ' · следующий' : ''}</div>
              <div class="small ${(tpl || grp) ? '' : 'muted'}">${grp ? `${esc(grp.name)} — ${esc(planTargetsText(grp.targets))}` : tpl ? esc(tpl.name) : 'Пусто'}</div>
            </div>
            <button type="button" class="icon-btn sm" data-action="${grp ? 'plan-group-slot-edit' : 'plan-slot-pick'}" data-slot="${i}" aria-label="${grp ? 'Изменить день по группам' : 'Выбрать шаблон'}">${ic('edit', 'sm')}</button>
            ${grp ? `<button type="button" class="icon-btn sm" data-action="plan-slot-copy" data-slot="${i}" aria-label="Копировать слот" title="Копировать">${ic('copy', 'sm')}</button>` : ''}
            <button type="button" class="icon-btn sm" data-action="plan-slot-up" data-slot="${i}" aria-label="Выше">${ic('up', 'sm')}</button>
            <button type="button" class="icon-btn sm" data-action="plan-slot-down" data-slot="${i}" aria-label="Ниже">${ic('down', 'sm')}</button>
            <button type="button" class="icon-btn sm" data-action="plan-slot-clear" data-slot="${i}" aria-label="Очистить">${ic('trash', 'sm')}</button>
          </div>`;
        }).join('') : '<div class="small muted">Слотов пока нет. Нажмите «Фулбоди A/B/C», добавьте шаблон или день по группам мышц.</div>'}
      </div>
      <button type="button" class="btn btn-soft btn-sm btn-block mt-12" data-action="plan-slot-pick" data-slot="${planSlotCount()}">${ic('plus', 'sm')} Слот из шаблона</button>
      <button type="button" class="btn btn-primary btn-sm btn-block mt-8" data-action="plan-group-slot-add">${ic('plus', 'sm')} День по группам мышц</button>
      <div class="small muted mt-8">В дне по группам вы задаёте мышцы и число подходов, а упражнение выбираете уже в зале — можно заменить занятый тренажёр.</div>
      <button type="button" class="btn btn-ghost btn-sm btn-block mt-8" data-action="nav" data-view="templates">Создать свой шаблон</button>
    </div>

    <div class="card">
      <h3>Недельный объём</h3>
      <div class="small muted mb-12">${fmtDate(bounds.from)} — ${fmtDate(bounds.to)} · подходы без разминки · основная мышца — 1, побочные — 0,5</div>
      ${groups.map((g) => {
        const target = planTarget(g.id);
        const count = stats.get(g.id)?.weightedSets || 0;
        const status = count < target.min ? 'low' : count > target.max ? 'high' : 'ok';
        const pct = Math.min(100, Math.round(count / Math.max(target.max, 1) * 100));
        return `<div class="volume-row">
          <div class="row-between small">
            <span>${esc(g.label)}</span>
            <span class="volume-value ${status}">${fmtNum(count)} / ${target.min}–${target.max}</span>
          </div>
          <div class="group-bar"><span class="${status}" style="width:${pct}%"></span></div>
          <div class="row tiny muted volume-inputs">
            <label>от <input type="number" inputmode="numeric" min="1" max="60" data-field="volume-min" data-id="${g.id}" value="${target.min}" aria-label="Минимум для ${esc(g.label)}"></label>
            <label>до <input type="number" inputmode="numeric" min="1" max="60" data-field="volume-max" data-id="${g.id}" value="${target.max}" aria-label="Максимум для ${esc(g.label)}"></label>
          </div>
        </div>`;
      }).join('')}
    </div>

    <div class="card">
      <h3>Прогрессия</h3>
      <div class="small muted mb-12">Двойная прогрессия: все подходы достигли верха диапазона → +2,5 кг и возврат к ${planRange('__default__').min}. Две тренировки ниже минимума → −10% и работа над техникой.</div>
      ${keys.length ? keys.map((k) => {
        const range = planRange(k.key);
        return `<div class="range-row">
          <div class="grow small">${esc(k.name)}</div>
          <label>${range.min} <input type="number" inputmode="numeric" min="1" max="50" data-field="range-min" data-id="${esc(k.key)}" value="${range.min}" aria-label="Минимум повторений: ${esc(k.name)}"></label>
          <label>— <input type="number" inputmode="numeric" min="1" max="50" data-field="range-max" data-id="${esc(k.key)}" value="${range.max}" aria-label="Максимум повторений: ${esc(k.name)}"></label>
        </div>`;
      }).join('') : '<div class="small muted">Диапазоны появятся после выбора шаблонов плана.</div>'}
    </div>

    <div class="card">
      <h3>Делоад</h3>
      <div class="small muted mb-12">${deload.needed
        ? `Рекомендуется: ${esc(deload.name || 'упражнения плана')} ${deload.misses} тренировки ниже минимума.`
        : 'Автоподсказка появится после двух тренировок ниже минимума.'}</div>
      <div class="small mb-12">${planDeloadActive()
        ? `Активен до ${esc(fmtDate(plan.deload.until))}. Подсказки веса используют −10%.`
        : 'Обычно хватает 2 недель: те же упражнения, вес −10–15%.'}</div>
      <button type="button" class="btn btn-block ${planDeloadActive() ? 'btn-soft' : 'btn-primary'}" data-action="plan-deload">
        ${planDeloadActive() ? `${ic('check')} Завершить делоад` : `${ic('reset')} Начать делоад на 2 недели`}
      </button>
    </div>`;
}

function viewProgress() {
  const allKeys = allExerciseKeys();
  const keys = allKeys.filter((k) => matchesGroupFilter(groupsForKey(k.key), ui.progressGroupFilter));
  if (!ui.progressExerciseId || !keys.some((k) => k.key === ui.progressExerciseId)) {
    ui.progressExerciseId = keys[0]?.key || null;
  }
  const tabs = [
    { id: 'history', label: 'История' },
    { id: 'chart', label: 'График' },
    { id: 'rir', label: 'RIR' },
    { id: 'records', label: 'Рекорды' },
    { id: 'calendar', label: 'Календарь' },
    { id: 'groups', label: 'Группы' },
    { id: 'dynamics', label: 'Динамика' }
  ];
  const groupOptions = [{ id: 'all', label: 'Все группы' }, ...MUSCLE_GROUPS, UNGROUPED];
  const standalone = ui.progressTab === 'groups' || ui.progressTab === 'dynamics';
  return `
    <div class="page-head"><div><h1>Прогресс</h1><div class="small muted">История, графики, рекорды, группы и динамика</div></div></div>
    <div class="tabs tabs-scroll">
      ${tabs.map((t) => `<button type="button" data-action="progress-tab" data-tab="${t.id}" class="${ui.progressTab === t.id ? 'active' : ''}">${t.label}</button>`).join('')}
    </div>
    ${ui.progressTab === 'dynamics' ? progressDynamics() : `
      <label class="field"><span>Группа мышц</span>
        <select id="progress-group">
          ${groupOptions.map((g) => `<option value="${g.id}" ${ui.progressGroupFilter === g.id ? 'selected' : ''}>${esc(g.label)}</option>`).join('')}
        </select>
      </label>
      ${standalone ? (ui.progressTab === 'groups' ? progressGroups() : '') : keys.length ? `
        ${progressExercisePicker(keys, allKeys)}
        ${ui.progressTab === 'history' ? progressHistory() : ''}
        ${ui.progressTab === 'chart' ? progressChart() : ''}
        ${ui.progressTab === 'rir' ? progressRir() : ''}
        ${ui.progressTab === 'records' ? progressRecords() : ''}
        ${ui.progressTab === 'calendar' ? progressCalendar() : ''}
      ` : `<div class="empty">${ic('chart')}<div>Нет данных для статистики</div><div class="small mt-8">Добавьте тренировку с подходами</div></div>`}
    `}`;
}

// Вместо длинного select: недавние, избранное и поиск по всему списку.
function progressExercisePicker(keys, allKeys) {
  const names = new Map(allKeys.map((k) => [k.key, k.name]));
  const byKey = (key) => (names.has(key) ? { key, name: names.get(key) } : null);
  const recent = [...new Set([
    ...(data.recentExerciseKeys || []),
    ...data.workouts.slice().sort((a, b) => b.date.localeCompare(a.date))
      .flatMap((w) => w.items.map((it) => exerciseKey(it)))
  ])].map(byKey).filter((k) => k && keys.some((x) => x.key === k.key)).slice(0, 8);
  const favorite = (data.favoriteExercises || []).map(byKey)
    .filter((k) => k && keys.some((x) => x.key === k.key));
  const q = ui.progressExerciseSearch.trim().toLowerCase();
  const shown = q ? keys.filter((k) => k.name.toLowerCase().includes(q)).slice(0, 40) : null;
  const modes = [
    { id: 'recent', label: 'Недавние' },
    { id: 'favorites', label: `Избранное${favorite.length ? ` (${favorite.length})` : ''}` },
    { id: 'all', label: `Все (${keys.length})` }
  ];
  const list = shown || (ui.progressPickerMode === 'favorites' ? favorite
    : ui.progressPickerMode === 'all' ? keys : recent.length ? recent : keys.slice(0, 8));
  return `
    <div class="card exercise-picker-card">
      <h3 class="mt-0">Упражнение</h3>
      <div class="row wrap mb-8">${modes.map((m) => `
        <button type="button" class="btn btn-sm ${ui.progressPickerMode === m.id && !q ? 'btn-primary' : 'btn-soft'}" data-action="progress-picker-mode" data-mode="${m.id}">${m.label}</button>`).join('')}</div>
      <input type="search" id="progress-exercise-search" data-focus-key="progress-exercise-search" placeholder="Поиск упражнения" value="${esc(ui.progressExerciseSearch)}" aria-label="Поиск упражнения в прогрессе">
      <div class="exercise-pick-list mt-8">
        ${list.length ? list.map((k) => `
          <button type="button" class="exercise-pick-chip ${k.key === ui.progressExerciseId ? 'active' : ''}" data-action="pick-progress-exercise" data-key="${esc(k.key)}">${esc(k.name)}</button>`).join('')
          : `<div class="small muted">Ничего не найдено</div>`}
      </div>
      <div class="small muted mt-8">Выбрано: <b>${esc(names.get(ui.progressExerciseId) || '')}</b></div>
    </div>`;
}

function progressDynamics() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const weeks = [];
  const first = new Date(today.getTime() - 7 * 7 * DAY_MS);
  for (let i = 7; i >= 0; i--) {
    weeks.push({ key: weekStartOf(new Date(today.getTime() - i * 7 * DAY_MS)), count: 0, volume: 0, duration: 0 });
  }
  const index = new Map(weeks.map((w, i) => [w.key, i]));
  let month = { key: monthKey(dateStr(today)), count: 0, volume: 0, duration: 0 };
  data.workouts.filter(workoutHasData).forEach((w) => {
    if (w.date < dateStr(first)) return;
    const i = index.get(weekStartOf(w.date));
    const duration = workoutDuration(w) || 0;
    if (i !== undefined) {
      weeks[i].count++;
      weeks[i].volume += workoutVolume(w);
      weeks[i].duration += duration;
    }
    if (monthKey(w.date) === month.key) {
      month.count++;
      month.volume += workoutVolume(w);
      month.duration += duration;
    }
  });
  const max = Math.max(1, ...weeks.map((w) => w.volume));
  const total = weeks.reduce((n, w) => n + w.volume, 0);
  return `
    <div class="card">
      <h3 class="mt-0">Динамика за 8 недель</h3>
      <div class="small muted mb-12">Общий тоннаж, число тренировок и средняя длительность по неделям. Кардио в тоннаж не входит.</div>
      ${weeks.map((w) => `
        <div class="group-stat">
          <div class="row-between">
            <span class="small">${esc(fmtDate(w.key))}</span>
            <span class="small muted">${w.count} ${plural(w.count, ['трен.', 'трен.', 'трен.'])} · ${fmtNum(w.volume)} кг · средн. ${w.count ? durationText(Math.round(w.duration / w.count)) : '—'}</span>
          </div>
          <div class="group-bar"><span style="width:${Math.max(2, Math.round(w.volume / max * 100))}%"></span></div>
        </div>`).join('')}
      <div class="summary-grid mt-12">
        <div><span>За 8 недель</span><b>${fmtNum(total)} кг</b></div>
        <div><span>Тренировок</span><b>${weeks.reduce((n, w) => n + w.count, 0)}</b></div>
        <div><span>Этот месяц</span><b>${fmtNum(month.volume)} кг</b></div>
        <div><span>В этом месяце</span><b>${month.count} · ${month.count ? durationText(Math.round(month.duration / month.count)) : '—'}</b></div>
      </div>
    </div>`;
}

function groupStatsFor(from, to) {
  const stats = new Map();
  data.workouts.filter((w) => workoutHasData(w) && w.date >= from && w.date <= to)
    .forEach((w) => w.items.forEach((it) => addItemToGroupStats(stats, it)));
  return stats;
}

// Объём одной тренировки по мышцам — для карточки «Объём по мышцам».
function workoutGroupVolume(workout) {
  const stats = new Map();
  (workout?.items || []).forEach((it) => addItemToGroupStats(stats, it));
  return Array.from(stats, ([id, row]) => ({ id, label: groupLabel(id), ...row }));
}

// Один пункт тренировки в статистику групп: основные мышцы получают полный
// подход и тоннаж, остальные задействованные — половину.
function addItemToGroupStats(stats, it) {
  // Кардио не даёт силового объёма: минуты, скорость и наклон в цели не идут.
  if (isCardioType(it)) return;
  const { groups, primaries } = groupsForItem(it);
  const type = itemType(it);
  const sets = it.sets.filter((s) => !isWarmup(s) &&
    ((num(s.weight) ?? 0) > 0 || (num(s.reps) ?? 0) > 0 ||
      (num(s.durationSec) ?? 0) > 0));
  const volume = sets.reduce((n, s) => n + setVolume(s, type), 0);
  (groups.length ? groups : [UNGROUPED.id]).forEach((g) => {
    // weightedSets используется в целях недельного объёма.
    const factor = primaries.includes(g) ? 1 : SECONDARY_VOLUME_FACTOR;
    const row = stats.get(g) || { exercises: 0, sets: 0, volume: 0, weightedSets: 0, weightedVolume: 0 };
    row.exercises += 1;
    row.sets += sets.length;
    row.volume += volume;
    row.weightedSets += sets.length * factor;
    row.weightedVolume += volume * factor;
    stats.set(g, row);
  });
}

function deltaText(value) {
  if (Math.abs(value) < 0.001) return 'без изм.';
  const color = value > 0 ? 'var(--success)' : 'var(--danger)';
  return `<span style="color:${color}">${value > 0 ? '+' : '−'}${fmtNum(Math.abs(value))} кг</span>`;
}

function progressGroups() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dayMs = 86400000;
  const curFrom = dateStr(new Date(today.getTime() - 29 * dayMs));
  const curTo = dateStr(today);
  const prevFrom = dateStr(new Date(today.getTime() - 59 * dayMs));
  const prevTo = dateStr(new Date(today.getTime() - 30 * dayMs));
  const current = groupStatsFor(curFrom, curTo);
  const previous = groupStatsFor(prevFrom, prevTo);

  const ids = new Set([...current.keys(), ...previous.keys()]);
  const rows = Array.from(ids, (id) => {
    const a = current.get(id) || { exercises: 0, sets: 0, volume: 0 };
    const b = previous.get(id) || { exercises: 0, sets: 0, volume: 0 };
    return { id, label: groupLabel(id), ...a, delta: a.volume - b.volume };
  })
    .filter((r) => matchesGroupFilter([r.id], ui.progressGroupFilter))
    .sort((a, b) => b.volume - a.volume || groupOrder(a.id) - groupOrder(b.id));
  if (!rows.length) {
    return `<div class="empty">${ic('chart')}<div>Нет данных по группам за последние 30 дней</div></div>`;
  }

  const max = Math.max(...rows.map((r) => r.volume), 1);
  const total = rows.reduce((n, r) => n + r.volume, 0);
  const totalDelta = rows.reduce((n, r) => n + r.delta, 0);
  return `
    <div class="card">
      <h3 class="mt-0">Группы мышц за 30 дней</h3>
      <div class="small muted mb-12">Всего ${fmtNum(total)} кг · к прошлым 30 дням ${deltaText(totalDelta)}</div>
      ${rows.map((r) => `
        <div class="group-stat">
          <div class="row-between">
            <span class="muscle-chip">${esc(r.label)}</span>
            <span class="small muted">${r.exercises} ${plural(r.exercises, ['упражнение', 'упражнения', 'упражнений'])} · ${r.sets} ${plural(r.sets, ['подход', 'подхода', 'подходов'])} · ${fmtNum(r.volume)} кг · ${deltaText(r.delta)}</span>
          </div>
          <div class="group-bar"><span style="width:${Math.max(2, Math.round(r.volume / max * 100))}%"></span></div>
        </div>`
      ).join('')}
      <div class="small muted mt-12">Составные упражнения учитываются полностью в каждой своей группе. Сравнение — с предыдущими 30 днями.</div>
    </div>`;
}

function progressHistory() {
  const key = ui.progressExerciseId;
  const name = allExerciseKeys().find((k) => k.key === key)?.name || '';
  const entries = workoutsForExercise(key).map((w) => ({
    w, item: w.items.find((it) => exerciseKey(it) === key)
  }));
  if (!entries.length) return `<div class="empty">${ic('clock')}<div>Нет истории по упражнению «${esc(name)}»</div></div>`;

  return entries.map(({ w, item }) => {
    const type = itemType(item);
    const sets = item.sets.filter((s) => !isWarmup(s) && setHasValue(s));
    const max = Math.max(0, ...sets.map((s) => num(s.weight) ?? 0));
    const tag = type === 'weight' ? `до ${fmtNum(max)} кг`
      : type === 'bodyweight' ? 'со своим весом'
        : type === 'cardio' ? 'кардио' : 'на время';
    return `
      <div class="card">
        <div class="row-between"><div class="card-title">${esc(dayLabel(w.date))}</div><div class="tag">${tag}</div></div>
        ${item.note ? `<div class="small muted mt-8">${esc(item.note)}</div>` : ''}
        <div class="small mt-8">${sets.length
          ? sets.map((s, i) => `${i + 1}) ${esc(setHint(s, type))}`).join('<br>')
          : 'Нет подходов'}</div>
        ${w.notes ? `<div class="small muted mt-8">Заметка: ${esc(w.notes)}</div>` : ''}
      </div>`;
  }).join('');
}

function chartSvg(points, emptyText = 'Пока нечего строить — добавьте веса в подходы', ariaLabel = 'График прогресса') {
  if (!points.length) return `<div class="empty">${ic('chart')}<div>${esc(emptyText)}</div></div>`;
  const W = 640, H = 220, P = { l: 48, r: 14, t: 16, b: 32 };
  const vals = points.map((p) => p.value);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (max === min) { min = Math.max(0, min - 5); max += 5; }
  else { const pad = (max - min) * 0.15; min = Math.max(0, min - pad); max += pad; }

  const x = (i) => points.length === 1 ? (W - P.l - P.r) / 2 + P.l : P.l + i * (W - P.l - P.r) / (points.length - 1);
  const y = (v) => P.t + (H - P.t - P.b) * (1 - (v - min) / (max - min || 1));
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');

  const grid = [0, 0.5, 1].map((f) => {
    const val = min + (max - min) * (1 - f);
    const yy = P.t + (H - P.t - P.b) * f;
    return `<line class="chart-grid" x1="${P.l}" y1="${yy}" x2="${W - P.r}" y2="${yy}"/>
            <text class="chart-text" x="${P.l - 6}" y="${yy + 3}" text-anchor="end">${fmtNum(val)}</text>`;
  }).join('');

  const labelIdx = points.length <= 3 ? points.map((_, i) => i) : [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const labels = labelIdx.map((i) => `<text class="chart-text" x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(fmtDate(points[i].date))}</text>`).join('');
  const dots = points.map((p, i) => `<circle class="chart-dot" cx="${x(i)}" cy="${y(p.value)}" r="3.5"><title>${esc(fmtDate(p.date))}: ${fmtNum(p.value)}</title></circle>`).join('');

  return `<div class="chart-box"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ariaLabel)}">${grid}<polyline class="chart-line" points="${line}"/>${dots}${labels}</svg></div>`;
}

function exerciseTypeForKey(key) {
  const ex = data.exercises.find((e) => `id:${e.id}` === key);
  if (ex) return itemType(ex);
  for (const w of data.workouts) {
    const it = w.items.find((x) => exerciseKey(x) === key);
    if (it) return itemType(it);
  }
  return 'weight';
}

function progressChart() {
  const key = ui.progressExerciseId;
  const bodyweight = exerciseTypeForKey(key) === 'bodyweight';
  const byDate = new Map();
  data.workouts.forEach((w) => {
    let best = 0;
    w.items.forEach((it) => {
      if (exerciseKey(it) !== key || !isProgressiveType(it)) return;
      const bw = isBodyweightType(it);
      it.sets.forEach((s) => {
        const added = num(s.weight) ?? 0;
        let value;
        if (ui.chartMetric === 'volume') value = bw ? 0 : setVolume(s, 'weight');
        else if (bw) value = ui.chartMetric === '1rm'
          ? (relativeStrength(s, 'bodyweight') ?? 0) : added;
        else value = ui.chartMetric === 'max' ? added : oneRepMax(s);
        if (value > best) best = value;
      });
    });
    if (best > 0) byDate.set(w.date, Math.max(byDate.get(w.date) || 0, best));
  });
  const points = Array.from(byDate, ([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
  const metrics = bodyweight
    ? [
      { id: 'max', label: 'Добавление, кг' },
      { id: '1rm', label: 'Относит. сила' },
      { id: 'volume', label: 'Объём' }
    ]
    : [
      { id: 'max', label: 'Макс. вес' },
      { id: '1rm', label: 'Оценка 1ПМ' },
      { id: 'volume', label: 'Объём' }
    ];

  return `
    <div class="segmented mb-12">
      ${metrics.map((m) => `<button type="button" data-action="metric" data-metric="${m.id}" class="${ui.chartMetric === m.id ? 'active' : ''}">${m.label}</button>`).join('')}
    </div>
    <div class="card">${chartSvg(points)}</div>
    <div class="small muted center">${bodyweight
      ? (ui.chartMetric === '1rm'
        ? 'Относительная сила: вес тела с добавлением пояса/блина, делённый на вес тела'
        : ui.chartMetric === 'volume'
          ? 'Для упражнений со своим весом объём не рассчитывается'
          : `Добавленный вес (пояс, блин). Вес тела: ${data.settings.bodyWeightKg ? `${fmtNum(data.settings.bodyWeightKg)} кг` : 'не указан в настройках'}`)
      : ui.chartMetric === 'max' ? 'Максимальный вес в подходе за тренировку'
        : ui.chartMetric === 'volume' ? 'Сумма вес × повторения за тренировку (разминка не считается)'
          : 'Оценочный максимум на 1 повторение (формула Эппли)'}</div>`;
}

function progressRir() {
  const key = ui.progressExerciseId;
  const byDate = new Map();
  data.workouts.forEach((w) => {
    const vals = [];
    w.items.forEach((it) => {
      if (exerciseKey(it) !== key) return;
      workingSets(it).forEach((s) => {
        const rir = normalizeRir(s.rir);
        if (rir !== '' && rir !== null) vals.push(rir);
      });
    });
    if (vals.length) byDate.set(w.date, Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10) / 10);
  });
  const points = Array.from(byDate, ([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
  const fatigue = fatigueSignal();
  return `
    <div class="card">
      <div class="row-between wrap"><h3 class="mt-0">Средний RIR по тренировкам</h3>
        <button type="button" class="btn btn-ghost btn-sm" data-action="rir-help">${ic('info', 'sm')} Что это</button>
      </div>
      ${chartSvg(points, 'Запишите RIR в нескольких подходах — появится график', 'График: средний RIR')}
      <div class="small muted center">Меньше RIR = ближе к отказу. Падение при растущем объёме — сигнал усталости.</div>
    </div>
    ${fatigue ? `<div class="card fatigue-hint mt-12">${esc(fatigue.text)}</div>` : ''}
    <div class="card mt-12">
      <h3 class="mt-0">По неделям</h3>
      ${weeklyRirChart(key)}
    </div>`;
}

function weeklyRirChart(key) {
  const weeks = new Map();
  data.workouts.filter(workoutHasData).forEach((w) => {
    const week = weekStartOf(w.date);
    if (!weeks.has(week)) weeks.set(week, []);
    w.items.forEach((it) => {
      if (key && exerciseKey(it) !== key) return;
      workingSets(it).forEach((s) => {
        const rir = normalizeRir(s.rir);
        if (rir !== '' && rir !== null) weeks.get(week).push(rir);
      });
    });
  });
  const points = Array.from(weeks, ([date, vals]) => ({
    date,
    value: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10) / 10 : null
  })).filter((p) => p.value !== null).sort((a, b) => a.date.localeCompare(b.date)).slice(-12);
  return chartSvg(points, 'Нет замеров RIR по неделям', 'График: RIR по неделям');
}

function progressRecords() {
  const cards = allExerciseKeys().map((k) => ({ ...k, rec: recordsFor(k.key) }))
    .filter((x) => x.rec && x.rec.best.weight > 0);
  if (!cards.length) return `<div class="empty">${ic('trophy')}<div>Рекордов пока нет</div></div>`;

  cards.sort((a, b) => b.rec.best.weight - a.rec.best.weight);
  return cards.map((x) => {
    const oneRep = x.rec.oneRep;
    const est = x.rec.estimate.value;
    return `
      <div class="card">
        <div class="row-between mb-8"><div class="card-title">${esc(x.name)}</div>
          ${x.key === ui.progressExerciseId ? '<span class="tag">выбрано</span>' : ''}
        </div>
        <div class="record-grid">
          <div class="record-box">
            <div class="rec-value">${fmtNum(x.rec.best.weight)} кг</div>
            <div class="rec-label">Лучший подход · ${fmtNum(x.rec.best.reps)} повт. · ${esc(fmtDate(x.rec.best.date))}</div>
          </div>
          <div class="record-box">
            <div class="rec-value">${fmtNum(oneRep ? oneRep.weight : est)} кг</div>
            <div class="rec-label">${oneRep ? `На 1 повторение · ${esc(fmtDate(oneRep.date))}` : 'Оценка 1ПМ (расчётная)'}</div>
          </div>
        </div>
      </div>`;
  }).join('');
}

function progressCalendar() {
  const active = data.workouts.filter(workoutHasData);
  const counts = new Map();
  active.forEach((w) => {
    const n = setsCount(w);
    counts.set(w.date, (counts.get(w.date) || 0) + n);
  });

  const end = new Date(); end.setHours(0, 0, 0, 0);
  const mondayOffset = (end.getDay() + 6) % 7;
  const start = new Date(end);
  start.setDate(end.getDate() - (25 * 7 + mondayOffset));

  let cells = '';
  for (let week = 0; week < 26; week++) {
    for (let day = 0; day < 7; day++) {
      const d = new Date(start);
      d.setDate(start.getDate() + week * 7 + day);
      const key = dateStr(d);
      const future = d > end;
      const n = counts.get(key) || 0;
      const level = future ? '' : n === 0 ? '' : n <= 3 ? 'l1' : n <= 6 ? 'l2' : n <= 10 ? 'l3' : 'l4';
      cells += `<button type="button" class="heat-cell ${level} ${future ? 'future' : ''}" ${future ? 'disabled' : ''} data-action="open-day" data-date="${key}" title="${esc(key)}: ${n} ${plural(n, ['подход', 'подхода', 'подходов'])}"></button>`;
    }
  }

  const dates = Array.from(counts.keys()).sort();
  let streak = 0;
  const unique = new Set(dates);
  const cursor = new Date(); cursor.setHours(0, 0, 0, 0);
  if (!unique.has(dateStr(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (unique.has(dateStr(cursor))) { streak++; cursor.setDate(cursor.getDate() - 1); }

  return `
    <div class="card">
      <h3>Активность за 26 недель</h3>
      <div class="heatmap-wrap"><div class="heatmap">${cells}</div></div>
      <div class="heat-legend"><span>Меньше</span><i class="heat-cell"></i><i class="heat-cell l1"></i><i class="heat-cell l2"></i><i class="heat-cell l3"></i><i class="heat-cell l4"></i><span>Больше</span></div>
    </div>
    <div class="stat-grid">
      <div class="stat-box"><div class="stat-value">${active.length}</div><div class="stat-label">${plural(active.length, ['тренировка', 'тренировки', 'тренировок'])}</div></div>
      <div class="stat-box"><div class="stat-value">${active.reduce((n, w) => n + setsCount(w), 0)}</div><div class="stat-label">подходов всего</div></div>
      <div class="stat-box"><div class="stat-value">${streak}</div><div class="stat-label">${plural(streak, ['день подряд', 'дня подряд', 'дней подряд'])}</div></div>
      <div class="stat-box"><div class="stat-value">${unique.size}</div><div class="stat-label">${plural(unique.size, ['день с тренировкой', 'дня с тренировками', 'дней с тренировками'])}</div></div>
    </div>`;
}

/* ---------- Замеры тела и фото ---------- */

function measurementSeries(field) {
  const byDate = new Map();
  data.measurements.entries.forEach((e) => {
    if (typeof e[field] === 'number') byDate.set(e.date, e[field]);
  });
  return Array.from(byDate, ([date, value]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function measureDelta(value, unit) {
  if (value === null || Math.abs(value) < 0.001) return '<span class="muted">без изм.</span>';
  const color = value > 0 ? 'var(--success)' : 'var(--danger)';
  return `<span style="color:${color}">${value > 0 ? '+' : '−'}${fmtNum(Math.abs(value))} ${unit}</span>`;
}

function measurementForm() {
  const editing = ui.editingMeasurementId
    ? data.measurements.entries.find((e) => e.id === ui.editingMeasurementId) : null;
  const v = editing || {};
  const type = editing
    ? (MEASUREMENT_ROUTINE_IDS.includes(editing.type) ? editing.type : 'body')
    : (MEASUREMENT_ROUTINE_IDS.includes(ui.measurementType) ? ui.measurementType : 'weight');
  if (!editing) ui.measurementType = type;
  const routine = measurementRoutine(type);
  const fields = MEASURE_FIELDS.filter((f) => routine.fields.includes(f.id));
  return `
    <div class="card">
      <div class="row-between">
        <h3 class="mt-0">${editing ? 'Изменить замер' : 'Новый замер'}</h3>
        ${editing ? `<button type="button" class="btn btn-ghost btn-sm" data-action="measure-cancel-edit">Отмена</button>` : ''}
      </div>
      ${editing ? `<div class="small muted mb-8">Режим: ${esc(routine.label)}</div>` : `
        <div class="small muted mb-8">Что записываем сейчас</div>
        <div class="segmented">
          ${MEASUREMENT_ROUTINES.map((r) => `
            <button type="button" data-action="measure-type" data-type="${r.id}" class="${type === r.id ? 'active' : ''}">${esc(r.label)}</button>`
          ).join('')}
        </div>`}
      <label class="field mt-12"><span>Дата</span>
        <input type="date" id="measure-date" value="${esc(v.date || dateStr())}">
      </label>
      <div class="measure-grid">
        ${fields.map((f) => `
          <label class="field"><span>${esc(f.label)}</span>
            <input type="text" inputmode="decimal" id="measure-${f.id}"
              value="${v[f.id] === null || v[f.id] === undefined ? '' : esc(v[f.id])}" placeholder="—">
          </label>`).join('')}
      </div>
      <label class="field"><span>Заметка</span>
        <textarea id="measure-notes" placeholder="Самочувствие, свет, условия замера…">${esc(v.notes || '')}</textarea>
      </label>
      <button type="button" class="btn btn-primary btn-block" data-action="measure-save">
        ${ic('check')} ${editing ? 'Сохранить изменения' : 'Сохранить замер'}
      </button>
      <div class="small muted mt-8">${type === 'weight'
        ? 'Вес можно записывать каждую неделю, не заполняя обхваты.'
        : 'Полное тело: обхваты и вес раз в 2–4 недели, в одном и том же свете.'} Пустые поля не стирают прежние значения.</div>
    </div>`;
}

function measurementReminderCard() {
  return `
    <div class="card">
      <h3 class="mt-0">Режимы замеров</h3>
      <div class="small muted mb-12">Вес и полное тело напоминаются раздельно: частота у них разная.</div>
      ${MEASUREMENT_ROUTINES.map((routine) => {
        const r = data.measurements.routines[routine.id];
        const last = measurementLastDate(routine.id);
        const due = measurementReminderDue(routine.id);
        const toggleAction = routine.id === 'body' ? 'measure-reminder-toggle' : 'measure-routine-toggle';
        const weeksAction = routine.id === 'body' ? 'measure-reminder-weeks' : 'measure-routine-weeks';
        return `
          <div class="plan-slot">
            <div class="grow">
              <div class="plan-slot-label">${esc(routine.label)}</div>
              <div class="small muted">${last ? `Последний: ${fmtDate(last, true)}` : 'Записей пока нет'}${due ? ' · пора обновить' : ''}</div>
              ${r.enabled ? `
                <div class="segmented mt-8">
                  ${routine.options.map((w) => `
                    <button type="button" data-action="${weeksAction}" data-routine="${routine.id}" data-weeks="${w}" class="${r.weeks === w ? 'active' : ''}">${w} нед.</button>`
                  ).join('')}
                </div>` : ''}
            </div>
            <button type="button" class="btn btn-sm ${r.enabled ? 'btn-primary' : 'btn-soft'}" data-action="${toggleAction}" data-routine="${routine.id}">
              ${r.enabled ? 'Вкл.' : 'Выкл.'}
            </button>
            ${due ? `<button type="button" class="btn btn-sm btn-soft" data-action="measure-focus" data-routine="${routine.id}">Записать</button>` : ''}
          </div>`;
      }).join('')}
    </div>`;
}

function measurementChart() {
  const field = MEASURE_GRAPH_FIELDS.some((f) => f.id === ui.measurementMetric)
    ? ui.measurementMetric : 'weight';
  ui.measurementMetric = field;
  const label = MEASURE_GRAPH_FIELDS.find((f) => f.id === field).graph;
  const points = measurementSeries(field);
  const unit = field === 'weight' ? 'кг' : field === 'fat' ? '%' : 'см';
  const delta = points.length > 1 ? points[points.length - 1].value - points[0].value : null;
  return `
    <div class="card">
      <div class="row-between wrap">
        <h3 class="mt-0">Динамика</h3>
        <select id="measurement-metric" class="measure-select" aria-label="Показатель">
          ${MEASURE_GRAPH_FIELDS.map((f) => `<option value="${f.id}" ${f.id === field ? 'selected' : ''}>${esc(f.graph)}</option>`).join('')}
        </select>
      </div>
      ${chartSvg(points, 'Нет замеров по этому показателю', `График: ${label}`)}
      <div class="row-between mt-8 small muted">
        <span>${points.length ? `${fmtNum(points[points.length - 1].value)} ${unit}` : 'Нет данных'}</span>
        <span>${points.length > 1 ? `С первого замера ${measureDelta(delta, unit)}` : 'Нужно минимум две точки'}</span>
      </div>
    </div>`;
}

function measurementHistory() {
  const entries = [...data.measurements.entries].reverse();
  if (!entries.length) {
    return `<div class="empty">${ic('tape')}<div>Замеров пока нет</div><div class="small mt-8">Запишите вес или обхваты — здесь появится история с изменениями</div></div>`;
  }
  return entries.map((e, idx) => {
    const prev = entries[idx + 1];
    const values = MEASURE_FIELDS.filter((f) => typeof e[f.id] === 'number').map((f) => {
      const before = prev && typeof prev[f.id] === 'number' ? prev[f.id] : null;
      const unit = f.id === 'weight' ? 'кг' : f.id === 'fat' ? '%' : 'см';
      return `<div class="measure-value"><span class="muted">${esc(f.label)}</span><b>${fmtNum(e[f.id])} ${unit}</b>${before === null ? '' : `<small>${measureDelta(e[f.id] - before, unit)}</small>`}</div>`;
    }).join('');
    return `
      <div class="card">
        <div class="row-between">
          <div class="card-title">${esc(dayLabel(e.date))} <span class="muscle-chip">${esc(measurementRoutine(e.type)?.label || 'Полное тело')}</span></div>
          <div class="row">
            <button type="button" class="icon-btn sm" data-action="measure-edit" data-id="${esc(e.id)}" aria-label="Изменить замер">${ic('edit', 'sm')}</button>
            <button type="button" class="icon-btn sm" data-action="measure-delete" data-id="${esc(e.id)}" aria-label="Удалить замер">${ic('trash', 'sm')}</button>
          </div>
        </div>
        ${values ? `<div class="measure-values mt-8">${values}</div>` : '<div class="small muted mt-8">Только заметка</div>'}
        ${e.notes ? `<div class="small muted mt-8">${esc(e.notes)}</div>` : ''}
      </div>`;
  }).join('');
}

function photoCompareCard() {
  const ordered = [...data.measurements.photos].sort((a, b) => a.date.localeCompare(b.date));
  if (ordered.length < 2) return `
    <div class="card mt-12">
      <h3 class="mt-0">До / после</h3>
      <div class="photo-compare-empty small muted">Добавьте два фото с разными датами — здесь появится сравнение рядом</div>
    </div>`;
  const before = ordered[0];
  const after = ordered[ordered.length - 1];
  const weightBefore = data.measurements.entries
    .filter((e) => e.date <= before.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  const weightAfter = data.measurements.entries
    .filter((e) => e.date <= after.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  const weightDelta = typeof weightBefore?.weight === 'number' && typeof weightAfter?.weight === 'number'
    ? weightAfter.weight - weightBefore.weight : null;
  return `
    <div class="card mt-12">
      <h3 class="mt-0">До / после</h3>
      <div class="small muted mb-12">Одинаковый кадр, свет и поза делают сравнение честнее</div>
      <div class="photo-compare">
        <div><img class="picture" src="${before.dataUrl}" alt="${esc(before.label)}"><div class="small mt-8"><b>До</b> · ${fmtDate(before.date, true)}${typeof weightBefore?.weight === 'number' ? ` · ${fmtNum(weightBefore.weight)} кг` : ''}</div></div>
        <div><img class="picture" src="${after.dataUrl}" alt="${esc(after.label)}"><div class="small mt-8"><b>После</b> · ${fmtDate(after.date, true)}${typeof weightAfter?.weight === 'number' ? ` · ${fmtNum(weightAfter.weight)} кг` : ''}</div></div>
      </div>
      ${weightDelta === null ? '' : `<div class="small mt-8">Изменение веса за этот период: <b>${measureDelta(weightDelta, 'кг')}</b></div>`}
      <div class="small muted mt-8">Фото хранятся только в ваших данных, не отправляются на сервер.</div>
    </div>`;
}

function measurementPhotos() {
  const photos = [...data.measurements.photos].reverse();
  return `
    <div class="card">
      <div class="row-between wrap">
        <div>
          <h3 class="mt-0">Фото прогресса</h3>
          <div class="small muted">${photos.length} из ${MAX_PHOTOS} · только в данных приложения</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="photo-add" ${photos.length >= MAX_PHOTOS ? 'disabled' : ''}>
          ${ic('camera', 'sm')} Добавить фото
        </button>
      </div>
      ${photos.length ? `<div class="photo-grid mt-12">${photos.map((p) => `
        <div class="photo-card">
          <img src="${p.dataUrl}" alt="${esc(p.label)}" loading="lazy">
          <div class="small mt-8"><b>${esc(p.label)}</b> · ${fmtDate(p.date, true)}</div>
          ${p.note ? `<div class="small muted">${esc(p.note)}</div>` : ''}
          <div class="row mt-8">
            <button type="button" class="btn btn-ghost btn-sm" data-action="photo-edit" data-id="${esc(p.id)}">${ic('edit', 'sm')} Изменить</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="photo-delete" data-id="${esc(p.id)}">${ic('trash', 'sm')}</button>
          </div>
        </div>`).join('')}</div>`
        : `<div class="empty mt-12">${ic('camera')}<div>Фото пока нет</div><div class="small mt-8">Снимите себя в одном и том же свете и позе — так прогресс заметнее</div></div>`}
      <div class="small muted mt-12">Фото сжимаются перед сохранением и попадают в JSON-копию и шифрованный контейнер вместе с остальными данными. Никуда не отправляются.</div>
    </div>`;
}

function viewMeasurements() {
  return `
    <div class="page-head">
      <div><h1>Замеры</h1><div class="small muted">Вес еженедельно, полное тело раз в 2–4 недели — только на этом устройстве</div></div>
    </div>
    ${measurementReminderCard()}
    ${measurementForm()}
    ${measurementChart()}
    ${photoCompareCard()}
    <h3 class="section-title">История</h3>
    ${measurementHistory()}
    ${measurementPhotos()}
    <div class="small muted center mt-16">Все замеры хранятся внутри данных приложения и попадают в резервную копию</div>`;
}

function viewSettings() {
  const s = data.settings;
  const alerts = [
    { id: 'inapp', label: 'Сообщение в приложении', desc: 'Всплывающее окно, когда вы внутри приложения' },
    { id: 'sound', label: 'Звук', desc: 'Сигнал по окончании отдыха' },
    { id: 'vibration', label: 'Вибрация', desc: 'Толчок телефона, если поддерживается' },
    { id: 'notification', label: 'Уведомление', desc: 'Приходит даже если вы в другом приложении' },
    { id: 'none', label: 'Без оповещения', desc: 'Только плашка с таймером' }
  ];
  const needPermission = (s.alertType === 'notification' || s.reminderEnabled)
    && !notificationPermission();
  const notifyLabel = s.notifyAsked && !notificationPermission()
    ? 'Открыть настройки уведомлений' : 'Разрешить уведомления';
  const active = SETTINGS_TABS.some((t) => t.id === ui.settingsTab) ? ui.settingsTab : 'theme';
  const pane = (id) => `settings-pane ${active === id ? 'active' : ''}`;

  return `
    <div class="page-head"><div><h1>Настройки</h1><div class="small muted">Тема, отдых, защита и резервные копии</div></div></div>

    ${installHintCard()}

    <div class="tabs settings-tabs" role="tablist" aria-label="Разделы настроек">
      ${SETTINGS_TABS.map((t) => `<button type="button" role="tab" data-action="settings-tab" data-tab="${t.id}" class="${active === t.id ? 'active' : ''}" aria-selected="${active === t.id}">${t.label}</button>`).join('')}
    </div>

    <div class="${pane('theme')}" data-pane="theme">
    <div class="card">
      <h3>Тема</h3>
      <div class="segmented theme-picker">
        ${THEMES.map((t) => `<button type="button" data-action="theme" data-theme="${t.id}" class="${s.theme === t.id ? 'active' : ''}">${t.label}</button>`).join('')}
      </div>
    </div>

    <div class="card">
      <h3>Сравнение тренировок</h3>
      <div class="small muted mb-8">Откуда брать прошлые подходы и объём для подсказок</div>
      <div class="segmented">
        <button type="button" data-action="comparison-mode" data-mode="last" class="${s.comparisonMode === 'last' ? 'active' : ''}">Ближайшая предыдущая</button>
        <button type="button" data-action="comparison-mode" data-mode="same_weekday" class="${s.comparisonMode === 'same_weekday' ? 'active' : ''}">Тот же день прошлой недели</button>
      </div>
      <div class="small muted mt-8">${s.comparisonMode === 'same_weekday'
        ? 'Понедельник сравнивается с прошлым понедельником. Если в тот день тренировки не было, подсказки не подменяются другим днём.'
        : 'Подсказки берутся от ближайшей более ранней тренировки.'}</div>
    </div>
    ${updateCard()}
    </div>

    <div class="${pane('rest')}" data-pane="rest">
    <div class="card">
      <h3>Отдых между подходами</h3>
      <label class="field"><span>Время, секунд (10–600)</span>
        <input type="number" inputmode="numeric" min="10" max="600" step="5" data-field="rest-seconds" value="${s.restSeconds}">
      </label>
      <div class="row wrap">
        ${[60, 90, 120, 180].map((v) => `<button type="button" class="btn btn-sm ${s.restSeconds === v ? 'btn-primary' : 'btn-soft'}" data-action="rest-preset" data-seconds="${v}">${v} сек</button>`).join('')}
      </div>
      <button type="button" class="btn btn-block mt-8 ${s.autoRest ? 'btn-primary' : 'btn-soft'}" data-action="auto-rest">
        ${ic('clock')} ${s.autoRest ? 'Отдых запускается сам после подхода' : 'Отдых запускается вручную'}
      </button>
      <div class="small muted mt-8">Таймер стартует после ввода повторений. Время можно задать отдельно для каждого упражнения.</div>
      ${nativeBridge() ? `
      <button type="button" class="btn btn-block mt-8 ${s.keepAwake ? 'btn-primary' : 'btn-soft'}" data-action="keep-awake">
        ${ic('clock')} ${s.keepAwake ? 'Экран не гаснет во время тренировки' : 'Экран может гаснуть во время тренировки'}
      </button>
      <div class="small muted mt-8">Если батарея садится быстрее — выключите эту опцию.</div>` : ''}
    </div>

    <div class="card">
      <h3>Свой вес</h3>
      <label class="field"><span>Вес тела, кг</span>
        <input type="text" inputmode="decimal" data-field="body-weight" value="${s.bodyWeightKg ?? ''}" placeholder="Например, 80">
      </label>
      <div class="small muted mt-8">Нужен для отжиманий, подтягиваний и других упражнений со своим весом: в них можно записать пояс или блин, а в «Прогрессе» появится относительная сила.</div>
    </div>

    <div class="card">
      <h3>Оповещение об отдыхе</h3>
      <div class="small muted mb-12">Выберите, как сообщить об окончании таймера</div>
      ${alerts.map((a) => `
        <button type="button" class="btn btn-block ${s.alertType === a.id ? 'btn-primary' : 'btn-soft'}" style="justify-content:flex-start;text-align:left;margin-bottom:8px" data-action="alert" data-alert="${a.id}">
          <span class="grow">${a.label}<span class="small muted" style="display:block;font-weight:400">${a.desc}</span></span>
          ${s.alertType === a.id ? ic('check', 'sm') : ''}
        </button>`).join('')}
      ${needPermission ? `<button type="button" class="btn btn-primary btn-block mt-8" data-action="ask-notify">${ic('check')} ${notifyLabel}</button>` : ''}
      ${nativeBridge() ? '' : `<button type="button" class="btn btn-block mt-8 ${s.lockScreen ? 'btn-primary' : 'btn-soft'}" data-action="lockscreen">
        ${ic('clock')} ${s.lockScreen ? 'Плашка на экране блокировки: включена' : 'Плашка на экране блокировки: выключена'}
      </button>
      <div class="small muted mt-8">В браузере отдых может показываться как медиа-плашка с обратным отсчётом — поддержка зависит от браузера.</div>`}
      ${batteryOptimizationOff() ? `<button type="button" class="btn btn-soft btn-block mt-8" data-action="battery">${ic('check')} Отключить оптимизацию батареи</button>
      <div class="small muted mt-8">Иначе система может выгрузить таймер при долгом отдыхе.</div>` : ''}
    </div>
    </div>

    <div class="${pane('reminder')}" data-pane="reminder">
    <div class="card">
      <h3>Напоминание и автобэкап</h3>
      <button type="button" class="btn btn-block ${s.reminderEnabled ? 'btn-primary' : 'btn-soft'}" data-action="reminder-toggle">
        ${ic('clock')} ${s.reminderEnabled ? 'Напоминание включено' : 'Напоминание выключено'}
      </button>
      <label class="field mt-12"><span>Во сколько напоминать</span>
        <input type="time" data-field="reminder-time" value="${s.reminderTime}">
      </label>
      <div class="small muted mt-8">${nativeBridge()
        ? 'В APK напоминание придёт в выбранное время, даже если приложение закрыто.'
        : 'В браузере напоминание появится, только пока страница открыта.'} Нужны разрешённые уведомления.</div>
      ${secureMode
        ? '<div class="small muted mt-12">Автобэкап отключён, пока включён PIN: копия хранила бы данные в открытом виде. Пользуйтесь шифрованной копией или выгрузкой JSON.</div>'
        : `<button type="button" class="btn btn-block mt-12 ${s.autoBackup ? 'btn-primary' : 'btn-soft'}" data-action="auto-backup">
             ${ic('reset')} ${s.autoBackup ? 'Автобэкап раз в сутки: включён' : 'Автобэкап раз в сутки: выключен'}
           </button>
           <div class="small muted mt-8">${s.lastBackupAt
             ? `Последняя автокопия: ${esc(backupAgoText(s.lastBackupAt))}.`
             : 'Автокопия ещё не создана.'} ${nativeBridge()
               ? 'Файл сохраняется в «Документы/Дневник тренировок» (Android 10+) и в память приложения.'
               : 'Копия хранится в этом браузере.'}</div>
           ${hasAutoBackup() ? `<button type="button" class="btn btn-soft btn-block mt-8" data-action="backup-restore">${ic('upload')} Восстановить из автобэкапа</button>` : ''}`}
    </div>
    </div>

    <div class="${pane('security')}" data-pane="security">
    <div class="card">
      <h3>Защита PIN-кодом</h3>
      ${secureMode
        ? `<div class="small muted mb-12">Данные зашифрованы. Без PIN их не прочитать ни в браузере, ни в APK.</div>
           <button type="button" class="btn btn-soft btn-block" data-action="change-pin">${ic('edit')} Сменить PIN-код</button>
           <button type="button" class="btn btn-soft btn-block mt-8" data-action="lock-now">${ic('lock')} Заблокировать сейчас</button>
           ${biometricAvailable() ? `<button type="button" class="btn btn-soft btn-block mt-8" data-action="biometric-toggle">${ic('lock')} ${biometricEnabled() ? 'Вход по биометрии: включён' : 'Вход по биометрии: выключен'}</button>` : ''}
           <button type="button" class="btn btn-soft btn-block mt-8" data-action="disable-pin">${ic('trash')} Выключить PIN и шифрование</button>
           <div class="small muted mt-12">Блокировать при уходе в фон</div>
           <div class="segmented mt-8">
             ${[[0, 'Нет'], [30, '30 с'], [60, '1 мин'], [300, '5 мин']].map(([v, label]) =>
               `<button type="button" data-action="auto-lock" data-seconds="${v}" class="${autoLockSeconds() === v ? 'active' : ''}">${label}</button>`).join('')}
           </div>
           <div class="small muted mt-8">5 неверных попыток блокируют ввод на 30 секунд. Пока PIN включён, автобэкап и отмена импорта отключены: они хранили бы данные в открытом виде.</div>`
        : `<div class="small muted mb-12">PIN шифрует все тренировки на этом устройстве через AES-GCM. Ключ выводится из PIN, поэтому потерянный PIN восстановить нельзя — сохраните JSON-копию.</div>
           <button type="button" class="btn btn-block ${secureMode ? 'btn-soft' : 'btn-primary'}" data-action="set-pin">${ic('check')} Установить PIN-код</button>`}
    </div>
    </div>

    <div class="${pane('backup')}" data-pane="backup">
    <div class="card">
      <h3>Резервная копия</h3>
      <div class="small muted mb-12">${nativeBridge() ? 'Данные хранятся в этом приложении на телефоне.' : 'Данные лежат в этом браузере.'} Сохраните файл и отправьте его себе, чтобы не потерять при очистке или смене телефона.</div>
      <button type="button" class="btn btn-primary btn-block" data-action="export">${ic('download')} Скачать файл JSON</button>
      <button type="button" class="btn btn-soft btn-block mt-8" data-action="share">${ic('share')} Поделиться файлом (Telegram и др.)</button>
      <button type="button" class="btn btn-soft btn-block mt-8" data-action="import">${ic('upload')} Восстановить из файла</button>
      <div class="small muted mt-12 mb-8">CSV удобен для таблиц и Excel: одна строка — один подход. Импорт CSV добавляет тренировки, а не заменяет данные.</div>
      <button type="button" class="btn btn-soft btn-block" data-action="export-csv">${ic('download')} Скачать CSV</button>
      <button type="button" class="btn btn-soft btn-block mt-8" data-action="share-csv">${ic('share')} Поделиться CSV</button>
      <button type="button" class="btn btn-soft btn-block mt-8" data-action="import-csv">${ic('upload')} Добавить из CSV</button>
      ${hasImportBackup() ? `<button type="button" class="btn btn-soft btn-block mt-8" data-action="undo-import">${ic('reset')} Отменить последний импорт</button>` : ''}
    </div>
    </div>

    <button type="button" class="btn btn-danger btn-block" data-action="reset">${ic('reset')} Сбросить все данные</button>
    <div class="small muted center mt-16">Версия 1.32 · Работает без интернета</div>`;
}

/* ---------- Таймер отдыха ---------- */

function renderTimerBanner() {
  const b = $('#timer-banner');
  if (secureMode && !secureUnlocked) {
    b.classList.add('hidden');
    b.innerHTML = '';
    document.body.classList.remove('timer-active');
    document.title = PAGE_TITLE;
    return;
  }
  if (!timer) {
    b.classList.add('hidden');
    document.body.classList.remove('timer-active');
    document.title = PAGE_TITLE;
    return;
  }
  b.classList.remove('hidden');
  document.body.classList.add('timer-active');
  const left = timer.paused
    ? Math.max(0, Math.ceil((timer.leftMs || 0) / 1000))
    : Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));

  if (left > 0) {
    const mm = String(Math.floor(left / 60)).padStart(2, '0');
    const ss = String(left % 60).padStart(2, '0');
    const label = timer.paused ? 'Пауза' : 'Отдых';
    b.className = 'timer-banner';
    b.innerHTML = `
      <div class="timer-time">${mm}:${ss}</div>
      <div class="timer-label grow">${label}${timer.name ? ' · ' + esc(timer.name) : ''}</div>
      <button type="button" class="icon-btn sm" data-action="timer-minus" aria-label="Минус 30 секунд">${ic('minus', 'sm')}</button>
      <button type="button" class="icon-btn sm" data-action="timer-plus" aria-label="Плюс 30 секунд">${ic('plus', 'sm')}</button>
      <button type="button" class="icon-btn sm" data-action="timer-edit" aria-label="Задать время">${ic('edit', 'sm')}</button>
      ${timer.paused
        ? `<button type="button" class="icon-btn sm" data-action="timer-resume" aria-label="Продолжить">${ic('play', 'sm')}</button>`
        : `<button type="button" class="icon-btn sm" data-action="timer-pause" aria-label="Пауза">${ic('pause', 'sm')}</button>`}
      <button type="button" class="icon-btn sm" data-action="timer-stop" aria-label="Остановить">${ic('stop', 'sm')}</button>`;
    document.title = `${timer.paused ? 'Пауза ' : ''}${mm}:${ss} · ${PAGE_TITLE}`;
  } else {
    b.className = 'timer-banner done';
    b.innerHTML = `
      <div class="row timer-done-head">
        <div class="timer-time">0:00</div>
        <div class="timer-label grow">Отдых завершён</div>
        <button type="button" class="btn btn-sm btn-primary" data-action="timer-dismiss">Ок</button>
      </div>
      ${rirPromptHtml()}`;
    document.title = `Отдых завершён · ${PAGE_TITLE}`;
  }
}

function ensureAudio() {
  if (!audioCtx) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
}

function beep() {
  try {
    ensureAudio();
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'sine';
    osc.frequency.value = 880;
    const now = audioCtx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.25, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    osc.start(now);
    osc.stop(now + 0.42);
  } catch (err) { /* звук мог быть заблокирован системой */ }
}

function mediaSessionAvailable() {
  return !nativeBridge() && 'mediaSession' in navigator && typeof MediaMetadata !== 'undefined';
}

function ensureSilenceAudio() {
  if (!silenceAudio) {
    silenceAudio = new Audio('./silence.wav');
    silenceAudio.loop = true;
    silenceAudio.volume = 0.01;
    silenceAudio.preload = 'auto';
  }
  return silenceAudio;
}

function mediaMetadata(title, artist) {
  return new MediaMetadata({
    title,
    artist: artist || 'Дневник тренировок',
    album: 'Тренировка',
    artwork: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }]
  });
}

function setupMediaSession() {
  if (!mediaSessionAvailable() || !data.settings.lockScreen || !timer) return;
  try {
    const left = Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, '0');
    const ss = String(left % 60).padStart(2, '0');
    navigator.mediaSession.metadata = mediaMetadata(left > 0 ? `Отдых ${mm}:${ss}` : 'Отдых завершён', timer.name);
    navigator.mediaSession.playbackState = 'playing';

    const duration = timer.duration || 90;
    const elapsed = Math.min(duration, Math.max(0, duration - left));
    if (navigator.mediaSession.setPositionState) {
      navigator.mediaSession.setPositionState({ duration, position: elapsed, playbackRate: 1 });
    }

    if (!navigator.mediaSession._workoutHandlers) {
      navigator.mediaSession._workoutHandlers = true;
      try {
        navigator.mediaSession.setActionHandler('pause', () => stopRest());
        navigator.mediaSession.setActionHandler('stop', () => stopRest());
        navigator.mediaSession.setActionHandler('play', () => {});
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (timer && typeof details.seekTime === 'number') {
            timer.endAt = Date.now() + details.seekTime * 1000;
            timer.alerted = false;
            saveTimer();
            tickTimer();
          }
        });
      } catch (err) { /* часть действий может не поддерживаться */ }
    }

    const audio = ensureSilenceAudio();
    if (audio.paused) audio.play().catch(() => {});
  } catch (err) { /* медиа-плашка недоступна в этом браузере */ }
}

function stopMediaSession(finished) {
  try {
    if (mediaSessionAvailable()) {
      const audio = ensureSilenceAudio();
      audio.pause();
      audio.currentTime = 0;
    }
    if (mediaSessionAvailable()) {
      navigator.mediaSession.metadata = finished && timer ? mediaMetadata('Отдых завершён', timer.name) : null;
      navigator.mediaSession.playbackState = 'none';
      if (navigator.mediaSession.setPositionState) navigator.mediaSession.setPositionState({});
    }
  } catch (err) { /* игнорируем */ }
}

function stopRest(showToast = true) {
  const native = nativeTimer();
  if (timer?.native && native) {
    try { native.stopRest(); } catch (err) { /* ignore */ }
  }
  timer = null;
  saveTimer();
  stopMediaSession(false);
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  renderTimerBanner();
  if (showToast) toast('Таймер остановлен');
}

window.restFinished = function restFinished() {
  if (!timer) return;
  timer.alerted = true;
  timer.endAt = Date.now();
  saveTimer();
  stopMediaSession(true);
  renderTimerBanner();
  if (data.settings.alertType === 'inapp') {
    const base = timer.name ? `${timer.name} — пора продолжать` : 'Пора продолжать тренировку';
    openRestDoneModal(base + restHintText(timer.details), rirPromptModalHtml());
  }
};

// Пауза в веб-таймере и в нативном сервисе — одно состояние.
function restLeftMs() {
  return Math.max(1000, timer?.paused ? timer.leftMs : (timer ? timer.endAt - Date.now() : 0));
}

function pauseRest() {
  if (!timer || timer.paused) return;
  let left = restLeftMs();
  const native = nativeTimer();
  if (timer.native && native && typeof native.pauseRest === 'function') {
    try {
      const result = Number(native.pauseRest());
      if (Number.isFinite(result) && result > 0) left = result;
    } catch (err) { /* сервис мог быть недоступен */ }
  }
  timer.paused = true;
  timer.leftMs = left;
  timer.alerted = false;
  stopMediaSession(false);
  saveTimer();
  renderTimerBanner();
}

function resumeRest() {
  if (!timer || !timer.paused) return;
  let end = Date.now() + timer.leftMs;
  const native = nativeTimer();
  if (timer.native && native && typeof native.resumeRest === 'function') {
    try {
      const result = Number(native.resumeRest());
      if (Number.isFinite(result) && result > 0) end = result;
    } catch (err) { /* сервис мог быть недоступен */ }
  }
  timer.paused = false;
  timer.endAt = end;
  timer.duration = Math.max(1, Math.ceil(timer.leftMs / 1000));
  timer.leftMs = 0;
  timer.alerted = false;
  saveTimer();
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  timerInterval = setInterval(tickTimer, 500);
  setupMediaSession();
  renderTimerBanner();
}

// Состояние из уведомления (Intent из RestTimerService).
window.onRestState = function onRestState(state, endAt, remaining) {
  if (!timer && state !== 'stopped') return;
  if (state === 'stopped') {
    if (timer) {
      timer = null;
      saveTimer();
      stopMediaSession(false);
      if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
      renderTimerBanner();
    }
    return;
  }
  if (state === 'finished') {
    window.restFinished && window.restFinished();
    return;
  }
  if (state === 'paused') {
    timer.paused = true;
    timer.leftMs = Number(remaining) > 0 ? Number(remaining) : Math.max(1000, timer.leftMs);
    timer.alerted = false;
    stopMediaSession(false);
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
    saveTimer();
    renderTimerBanner();
    return;
  }
  if (state === 'resumed') {
    timer.paused = false;
    timer.endAt = Number(endAt) > 0 ? Number(endAt) : Date.now() + timer.leftMs;
    timer.duration = Math.max(1, Math.ceil((Number(remaining) || timer.leftMs) / 1000));
    timer.leftMs = 0;
    timer.alerted = false;
    saveTimer();
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
    timerInterval = setInterval(tickTimer, 500);
    setupMediaSession();
    renderTimerBanner();
  }
};

// Оставлено для старых вызовов нативного кода и тестов.
window.timerStoppedFromNotification = function timerStoppedFromNotification() {
  window.onRestState && window.onRestState('stopped', 0, 0);
};

window.onAndroidBack = function onAndroidBack() {
  if (modalState) { closeModal(); return true; }
  if (ui.view === 'workout') {
    pruneEmptyWorkouts();
    ui.view = 'workouts'; ui.workoutId = null; render(); return true;
  }
  if (ui.view === 'template') { ui.view = 'templates'; ui.templateId = null; render(); return true; }
  if (ui.view !== 'workouts') { ui.view = 'workouts'; render(); return true; }
  return false;
};

function openRestDoneModal(body, extra = '') {
  // Не показываем названия упражнений поверх экрана блокировки.
  if (modalState || (secureMode && !secureUnlocked)) return;
  openModal({
    title: 'Отдых завершён',
    body: `<p>${esc(body)}</p>${extra}`,
    confirmText: 'Продолжить',
    hideCancel: true,
    onConfirm: () => true
  });
}

function serviceWorkerAvailable() {
  // В APK данные живут в WebView и нужен нативный таймер — service worker не регистрируем.
  return !nativeBridge() && 'serviceWorker' in navigator &&
    (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname));
}

function rirPromptModalHtml() {
  if (!timer?.rirTarget?.setId) return '';
  const options = [['0', '0'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4+']];
  return `
    <div class="rir-prompt mt-12">
      <div><b>Сколько повторений осталось до отказа?</b></div>
      <div class="rir-prompt-buttons mt-8">
        ${options.map(([value, label]) => `<button type="button" class="btn btn-soft btn-sm" data-action="rest-rir" data-value="${value}" aria-label="RIR ${label}">${label}</button>`).join('')}
      </div>
      <div class="small muted mt-8">RIR — запас до отказа: 0 — почти отказ, 4+ — легко. Или заполните поле RIR в подходе позже.</div>
    </div>`;
}

function fireAlert() {
  const type = data.settings.alertType;
  const base = timer?.name ? `${timer.name} — пора продолжать` : 'Пора продолжать тренировку';
  const body = base + restHintText(timer?.details);
  try {
    if (type === 'vibration' && navigator.vibrate) navigator.vibrate([200, 120, 200]);
    if (type === 'sound') beep();
    if (type === 'notification') {
      if ('Notification' in window && Notification.permission === 'granted' && serviceWorkerAvailable()) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification('Отдых завершён', { body, icon: 'icon-192.png', tag: 'rest-done' }))
          .catch(() => openRestDoneModal(body, rirPromptModalHtml()));
      } else {
        openRestDoneModal(body, rirPromptModalHtml());
      }
    }
    if (type === 'inapp') openRestDoneModal(body, rirPromptModalHtml());
  } catch (err) {
    openRestDoneModal(body, rirPromptModalHtml());
  }
}


function averageRestFor(workout) {
  const items = workout?.items || [];
  if (!items.length) return data.settings.restSeconds;
  const sum = items.reduce((n, it) => n + (it.restSeconds || data.settings.restSeconds), 0);
  return Math.round(sum / items.length);
}

// Темп хранится в секундах на километр, но вводится и показывается в мин/км.
function paceSeconds(s) {
  const typed = num(s?.paceSecPerKm);
  if (typed !== null && typed > 0) return typed;
  const distance = num(s?.distanceKm), duration = num(s?.durationSec);
  return distance !== null && duration !== null && distance > 0 && duration > 0
    ? duration / distance : null;
}

function setHint(s, type = 'weight') {
  if (!s) return '';
  if (type === 'cardio') {
    const parts = [];
    if ((num(s.durationSec) ?? 0) > 0) parts.push(`${fmtMinutes(s.durationSec)} мин`);
    if ((num(s.speedKmh) ?? 0) > 0) parts.push(`${fmtNum(s.speedKmh)} км/ч`);
    if ((num(s.distanceKm) ?? 0) > 0) parts.push(`${fmtNum(s.distanceKm)} км`);
    const pace = paceSeconds(s);
    if (pace !== null) parts.push(`${fmtMinutes(pace)} мин/км`);
    if ((num(s.inclinePct) ?? 0) > 0) parts.push(`${fmtNum(s.inclinePct)}%`);
    if (s.profile && s.profile !== 'steady') parts.push(cardioProfileLabel(s.profile));
    return parts.join(' · ');
  }
  if (type === 'timed') return withRir(`${fmtNum(s.durationSec)} сек × ${fmtNum(s.reps)}`, s);
  if (type === 'bodyweight') {
    const added = num(s.weight) ?? 0;
    const total = added > 0 && data.settings.bodyWeightKg
      ? ` · всего ${fmtNum(Number(data.settings.bodyWeightKg) + added)} кг` : '';
    return withRir(`${fmtNum(s.reps)} повт.${added > 0 ? ` · +${fmtNum(added)} кг${total}` : ''}`, s);
  }
  return withRir(`${fmtNum(s.weight)}×${fmtNum(s.reps)}`, s);
}

// Относительная сила: (свой вес + добавление) × оценка 1ПМ / свой вес.
// Возвращает null, если свой вес не задан.
function relativeStrength(s, type = 'bodyweight') {
  if (itemType({ type }) !== 'bodyweight') return null;
  const body = Number(data.settings.bodyWeightKg);
  if (!body || body <= 0) return null;
  const added = num(s?.weight) ?? 0;
  return Math.round(oneRepMax({ weight: body + added, reps: s.reps }) / body * 100) / 100;
}

function equipmentLabel(id) {
  return EQUIPMENT.find((e) => e.id === id)?.label || EQUIPMENT[0].label;
}
function exerciseEquipment(it) {
  if (EQUIPMENT.some((e) => e.id === it?.equipment)) return it.equipment;
  return guessEquipment(it?.name, it?.type);
}

// Замена подбирается по тем же мышцам и типу, но с другим оборудованием.
// Сначала идут упражнения библиотеки, затем неотклонённые из каталога.
function replacementOptions(item, group = null) {
  if (!item) return [];
  const currentKey = exerciseKey(item);
  const currentGroups = new Set(itemGroups(item));
  const currentPrimaries = new Set(itemPrimaries(item));
  const currentType = itemType(item);
  const currentEquipment = exerciseEquipment(item);
  const seen = new Set([String(item.name).trim().toLowerCase()]);
  const candidates = [
    ...data.exercises.map((e) => ({
      id: e.id, name: e.name, type: itemType(e), groups: normalizeGroups(e.groups),
      primaries: normalizePrimaries(e.primaries || e.primary, normalizeGroups(e.groups)),
      equipment: exerciseEquipment(e), saved: true
    })),
    ...EXERCISE_CATALOG.filter((e) => !isCatalogDeclined(e.name)).map((e) => ({
      id: null, name: e.name, type: itemType(e), groups: normalizeGroups(e.groups),
      primaries: normalizePrimaries(e.primaries, normalizeGroups(e.groups)),
      equipment: guessEquipment(e.name, e.type), saved: false
    }))
  ];
  return candidates
    .filter((c) => !seen.has(c.name.toLowerCase()) && !seen.has(catalogNameKey(c.name)))
    .filter((c) => !group || c.groups.includes(group) || c.primaries.includes(group))
    .map((c) => {
      const primaryHits = c.primaries.filter((g) => currentPrimaries.has(g)).length;
      const groupHits = c.groups.filter((g) => currentGroups.has(g)).length;
      const score = (primaryHits ? 4 + primaryHits * 2 : 0) + groupHits +
        (c.type === currentType ? 3 : 0) +
        (c.equipment !== currentEquipment && c.equipment !== 'any' ? 2 : 0) +
        (c.saved ? 1 : 0);
      return { ...c, score, primaryHits, groupHits };
    })
    .filter((c) => c.groupHits > 0 || c.primaryHits > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'ru'))
    .slice(0, 10);
}

// Замена упражнения сохраняет подходы (вес, повторы, RIR, теги, длительность),
// заметку, отдых и суперсет-привязки; меняются только поля упражнения.
function replaceItemFromPayload(item, payload, group = null) {
  if (!item || !payload) return false;
  // Если заменяем упражнение из карточки группы, сохраняем его вклад в зачёт
  // этой группы (основная мышца — 1 подход, второстепенная — 0,5).
  const wasPrimary = group ? itemPrimaries(item).includes(group) : false;
  const baseGroups = normalizeGroups(payload.groups);
  const groups = group && !baseGroups.includes(group) ? [...baseGroups, group] : baseGroups;
  const main = [
    ...(Array.isArray(payload.primaries) ? payload.primaries : []),
    payload.primary
  ].filter(Boolean);
  let primaries = normalizePrimaries(main, groups, group || null);
  if (group) {
    if (wasPrimary && !primaries.includes(group)) primaries = [...primaries, group];
    else if (!wasPrimary && primaries.includes(group) && primaries.length > 1) {
      primaries = primaries.filter((g) => g !== group);
    }
  }
  const type = payload.type || itemType(item);
  item.name = payload.name;
  item.exerciseId = payload.id || null;
  item.type = type;
  item.equipment = payload.equipment || guessEquipment(payload.name, type);
  item.groups = groups;
  item.primaries = primaries;
  item.primary = primaries[0] || null;
  if (payload.groupsManual === true || baseGroups.length === 0) item.groupsManual = payload.groupsManual === true;
  if (type === 'cardio') {
    item.sets.forEach((s) => {
      s.durationSec = s.durationSec ?? '';
      s.speedKmh = s.speedKmh ?? null;
      s.inclinePct = s.inclinePct ?? null;
      s.profile = s.profile || 'steady';
    });
  }
  recordExerciseUse(exerciseKey(item));
  return true;
}

function monthKey(date) { return String(date || '').slice(0, 7); }
function monthLabel(key) {
  const d = parseDate(`${monthKey(key)}-01`);
  const label = d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

// Отсчёт тренировки начинается с первого записанного подхода — отдельное
// нажатие «Начать» больше не требуется, но остаётся доступным.
function ensureWorkoutStarted(w) {
  if (!w || w.startedAt || w.finishedAt) return false;
  w.startedAt = new Date().toISOString();
  w.finishedAt = null;
  w.durationSec = null;
  return true;
}

function recordExerciseUse(key) {
  if (!key) return;
  data.recentExerciseKeys = [key, ...(data.recentExerciseKeys || []).filter((k) => k !== key)].slice(0, 12);
}

function setHasValue(s) {
  return (num(s?.weight) ?? 0) > 0 || (num(s?.reps) ?? 0) > 0 ||
    (num(s?.durationSec) ?? 0) > 0 || (num(s?.speedKmh) ?? 0) > 0 ||
    (num(s?.inclinePct) ?? 0) > 0 ||
    (num(s?.distanceKm) ?? 0) > 0 || (num(s?.paceSecPerKm) ?? 0) > 0 ||
    Boolean(s?.profile && s.profile !== 'steady');
}

function applyProgressionToItem(w, item, prog) {
  if (!w || !item || !prog) return 0;
  let changed = 0;
  item.sets.forEach((s) => {
    // Подсказка заполняет только пустые подходы: уже записанный факт не перетираем.
    if (isWarmup(s) || (num(s.weight) ?? 0) > 0) return;
    s.weight = prog.suggested;
    if (!num(s.reps)) s.reps = prog.range.min;
    changed++;
  });
  if (changed) {
    ensureWorkoutStarted(w);
    recordExerciseUse(exerciseKey(item));
  }
  return changed;
}

function fillPreviousIntoItem(w, item) {
  if (!w || !item) return 0;
  const prevItem = lastItemFor(exerciseKey(item), w.id, w.date);
  const prevSets = (prevItem?.sets || []).filter((s) => !isWarmup(s) && setHasValue(s));
  if (!prevSets.length) return 0;
  const type = itemType(item);
  prevSets.forEach((prev, i) => {
    const set = item.sets[i] || { ...blankSet(type), goal: item.sets[item.sets.length - 1]?.goal || null };
    set.weight = prev.weight ?? '';
    set.reps = prev.reps ?? '';
    set.durationSec = prev.durationSec ?? null;
    set.speedKmh = prev.speedKmh ?? null;
    set.inclinePct = prev.inclinePct ?? null;
    set.distanceKm = prev.distanceKm ?? null;
    set.paceSecPerKm = prev.paceSecPerKm ?? null;
    set.profile = prev.profile || (isCardioType(item) ? 'steady' : null);
    // RIR всегда относится к новой попытке и не копируется.
    set.rir = '';
    set.tag = setTag(prev) === 'warmup' ? 'normal' : setTag(prev);
    if (!item.sets.includes(set)) item.sets.push(set);
  });
  ensureWorkoutStarted(w);
  recordExerciseUse(exerciseKey(item));
  return prevSets.length;
}

// Показываем реально следующий подход, а не тот, что только что ввели.
function nextSetHint(item, set) {
  const sets = item?.sets || [];
  const index = set ? sets.indexOf(set) : sets.length - 1;
  const type = itemType(item);
  if (index < 0) return setHint(sets[sets.length - 1], type);
  return setHint(sets[index + 1], type);
}

function restDetails(item, set, workout) {
  return {
    // Это среднее настроек отдыха по упражнениям, а не среднее фактических пауз.
    avgRest: averageRestFor(workout || getWorkout(ui.workoutId)),
    next: nextSetHint(item, set),
    current: setHint(set || item?.sets[item.sets.length - 1], itemType(item))
  };
}

function filledSets(item) {
  return (item?.sets || []).filter((s) => !isWarmup(s) &&
    ((num(s.reps) ?? 0) > 0 || (num(s.durationSec) ?? 0) > 0)).length;
}

// Единая точка запуска отдыха: у суперсета пара делит один отдых,
// который стартует только после подхода второго упражнения.
function startRestForSet(item, set, workout) {
  const target = {
    workoutId: workout?.id || ui.workoutId,
    itemId: item?.id || null,
    setId: set?.id || null
  };
  const partner = supersetPartner(workout?.items, item);
  if (partner) {
    const first = item.supersetSlot === 'B' ? partner : item;
    const second = item.supersetSlot === 'B' ? item : partner;
    if (filledSets(second) < filledSets(first)) {
      toast(`Суперсет: теперь «${second.name}». Отдых после пары.`, 'success');
      return false;
    }
    startRest(first.restSeconds || data.settings.restSeconds,
      `${first.name} + ${second.name}`, restDetails(first, set, workout), target);
    return true;
  }
  startRest(item.restSeconds || data.settings.restSeconds, item.name || '',
    restDetails(item, set, workout), target);
  return true;
}

function restHintText(details) {
  if (details?.next) return ` Следующий подход: ${details.next}.`;
  if (details?.current) return ` Введённый подход: ${details.current}.`;
  return '';
}

function rirPromptHtml() {
  if (!timer?.rirTarget?.setId) return '';
  const options = [['0', '0'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4+']];
  return `
    <div class="rir-prompt mt-8">
      <div class="small">Сколько повторений осталось до отказа?</div>
      <div class="rir-prompt-buttons mt-8">
        ${options.map(([value, label]) => `<button type="button" class="rir-chip" data-action="rest-rir" data-value="${value}" aria-label="RIR ${label}">${label}</button>`).join('')}
      </div>
      <div class="small muted mt-8">RIR — запас до отказа: 0 — почти отказ, 4+ — легко.</div>
    </div>`;
}

function startRest(seconds, name, details = {}, rirTarget = null) {
  const secs = Math.min(600, Math.max(10, Math.round(seconds)));
  ensureAudio();
  const startedAt = Date.now();
  const native = nativeTimer();
  let endAt = startedAt + secs * 1000;
  let useNative = false;

  if (native) {
    try {
      const payload = JSON.stringify({
        avgRest: details.avgRest || data.settings.restSeconds,
        next: details.next || '',
        current: details.current || ''
      });
      const result = Number(native.startRest(secs, name || '', data.settings.alertType, payload));
      if (Number.isFinite(result) && result > 0) { endAt = result; useNative = true; }
    } catch (err) { /* fallback на веб-таймер */ }
  }

  timer = {
    endAt, startedAt, name: name || '', duration: secs,
    alerted: false, native: useNative, details, rirTarget,
    paused: false, leftMs: 0
  };
  saveTimer();
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(tickTimer, 500);
  renderTimerBanner();
  if (!useNative) setupMediaSession();
  toast(`Отдых ${secs} сек`);
}

function syncNativeTimer() {
  if (!timer || !timer.native) return;
  const native = nativeTimer();
  if (!native || typeof native.getEndAt !== 'function') return;
  try {
    const isPaused = typeof native.isRestPaused === 'function' && native.isRestPaused();
    const remaining = typeof native.getRestRemainingMs === 'function'
      ? Number(native.getRestRemainingMs()) : 0;

    if (isPaused) {
      if (!timer.paused || (Number.isFinite(remaining) && Math.abs(remaining - timer.leftMs) > 1000)) {
        timer.paused = true;
        timer.leftMs = Number.isFinite(remaining) && remaining > 0
          ? remaining : Math.max(1000, timer.leftMs || 1000);
        timer.alerted = false;
        stopMediaSession(false);
        if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
        saveTimer();
      }
      renderTimerBanner();
      return;
    }

    if (timer.paused) {
      timer.paused = false;
      timer.leftMs = 0;
      stopMediaSession(false);
    }

    const end = Number(native.getEndAt());
    if (!Number.isFinite(end) || end <= 0 || Math.abs(end - timer.endAt) < 1000) {
      if (timer.paused) renderTimerBanner();
      return;
    }
    timer.endAt = end;
    timer.duration = Math.max(1, Math.round((end - Date.now()) / 1000));
    saveTimer();
    if (Date.now() >= end) tickTimer();
    else {
      if (timerInterval) clearInterval(timerInterval);
      timerInterval = setInterval(tickTimer, 500);
    }
    renderTimerBanner();
  } catch (err) { /* нативный мост мог быть недоступен */ }
}

function tickTimer() {
  if (!timer) return;
  if (timer.paused) { renderTimerBanner(); return; }
  if (Date.now() >= timer.endAt) {
    if (!timer.alerted) {
      timer.alerted = true;
      saveTimer();
      stopMediaSession(true);
      if (!timer.native) fireAlert();
    }
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  } else {
    setupMediaSession();
  }
  renderTimerBanner();
}

/* ---------- Выбор упражнения ---------- */

function pickerExerciseGroups(e) {
  const own = normalizeGroups(e.groups);
  if (own.length || e.groupsManual === true) return own;
  return groupsForExercise(e.name).groups;
}

function updatePickerList(query) {
  const list = $('#pick-list');
  if (!list) return;
  const q = query.trim().toLowerCase();
  const items = data.exercises
    .filter((e) => e.name.toLowerCase().includes(q) &&
      matchesGroupFilter(pickerExerciseGroups(e), ui.pickerGroupFilter))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  list.innerHTML = items.length
    ? items.map((e) => `
      <button type="button" data-action="pick-exercise" data-id="${e.id}">
        <span class="row-between"><span>${ic('dumbbell', 'sm')} ${esc(e.name)}</span></span>
        <span class="row wrap mt-4">${groupChips(e.groups, e.primaries || e.primary, 'tiny-chip')}</span>
      </button>`).join('')
    : `<div class="small muted center" style="padding:14px">Ничего не найдено</div>`;
}

function openExercisePicker(onPick, options = {}) {
  const fixedGroup = options.group && GROUP_LABELS[options.group] ? options.group : null;
  ui.pickerGroupFilter = fixedGroup || 'all';
  openModal({
    title: options.title || (fixedGroup ? `Упражнение на: ${groupLabel(fixedGroup)}` : 'Добавить упражнение'),
    body: `
      <input type="text" id="pick-name" placeholder="Новое упражнение (если нет в списке)" data-focus-key="pick-name">
      <label class="check mt-8"><input type="checkbox" id="pick-save" checked> Сохранить новое название в мои упражнения</label>
      <details class="mt-12">
        <summary class="small">Группа мышц для нового упражнения</summary>
        <div class="small muted mt-8 mb-8">Если программа не знает упражнение, отметьте группы сами — иначе останется «Без группы».</div>
        ${groupEditorHtml(fixedGroup ? [fixedGroup] : [])}
      </details>
      ${fixedGroup ? `<div class="small muted mt-16 mb-8">Показаны упражнения на группу «${esc(groupLabel(fixedGroup))}». Можно выбрать другое оборудование или добавить своё.</div>` : `
        <div class="small muted mt-16 mb-8">Или выберите из сохранённых:</div>
        ${groupFilterChips(ui.pickerGroupFilter, 'picker-group-filter')}`}
      <input type="search" id="pick-search" class="mt-8" placeholder="Поиск по названиям" data-focus-key="pick-search">
      <div id="pick-list" class="picker-list"></div>`,
    confirmText: 'Добавить',
    onConfirm: (root) => {
      const nameInput = $('#pick-name', root);
      const name = nameInput ? nameInput.value.trim() : '';
      if (!name) { toast('Введите название или выберите из списка', 'error'); return false; }
      const saveNew = $('#pick-save', root).checked;
      const chosen = readGroupEditor(root);
      const existing = data.exercises.find((e) => e.name.toLowerCase() === name.toLowerCase());
      const exact = existing ? null : catalogByName(name);
      let id = existing ? existing.id : null;
      const chosenFields = existing ? groupFieldsFor(existing)
        : (exact && !chosen.groups.length && !chosen.groupsManual ? catalogFields(exact) : chosen);
      let groups = [...chosenFields.groups];
      let primaries = [...chosenFields.primaries];
      if (fixedGroup && !groups.includes(fixedGroup)) groups.push(fixedGroup);
      if (fixedGroup && !primaries.length) primaries = [fixedGroup];
      const finalFields = {
        ...chosenFields, groups, primaries, primary: primaries[0] || null,
        groupsManual: chosenFields.groupsManual || (fixedGroup && !chosenFields.groups.length)
      };
      if (!id && saveNew) {
        const ex = {
          id: uid(), name, createdAt: dateStr(), type: exact?.type || 'weight',
          ...finalFields,
          groupsManual: chosen.groupsManual || (!groups.length && !exact)
        };
        data.exercises.push(ex);
        id = ex.id;
        saveData();
      }
      onPick({
        id, name,
        ...finalFields,
        equipment: id ? exerciseEquipment(getExercise(id)) : guessEquipment(name, exact?.type || 'weight'),
        type: existing ? itemType(existing) : (exact?.type || 'weight'),
        groupsManual: finalFields.groupsManual
      });
      return true;
    },
    onPick: (exerciseId) => {
      const ex = getExercise(exerciseId);
      if (!ex) return false;
      const fields = groupFieldsFor(ex);
      if (fixedGroup && !fields.groups.includes(fixedGroup)) {
        fields.groups = [...fields.groups, fixedGroup];
        fields.primaries = fields.primaries.length ? fields.primaries : [fixedGroup];
        fields.primary = fields.primaries[0] || null;
      }
      onPick({
        id: ex.id,
        name: ex.name,
        type: itemType(ex),
        equipment: exerciseEquipment(ex),
        ...fields
      });
      return true;
    }
  });
  updatePickerList('');
}

/* ---------- Экспорт / импорт ---------- */

function backupFile() {
  const json = JSON.stringify(data, null, 2);
  return new File([json], `workout-backup-${dateStr()}.json`, { type: 'application/json' });
}

function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function csvEscape(value) {
  const s = value == null ? '' : String(value);
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csvPlanFields(w) {
  const targets = normalizeGroupTargets(w?.planGroupTargets);
  const keys = MUSCLE_GROUPS.map((g) => g.id).filter((id) => targets[id]);
  if (!keys.length) return ['', '', ''];
  const { done } = workoutGroupProgress(w);
  const fmt = (n) => String(Math.round((Number(n) || 0) * 100) / 100);
  return [
    w.planGroupName || '',
    keys.map((id) => `${id}=${targets[id]}`).join('|'),
    keys.map((id) => `${id}=${fmt(done[id])}`).join('|')
  ];
}

function buildCsv() {
  const rows = [CSV_COLUMNS.join(';')];
  data.workouts.forEach((w) => {
    let emitted = false;
    const planFields = csvPlanFields(w);
    w.items.forEach((it) => {
      const sets = it.sets && it.sets.length ? it.sets : [null];
      sets.forEach((s) => {
        rows.push([
          w.date,
          it.name,
          it.exerciseId || '',
          itemType(it),
          normalizeGroups(it.groups).join('|'),
          itemPrimaries(it).join('|'),
          it.primary || '',
          s ? (s.weight ?? '') : '',
          s ? (s.reps ?? '') : '',
          s ? (s.durationSec ?? '') : '',
          s ? setTag(s) : 'normal',
          it.restSeconds ?? '',
          it.note || '',
          w.notes || '',
          w.durationSec ?? '',
          w.startedAt || '',
          w.finishedAt || '',
          s ? (s.rir ?? '') : '',
          s ? (s.speedKmh ?? '') : '',
          s ? (s.inclinePct ?? '') : '',
          s ? (s.distanceKm ?? '') : '',
          s ? (s.paceSecPerKm ?? '') : '',
          s ? (s.profile ?? '') : '',
          exerciseEquipment(it),
          ...planFields
        ].map(csvEscape).join(';'));
        emitted = true;
      });
    });
    if (!emitted) {
      rows.push([
        w.date, '', '', 'weight', '', '', '', '', '', '', '', '', '', w.notes || '',
        w.durationSec ?? '', w.startedAt || '', w.finishedAt || '', '', '', '', '', '', '', 'any',
        ...planFields
      ].map(csvEscape).join(';'));
    }
  });
  // BOM помогает Excel сразу понять UTF-8 и кириллицу.
  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

function csvFile() {
  return new File([buildCsv()], `workout-tracker-${dateStr()}.csv`,
    { type: 'text/csv;charset=utf-8' });
}

function parseCsv(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] || '';
  const comma = (firstLine.match(/,/g) || []).length;
  const semicolon = (firstLine.match(/;/g) || []).length;
  const delim = semicolon >= comma ? ';' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') { quoted = true; continue; }
    if (ch === delim) { row.push(cell); cell = ''; continue; }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => String(x).trim())) rows.push(row);
      row = [];
      continue;
    }
    cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    if (row.some((x) => String(x).trim())) rows.push(row);
  }
  if (!rows.length) return [];
  const header = rows[0].map((x) => String(x).trim().toLowerCase());
  if (header.indexOf('date') < 0 || header.indexOf('exercise') < 0) {
    throw new Error('В CSV нужны колонки date и exercise');
  }
  return rows.slice(1).map((r) => {
    const obj = {};
    header.forEach((name, i) => { if (name) obj[name] = r[i] ?? ''; });
    return obj;
  });
}

function csvNumber(value) {
  const n = Number(String(value ?? '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : null;
}
function csvTag(value) {
  const tag = String(value ?? '').trim().toLowerCase();
  return SET_TAGS.some((t) => t.id === tag) ? tag : 'normal';
}
function csvIso(value) {
  const ms = Date.parse(String(value ?? ''));
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function parseCsvWorkouts(text) {
  const rows = parseCsv(text);
  const byDate = new Map();
  rows.forEach((r) => {
    const date = String(r.date ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    let workout = byDate.get(date);
    if (!workout) {
      workout = {
        id: uid(), date, notes: '', items: [],
        startedAt: null, finishedAt: null, durationSec: null
      };
      byDate.set(date, workout);
    }
    if (!workout.notes && r.workout_note) workout.notes = String(r.workout_note);
    if (!workout.startedAt) workout.startedAt = csvIso(r.started_at);
    if (!workout.finishedAt) workout.finishedAt = csvIso(r.finished_at);
    if (workout.durationSec === null) {
      const sec = csvNumber(r.duration_sec);
      if (sec !== null && sec > 0) workout.durationSec = Math.round(sec);
    }

    const name = String(r.exercise ?? '').trim();
    if (!name) return;
    const exerciseId = String(r.exercise_id ?? '').trim();
    let item = workout.items.find((it) => exerciseId
      ? it.exerciseId === exerciseId : it.name.toLowerCase() === name.toLowerCase());
    if (!item) {
      const groups = normalizeGroups(String(r.groups ?? '').split('|').map((x) => x.trim()));
      // Новый файл хранит все основные мышцы; старый — одну в primary_group.
      const primarySource = String(r.primary_groups ?? '').trim()
        ? String(r.primary_groups).split('|').map((x) => x.trim())
        : String(r.primary_group ?? '').trim();
      const primaries = normalizePrimaries(primarySource, groups);
      const rest = csvNumber(r.rest_sec);
      item = {
        id: uid(),
        exerciseId: exerciseId || null,
        name,
        type: itemType({ type: r.type }),
        note: String(r.item_note ?? ''),
        restSeconds: rest !== null && rest > 0 ? Math.round(rest) : null,
        groups,
        primaries,
        primary: primaries[0] || null,
        sets: []
      };
      workout.items.push(item);
    }
    const setDuration = csvNumber(r.set_duration_sec);
    const speed = csvNumber(r.speed_kmh);
    const incline = csvNumber(r.incline_pct);
    const distance = csvNumber(r.distance_km);
    const pace = csvNumber(r.pace_sec_per_km);
    item.sets.push({
      id: uid(),
      weight: String(r.weight ?? ''),
      reps: String(r.reps ?? ''),
      goal: null,
      rir: normalizeRir(r.rir) ?? '',
      durationSec: setDuration !== null ? Math.max(0, Math.round(setDuration)) : null,
      speedKmh: speed !== null ? Math.max(0, speed) : null,
      inclinePct: incline !== null ? Math.max(0, incline) : null,
      distanceKm: distance !== null ? Math.max(0, distance) : null,
      paceSecPerKm: pace !== null ? Math.max(0, pace) : null,
      profile: itemType(item) === 'cardio'
        ? (CARDIO_PROFILES.some((p) => p.id === r.cardio_profile) ? r.cardio_profile : 'steady')
        : null,
      tag: csvTag(r.tag)
    });
    const equipment = String(r.equipment ?? '').trim().toLowerCase();
    if (EQUIPMENT.some((e) => e.id === equipment)) item.equipment = equipment;
  });
  return Array.from(byDate.values());
}

function exportCsv(share) {
  const text = buildCsv();
  const file = new File([text], `workout-tracker-${dateStr()}.csv`,
    { type: 'text/csv;charset=utf-8' });
  const bridge = nativeBridge();
  if (bridge) {
    const method = share ? 'shareCsvBackup' : 'createCsvBackup';
    if (typeof bridge[method] === 'function') {
      try {
        bridge[method](text, file.name);
        toast(share
          ? 'CSV передан в Android — выберите, куда отправить'
          : 'Выберите место, куда сохранить CSV');
        return;
      } catch (err) { /* fallback на скачивание */ }
    }
  }
  if (share && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
    navigator.share({ files: [file], title: 'Дневник тренировок — CSV' }).catch((err) => {
      if (err.name !== 'AbortError') downloadFile(file);
    });
    return;
  }
  downloadFile(file);
  toast('CSV сохранён');
}

function handleCsvImport(text) {
  let imported;
  try { imported = parseCsvWorkouts(text); }
  catch (err) { toast(err.message || 'Не удалось прочитать CSV', 'error'); return; }
  if (!imported.length) {
    toast('В CSV нет строк с датой и упражнением', 'error');
    return;
  }
  const sets = imported.reduce((n, w) => n +
    w.items.reduce((m, it) => m + it.sets.length, 0), 0);
  openModal({
    title: 'Добавить тренировки из CSV?',
    body: `<p>В файле: ${imported.length} ${plural(imported.length, ['тренировка', 'тренировки', 'тренировок'])}, ${sets} ${plural(sets, ['подход', 'подхода', 'подходов'])}. Они будут <b>добавлены</b> к текущим, существующие тренировки не изменятся.</p>
      <p class="small muted">Для полного восстановления используйте резервную копию JSON.</p>`,
    confirmText: 'Добавить',
    extraActions: [{ label: 'Скачать текущую копию JSON', onClick: () => exportData(false) }],
    onConfirm: () => {
      if (!secureMode) {
        try { localStorage.setItem(BACKUP_KEY, JSON.stringify(data)); } catch (err) { /* ignore */ }
      }
      data.workouts.push(...imported);
      saveData();
      ui.view = 'workouts';
      ui.workoutId = null;
      ui.progressExerciseId = null;
      render();
      toast(`Добавлено ${imported.length} ${plural(imported.length, ['тренировка', 'тренировки', 'тренировок'])}`, 'success');
      return true;
    }
  });
}

function exportData(share) {
  const file = backupFile();
  const bridge = nativeBridge();
  if (bridge) {
    // «Скачать файл» в APK сохраняет через системный ACTION_CREATE_DOCUMENT,
    // «Поделиться» — через ACTION_SEND. WebView/браузер используют скачивание.
    const method = share ? 'shareBackup' : 'createBackup';
    if (typeof bridge[method] === 'function') {
      try {
        bridge[method](JSON.stringify(data, null, 2), file.name);
        toast(share
          ? 'Файл передан в Android — выберите, куда сохранить'
          : 'Выберите место, куда сохранить копию');
        return;
      } catch (err) { /* fallback на скачивание */ }
    }
  }
  if (share && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
    navigator.share({ files: [file], title: 'Резервная копия тренировок' }).catch((err) => {
      if (err.name !== 'AbortError') downloadFile(file);
    });
    return;
  }
  downloadFile(file);
  toast('Файл сохранён — отправьте его себе, например в Telegram');
}

function hasImportBackup() {
  if (secureMode) return false;
  try { return localStorage.getItem(BACKUP_KEY) !== null; } catch (err) { return false; }
}

function handleImport(text) {
  let parsed;
  try { parsed = JSON.parse(text); }
  catch (err) { toast('Не удалось прочитать файл', 'error'); return; }
  if (!parsed || !Array.isArray(parsed.workouts) || !Array.isArray(parsed.exercises)) {
    toast('Похоже, это не резервная копия приложения', 'error');
    return;
  }
  const restored = normalizeData(parsed);
  openModal({
    title: 'Восстановить данные?',
    body: `<p>В файле: ${restored.workouts.length} ${plural(restored.workouts.length, ['тренировка', 'тренировки', 'тренировок'])}, ${restored.exercises.length} ${plural(restored.exercises.length, ['упражнение', 'упражнения', 'упражнений'])}. Текущие данные будут заменены.</p>
      <p class="small muted">Перед заменой текущие данные будут автоматически сохранены в этом приложении — их можно вернуть кнопкой «Отменить импорт» в настройках.</p>`,
    confirmText: 'Заменить',
    danger: true,
    extraActions: [{ label: 'Скачать текущую копию', onClick: () => exportData(false) }],
    onConfirm: () => {
      // Предыдущие данные не теряются даже если пользователь не скачал файл.
      if (!secureMode) {
        try { localStorage.setItem(BACKUP_KEY, JSON.stringify(data)); } catch (err) { /* ignore */ }
      }
      data = restored;
      saveData();
      stopMediaSession(false);
      timer = null;
      saveTimer();
      ui.view = 'workouts';
      ui.workoutId = null;
      ui.progressExerciseId = null;
      render();
      toast('Данные восстановлены', 'success');
      return true;
    }
  });
}

/* ---------- Замеры: ввод и фото ---------- */

function clampMeasureValue(field, value) {
  const n = num(value);
  if (n === null) return null;
  const max = field === 'fat' ? 100 : field === 'weight' ? 1000 : 300;
  return Math.min(max, Math.round(n * 10) / 10);
}

function saveMeasurementFromForm() {
  const date = $('#measure-date')?.value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) { toast('Укажите дату замера', 'error'); return; }
  const editingEntry = ui.editingMeasurementId
    ? data.measurements.entries.find((e) => e.id === ui.editingMeasurementId) : null;
  const type = editingEntry
    ? (MEASUREMENT_ROUTINE_IDS.includes(editingEntry.type) ? editingEntry.type : 'body')
    : (MEASUREMENT_ROUTINE_IDS.includes(ui.measurementType) ? ui.measurementType : 'weight');
  const routine = measurementRoutine(type);
  const fieldIds = routine.fields;
  const list = data.measurements.entries;
  // Повторная запись в тот же день и тот же режим обновляет её, а не плодит строки.
  const target = editingEntry || list.find((e) => e.date === date && (e.type || 'body') === type);
  const entry = target ? { ...target, date, type } : {
    id: uid(), date, type, notes: '',
    ...Object.fromEntries(MEASURE_FIELDS.map((f) => [f.id, null]))
  };
  let filled = 0;
  fieldIds.forEach((fieldId) => {
    const value = clampMeasureValue(fieldId, $(`#measure-${fieldId}`)?.value);
    if (value !== null) { entry[fieldId] = value; filled++; }
  });
  const notes = ($('#measure-notes')?.value || '').trim().slice(0, 1000);
  if (notes) entry.notes = notes;
  if (!filled && !notes && !target) { toast('Заполните хотя бы одно поле или заметку', 'error'); return; }
  if (target) list[list.indexOf(target)] = entry;
  else list.push(entry);
  list.sort((a, b) => a.date.localeCompare(b.date));
  const editing = !!ui.editingMeasurementId;
  ui.editingMeasurementId = null;
  ui.measurementType = type;
  saveData();
  render();
  toast(editing ? 'Замер обновлён' : 'Замер сохранён', 'success');
}

function photoById(id) { return data.measurements.photos.find((p) => p.id === id); }

function openPhotoDialog(dataUrl, photoId = null) {
  const photo = photoId ? photoById(photoId) : null;
  if (photoId && !photo) return;
  openModal({
    title: photo ? 'Изменить фото' : 'Новое фото',
    body: `
      <img class="modal-photo" src="${dataUrl}" alt="Предпросмотр фото">
      <label class="field mt-12"><span>Название</span>
        <input type="text" id="photo-label" maxlength="60" value="${esc(photo?.label || 'Фото')}">
      </label>
      <label class="field"><span>Дата</span>
        <input type="date" id="photo-date" value="${esc(photo?.date || dateStr())}">
      </label>
      <label class="field"><span>Заметка</span>
        <textarea id="photo-note" maxlength="500" placeholder="Например: спереди, расслабленно">${esc(photo?.note || '')}</textarea>
      </label>`,
    confirmText: photo ? 'Сохранить' : 'Добавить',
    onConfirm: (root) => {
      const date = $('#photo-date', root)?.value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) { toast('Укажите дату фото', 'error'); return false; }
      const label = ($('#photo-label', root)?.value || '').trim().slice(0, 60) || 'Фото';
      const note = ($('#photo-note', root)?.value || '').trim().slice(0, 500);
      if (photo) {
        photo.date = date; photo.label = label; photo.note = note;
      } else {
        data.measurements.photos.push({ id: uid(), date, label, note, dataUrl });
        data.measurements.photos.sort((a, b) => a.date.localeCompare(b.date));
      }
      saveData();
      render();
      toast(photo ? 'Фото обновлено' : 'Фото добавлено', 'success');
      return true;
    }
  });
}

function compressPhoto(dataUrl) {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') { resolve(dataUrl); return; }
    let canvas;
    try {
      canvas = document.createElement('canvas');
      if (!canvas.getContext) { resolve(dataUrl); return; }
    } catch (err) { resolve(dataUrl); return; }
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 1400;
        const scale = Math.min(1, maxSide / Math.max(img.width || 0, img.height || 0));
        const w = Math.max(1, Math.round((img.width || 1) * scale));
        const h = Math.max(1, Math.round((img.height || 1) * scale));
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(dataUrl); return; }
        ctx.drawImage(img, 0, 0, w, h);
        let out = canvas.toDataURL('image/jpeg', 0.78);
        if (out.length > MAX_PHOTO_STORED) out = canvas.toDataURL('image/jpeg', 0.62);
        resolve(out.length < dataUrl.length ? out : dataUrl);
      } catch (err) { resolve(dataUrl); }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function handlePhotoFile(file) {
  if (!file) return;
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type || '')) {
    toast('Нужен файл изображения PNG, JPEG, WebP или GIF', 'error');
    return;
  }
  if (file.size > MAX_PHOTO_SOURCE) { toast('Фото слишком большое — выберите файл до 15 МБ', 'error'); return; }
  if (data.measurements.photos.length >= MAX_PHOTOS) {
    toast(`Можно хранить не больше ${MAX_PHOTOS} фотографий`, 'error');
    return;
  }
  const reader = new FileReader();
  reader.onload = async () => {
    let dataUrl = String(reader.result || '');
    if (!/^data:image\//.test(dataUrl)) { toast('Не удалось прочитать фото', 'error'); return; }
    if (dataUrl.length > 200 * 1024) {
      try { dataUrl = await compressPhoto(dataUrl); } catch (err) { /* оставляем оригинал */ }
    }
    if (dataUrl.length > MAX_PHOTO_STORED) {
      toast('Не удалось сжать фото до безопасного размера', 'error');
      return;
    }
    openPhotoDialog(dataUrl);
  };
  reader.onerror = () => toast('Не удалось прочитать фото', 'error');
  reader.readAsDataURL(file);
}

/* ---------- Обработка действий ---------- */

function handleAction(action, el) {
  const id = el.dataset.id;
  const w = getWorkout(ui.workoutId);

  switch (action) {
    case 'nav':
      if (ui.view === 'measurements' && el.dataset.view !== 'measurements') ui.editingMeasurementId = null;
      if (ui.view === 'workout' && el.dataset.view !== 'workout') {
        pruneEmptyWorkouts();
        if (ui.workoutId && !getWorkout(ui.workoutId)) ui.workoutId = null;
      }
      ui.view = el.dataset.view;
      render();
      break;

    case 'new-workout': {
      const nw = { id: uid(), date: dateStr(), notes: '', warmup: { enabled: false, done: [], items: [] }, items: [] };
      data.workouts.push(nw);
      saveData();
      ui.workoutId = nw.id;
      ui.view = 'workout';
      render();
      break;
    }

    case 'rir-help':
      openRirHelp();
      break;

    case 'rir-tip-dismiss':
      data.settings.rirTipSeen = true;
      saveData();
      render();
      break;

    case 'workout-start': {
      if (!w || w.startedAt) break;
      w.startedAt = new Date().toISOString();
      w.finishedAt = null;
      w.durationSec = null;
      saveData();
      render();
      break;
    }

    case 'workout-finish': {
      if (!w || w.finishedAt) break;
      // Если подходы уже введены, время шло с первого из них — «Начать» не нужно.
      ensureWorkoutStarted(w);
      const now = Date.now();
      const start = new Date(w.startedAt).getTime();
      w.finishedAt = new Date(now).toISOString();
      w.durationSec = Number.isFinite(start) && now > start
        ? Math.max(1, Math.round((now - start) / 1000)) : 0;
      saveData();
      render();
      break;
    }

    case 'workout-reset': {
      if (!w || !w.startedAt) break;
      confirmDialog('Сбросить отсчёт?', 'Время начала и длительность будут удалены.', 'Сбросить', () => {
        const target = getWorkout(ui.workoutId);
        if (!target) return;
        target.startedAt = null;
        target.finishedAt = null;
        target.durationSec = null;
        saveData();
        render();
      });
      break;
    }

    case 'pick-template': {
      if (!data.templates.length) {
        toast('Сначала создайте шаблон', 'error');
        ui.view = 'templates';
        render();
        break;
      }
      openModal({
        title: 'Выберите шаблон',
        body: `<div class="picker-list">${data.templates.map((t) => `<button type="button" data-action="use-template" data-id="${t.id}">${ic('layers', 'sm')} ${esc(t.name)}</button>`).join('')}</div>`,
        confirmText: 'Отмена',
        hideCancel: true,
        onConfirm: () => true
      });
      break;
    }

    case 'open-workout':
      ui.workoutId = id;
      ui.view = 'workout';
      render();
      break;

    case 'open-day': {
      const day = el.dataset.date;
      if (!day || day > dateStr()) break;
      const withData = data.workouts.filter((x) => x.date === day && workoutHasData(x));
      if (!withData.length) { toast('На этот день нет тренировки'); break; }
      const open = (target) => {
        closeModal();
        ui.workoutId = target.id;
        ui.view = 'workout';
        render();
      };
      if (withData.length === 1) { open(withData[0]); break; }
      openModal({
        title: `Тренировки ${day}`,
        body: '<p class="small muted">На этот день несколько тренировок. Выберите нужную.</p>',
        confirmText: 'Закрыть',
        extraActions: withData.map((x, i) => ({
          label: `${i + 1}. ${setsCount(x)} подх. · ${fmtNum(workoutVolume(x))} кг`,
          onClick: () => open(x)
        }))
      });
      break;
    }

    case 'repeat-workout': {
      const src = getWorkout(id);
      if (!src) break;
      const nw = {
        id: uid(),
        date: dateStr(),
        notes: src.notes || '',
        warmup: cloneWarmup(src.warmup),
        items: cloneItemsWithSupersets(src.items.map((it) => ({
          exerciseId: it.exerciseId || null,
          name: it.name,
          type: itemType(it),
          equipment: exerciseEquipment(it),
          note: it.note || '',
          restSeconds: it.restSeconds ?? null,
          ...groupFieldsFor(it),
          supersetId: it.supersetId || null,
          supersetSlot: it.supersetSlot || null,
          sets: it.sets.length
            ? it.sets.map((s) => ({
              id: uid(), weight: s.weight, reps: s.reps,
              rir: '',
              durationSec: s.durationSec ?? null,
              speedKmh: s.speedKmh ?? null, inclinePct: s.inclinePct ?? null,
              distanceKm: s.distanceKm ?? null,
              paceSecPerKm: s.paceSecPerKm ?? null,
              profile: isCardioType(it) ? (s.profile || 'steady') : null,
              goal: s.goal ? { ...s.goal } : null,
              tag: setTag(s)
            }))
            : [blankSet(itemType(it))]
        })))
      };
      data.workouts.push(nw);
      saveData();
      ui.workoutId = nw.id;
      ui.view = 'workout';
      render();
      toast('Тренировка повторена — можно редактировать', 'success');
      break;
    }

    case 'back-to-workouts':
      pruneEmptyWorkouts();
      ui.view = 'workouts';
      ui.workoutId = null;
      render();
      break;

    case 'delete-workout': {
      const target = getWorkout(id);
      if (!target) break;
      confirmDialog('Удалить тренировку?', `Тренировка от ${dayLabel(target.date)} и все её подходы будут удалены.`, 'Удалить', () => {
        data.workouts = data.workouts.filter((x) => x.id !== id);
        saveData();
        if (ui.workoutId === id) { ui.view = 'workouts'; ui.workoutId = null; }
        render();
        toast('Тренировка удалена');
      });
      break;
    }

    case 'start-group-workout':
      openGroupDayEditor(0, { standalone: true });
      break;

    case 'pick-group-exercise': {
      const group = el.dataset.group;
      if (!GROUP_LABELS[group] || !w) break;
      const progress = workoutGroupProgress(w);
      const remaining = Math.max(0, (progress.targets[group] || 3) - (progress.done[group] || 0));
      const sets = Math.max(1, Math.min(5, Math.ceil(remaining || 1)));
      openExercisePicker((payload) => {
        const target = getWorkout(ui.workoutId);
        if (!target) return;
        addWorkoutItem(target, payload, { group, sets });
        saveData();
        render();
      }, { group, title: `Упражнение на: ${groupLabel(group)}` });
      break;
    }

    case 'group-target-inc':
    case 'group-target-dec': {
      if (!w) break;
      const group = el.dataset.group;
      const targets = normalizeGroupTargets(w.planGroupTargets);
      if (!GROUP_LABELS[group] || !targets[group]) break;
      const delta = action === 'group-target-inc' ? 1 : -1;
      targets[group] = Math.max(1, Math.min(20, targets[group] + delta));
      // Меняем только снимок тренировки, исходный план дня не трогаем.
      w.planGroupTargets = targets;
      saveData();
      render();
      break;
    }

    case 'group-target-remove': {
      if (!w) break;
      const group = el.dataset.group;
      const targets = normalizeGroupTargets(w.planGroupTargets);
      if (!targets[group]) break;
      delete targets[group];
      w.planGroupTargets = targets;
      saveData();
      render();
      break;
    }

    case 'group-target-add': {
      if (!w) break;
      const existing = normalizeGroupTargets(w.planGroupTargets);
      openModal({
        title: 'Добавить группу',
        body: `<div class="small muted mb-8">Отметьте мышцы, которые ещё нужно проработать в этой тренировке. По умолчанию — 3 подхода.</div>
          ${dayGroupChipsHtml([])}
          <div class="small muted mt-8" id="day-group-hint">Выберите хотя бы одну группу</div>`,
        confirmText: 'Добавить',
        onConfirm: (root) => {
          const target = getWorkout(ui.workoutId);
          if (!target) return true;
          const chosen = readDayGroupChips(root).filter((g) => !existing[g]);
          if (!chosen.length) { toast('Выберите хотя бы одну новую группу мышц', 'error'); return false; }
          const targets = { ...existing };
          chosen.forEach((g) => { targets[g] = 3; });
          target.planGroupTargets = normalizeGroupTargets(targets);
          saveData();
          render();
          return true;
        }
      });
      updateDayGroupHint();
      break;
    }

    case 'add-exercise':
      if (!w) break;
      openExercisePicker((payload) => {
        const target = getWorkout(ui.workoutId);
        if (!target) return;
        const item = {
          id: uid(),
          exerciseId: payload.id || null,
          name: payload.name,
          type: payload.type || 'weight',
          equipment: payload.equipment || guessEquipment(payload.name, payload.type),
          note: '',
          sets: []
        };
        const prevItem = lastItemFor(exerciseKey(item), w.id, w.date);
        item.type = payload.type || prevItem?.type || 'weight';
        const hint = lastSetFor(exerciseKey(item), w.id, w.date);
        item.note = prevItem?.note || '';
        item.restSeconds = prevItem?.restSeconds ?? null;
        const guessed = groupsForExercise(item.name);
        let groups = normalizeGroups(payload.groups);
        if (!groups.length) groups = normalizeGroups(prevItem?.groups);
        if (!groups.length && !(payload.groupsManual || prevItem?.groupsManual)) {
          groups = guessed.groups;
        }
        const main = [
          ...(Array.isArray(payload.primaries) ? payload.primaries : []),
          payload.primary,
          ...(Array.isArray(prevItem?.primaries) ? prevItem.primaries : []),
          prevItem?.primary,
          ...guessed.primaries
        ].filter(Boolean);
        item.groups = groups;
        item.primaries = normalizePrimaries(main, groups);
        item.primary = item.primaries[0] || null;
        item.groupsManual = groups.length === 0 && (payload.groupsManual || prevItem?.groupsManual === true);
        const templateSet = { ...blankSet(itemType(item)), goal: normalizeGoal(hint) };
        if (isCardioType(item) && !templateSet.goal) {
          // Длительность из каталога — это цель/рецепт, а не выполненный факт.
          templateSet.goal = normalizeGoal({ durationSec: catalogByName(item.name)?.durationSec });
        }
        templateSet.tag = hint ? setTag(hint) : 'normal';
        item.sets.push(templateSet);
        target.items.push(item);
        saveData();
        render();
      });
      break;

    case 'warmup-toggle': {
      const target = ui.view === 'template' ? getTemplate(ui.templateId) : w;
      if (!target) break;
      const current = normalizeWarmup(target.warmup);
      target.warmup = { ...current, enabled: !current.enabled };
      saveData();
      render();
      toast(target.warmup.enabled ? 'Разминка включена' : 'Разминка выключена — данные сохранены', 'success');
      break;
    }

    case 'warmup-all':
    case 'warmup-clear': {
      const target = ui.view === 'template' ? getTemplate(ui.templateId) : w;
      if (!target?.warmup) break;
      target.warmup.done = action === 'warmup-all'
        ? warmupEntries(target.warmup).map((e) => e.id) : [];
      saveData();
      render();
      break;
    }

    case 'warmup-add':
      openModal({
        title: 'Своё упражнение для разминки',
        body: `<label class="field"><span>Название</span><input type="text" id="warmup-name" placeholder="Например, вращение плечевых суставов" data-focus-key="warmup-name"></label>
          <label class="field mt-12"><span>Длительность, минуты</span><input type="text" inputmode="decimal" id="warmup-minutes" value="1" data-focus-key="warmup-minutes"></label>`,
        confirmText: 'Добавить',
        onConfirm: (root) => {
          const name = $('#warmup-name', root)?.value.trim();
          const minutes = num($('#warmup-minutes', root)?.value);
          if (!name) { toast('Введите название', 'error'); return false; }
          if (minutes === null || minutes <= 0 || minutes > 60) {
            toast('Длительность — от 0,1 до 60 минут', 'error');
            return false;
          }
          const target = ui.view === 'template' ? getTemplate(ui.templateId) : getWorkout(ui.workoutId);
          if (!target?.warmup) return false;
          target.warmup.items.push({
            id: uid(), name: name.slice(0, 80), durationSec: Math.max(1, Math.round(minutes * 60))
          });
          saveData();
          render();
          toast('Упражнение разминки добавлено', 'success');
          return true;
        }
      });
      break;

    case 'warmup-remove': {
      const target = ui.view === 'template' ? getTemplate(ui.templateId) : w;
      if (!target?.warmup) break;
      target.warmup.items = (target.warmup.items || []).filter((it) => it.id !== id);
      target.warmup.done = (target.warmup.done || []).filter((doneId) => doneId !== id);
      saveData();
      render();
      break;
    }

    case 'item-more': {
      const item = w?.items.find((it) => it.id === id);
      if (!item) break;
      const actions = [
        ['move-item-up', 'up', 'Переместить выше'],
        ['move-item-down', 'down', 'Переместить ниже'],
        ['superset', 'link', item.supersetId ? 'Разъединить суперсет' : 'Объединить в суперсет'],
        ['edit-item-groups', 'layers', 'Группы мышц'],
        ['remove-exercise', 'trash', 'Убрать упражнение']
      ];
      openModal({
        title: 'Ещё действия',
        body: `<p class="small muted mb-12">${esc(item.name)}</p>
          ${actions.map(([a, icon, label]) => `<button type="button" class="btn btn-soft btn-block mb-8 item-action-btn" data-action="item-extra" data-extra="${a}" data-id="${id}">${ic(icon, 'sm')} ${label}</button>`).join('')}`,
        hideCancel: true,
        confirmText: 'Закрыть'
      });
      break;
    }

    case 'item-extra': {
      // Кнопки лежат в модалке, поэтому возвращаем обработчику настоящий блок
      // упражнения: moveItemInList читает порядок именно из DOM.
      const realAction = el.dataset.extra;
      const itemId = el.dataset.id;
      const block = $$('.exercise-block').find((b) =>
        $$('[data-action="item-more"]', b).some((btn) => btn.dataset.id === itemId));
      closeModal();
      handleAction(realAction, {
        dataset: { id: itemId, action: realAction },
        closest: (sel) => (block && block.matches(sel)) ? block : (block?.closest(sel) || null)
      });
      break;
    }

    case 'move-item-up':
    case 'move-item-down':
      if (w && moveItemInList(w.items, el)) { saveData(); render(); }
      break;

    case 'move-template-item-up':
    case 'move-template-item-down': {
      const tpl = getTemplate(ui.templateId);
      if (tpl && moveItemInList(tpl.items, el)) { saveData(); render(); }
      break;
    }

    case 'move-set-up':
    case 'move-set-down': {
      // Один обработчик для тренировки и шаблона: host берём из текущего экрана.
      const host = ui.view === 'template' ? getTemplate(ui.templateId) : w;
      const item = getItem(host, el.dataset.item);
      if (!item) break;
      const setId = el.dataset.id || el.dataset.set;
      const from = item.sets.findIndex((s) => s.id === setId);
      const step = el.dataset.action.endsWith('down') ? 1 : -1;
      const to = from + step;
      if (from < 0 || to < 0 || to >= item.sets.length) break;
      const [moved] = item.sets.splice(from, 1);
      item.sets.splice(to, 0, moved);
      saveData();
      render();
      break;
    }

    case 'superset':
    case 'superset-template': {
      const inTemplate = el.dataset.action === 'superset-template';
      const target = inTemplate ? getTemplate(ui.templateId) : w;
      const item = target?.items.find((it) => it.id === id);
      if (!item) break;
      if (item.supersetId) {
        confirmDialog('Разъединить суперсет?', 'Общий отдых будет отключён у обоих упражнений.', 'Разъединить', () => {
          clearSuperset(target.items, item);
          saveData();
          render();
          toast('Суперсет разъединён');
        });
        break;
      }
      const others = target.items.filter((it) => it.id !== item.id && !it.supersetId);
      if (!others.length) {
        toast('Добавьте второе упражнение — без него суперсет не создать', 'error');
        break;
      }
      openModal({
        title: 'Суперсет',
        body: `<p class="small muted mb-12">Выберите второе упражнение. Подходы будут чередоваться, а отдых запустится только после пары — с временем первого упражнения.</p>
          ${others.map((it) => `<button type="button" class="btn btn-soft btn-block mb-8" data-action="superset-pick" data-id="${it.id}" style="justify-content:flex-start">${ic('link', 'sm')} ${esc(it.name)}</button>`).join('')}`,
        hideCancel: true,
        confirmText: 'Отмена',
        onPick: (partnerId) => {
          const partner = target.items.find((it) => it.id === partnerId);
          if (!partner) return false;
          pairSuperset(target.items, item, partner);
          saveData();
          render();
          toast(`Суперсет: ${item.name} → ${partner.name}`, 'success');
          return true;
        }
      });
      break;
    }

    case 'remove-exercise':
      if (!w) break;
      confirmDialog('Убрать упражнение?', 'Упражнение и его подходы будут удалены из этой тренировки.', 'Убрать', () => {
        const target = getWorkout(ui.workoutId);
        if (!target) return;
        clearSuperset(target.items, target.items.find((it) => it.id === id));
        target.items = target.items.filter((it) => it.id !== id);
        saveData();
        render();
      });
      break;

    case 'add-set': {
      if (!w) break;
      const item = getItem(w, id);
      if (!item) break;
      const prev = item.sets[item.sets.length - 1] || lastSetFor(exerciseKey(item), w.id, w.date);
      // Факт всегда пустой: копирование повторений мешало автоотдыху и превращало
      // цель шаблона в уже выполненный подход. Цель остаётся только плейсхолдером.
      const set = blankSet(itemType(item));
      set.goal = prev?.goal ? { ...prev.goal } : null;
      item.sets.push(set);
      saveData();
      render();
      break;
    }

    case 'apply-progression': {
      if (!w) break;
      const item = getItem(w, id);
      if (!item) break;
      const prog = progressionFor(item, w);
      if (!prog) { toast('Подсказки пока нет — запишите подход', 'error'); break; }
      const changed = applyProgressionToItem(w, item, prog);
      saveData();
      render();
      toast(`Подставлено ${changed} ${plural(changed, ['вес', 'веса', 'весов'])}: ${prog.bodyweight ? '+' : ''}${fmtNum(prog.suggested)} кг`, 'success');
      break;
    }

    case 'fill-previous': {
      if (!w) break;
      const item = getItem(w, id);
      if (!item) break;
      const changed = fillPreviousIntoItem(w, item);
      saveData();
      render();
      toast(changed ? `Подставлено подходов: ${changed}` : 'Прошлый раз не найден', changed ? 'success' : 'error');
      break;
    }

    case 'find-replacement': {
      if (!w) break;
      const item = getItem(w, id);
      if (!item) break;
      const group = el.dataset.group && GROUP_LABELS[el.dataset.group] ? el.dataset.group : null;
      let options = replacementOptions(item, group);
      if (!options.length) {
        // Подходящей замены нет — открываем полный пикер по группе, где можно выбрать
        // любое упражнение или создать новое. Подходы и заметка сохранятся.
        openExercisePicker((payload) => {
          const target = getWorkout(ui.workoutId);
          if (!target) return;
          const live = getItem(target, id);
          if (!live) return;
          replaceItemFromPayload(live, payload, group);
          saveData();
          render();
          toast(`Заменено на: ${live.name}`, 'success');
        }, {
          group: group || undefined,
          title: group ? `Замена на группу: ${groupLabel(group)}` : 'Заменить упражнение'
        });
        break;
      }
      openModal({
        title: `Замена: ${item.name}`,
        body: `<p class="small muted mb-12">Подобраны упражнения с похожими мышцами и типом. Занятый тренажёр можно заменить на другое оборудование — данные подходов сохранятся.</p>
          <div class="picker-list">${options.map((o) => `
            <button type="button" class="btn btn-soft btn-block" style="justify-content:flex-start;text-align:left" data-action="replacement-pick" data-item="${item.id}" ${group ? `data-group="${group}"` : ''} ${o.id ? `data-id="${o.id}"` : `data-name="${esc(o.name)}"`}>
              ${ic('dumbbell', 'sm')} ${esc(o.name)}
              <span class="small muted">${esc(equipmentLabel(o.equipment))} · ${esc(EXERCISE_TYPES.find((t) => t.id === o.type)?.label || '')}</span>
            </button>`).join('')}</div>
          ${group ? `<button type="button" class="btn btn-ghost btn-block mt-8" data-action="replacement-picker" data-item="${item.id}" data-group="${group}">Выбрать другое упражнение на группу</button>` : ''}`,
        hideCancel: true,
        confirmText: 'Отмена',
        onConfirm: () => true
      });
      break;
    }

    case 'replacement-picker': {
      const itemId = el.dataset.item;
      const group = el.dataset.group && GROUP_LABELS[el.dataset.group] ? el.dataset.group : null;
      openExercisePicker((payload) => {
        const target = getWorkout(ui.workoutId);
        if (!target) return;
        const item = getItem(target, itemId);
        if (!item) return;
        replaceItemFromPayload(item, payload, group);
        saveData();
        render();
        toast(`Заменено на: ${item.name}`, 'success');
      }, {
        group: group || undefined,
        title: group ? `Замена на группу: ${groupLabel(group)}` : 'Заменить упражнение'
      });
      break;
    }

    case 'replacement-pick': {
      const target = getWorkout(ui.workoutId);
      if (!target) break;
      const item = getItem(target, el.dataset.item);
      if (!item) break;
      const existing = el.dataset.id ? getExercise(el.dataset.id) : null;
      const catalog = !existing && el.dataset.name ? catalogByName(el.dataset.name) : null;
      if (!existing && !catalog) break;
      let ex = existing;
      if (!ex && catalog) {
        // Каталог может уже быть в библиотеке под тем же названием — сохраняем связь с ним.
        ex = data.exercises.find((e) => catalogNameKey(e.name) === catalogNameKey(catalog.name)) || null;
        if (!ex) {
          ex = {
            id: uid(), name: catalog.name, createdAt: dateStr(), type: catalog.type || 'weight',
            ...catalogFields(catalog), equipment: guessEquipment(catalog.name, catalog.type)
          };
          data.exercises.push(ex);
        }
      }
      const group = el.dataset.group && GROUP_LABELS[el.dataset.group] ? el.dataset.group : null;
      const payload = ex
        ? {
          id: ex.id, name: ex.name, type: itemType(ex), equipment: exerciseEquipment(ex),
          ...groupFieldsFor(ex)
        }
        : {
          id: null, name: catalog.name, type: itemType(catalog),
          equipment: guessEquipment(catalog.name, itemType(catalog)), ...catalogFields(catalog)
        };
      replaceItemFromPayload(item, payload, group);
      closeModal();
      saveData();
      render();
      toast(`Заменено на: ${item.name}`, 'success');
      break;
    }

    case 'toggle-favorite': {
      const key = el.dataset.key;
      if (!key) break;
      const set = new Set(data.favoriteExercises || []);
      if (set.has(key)) set.delete(key); else set.add(key);
      data.favoriteExercises = [...set];
      recordExerciseUse(key);
      saveData();
      render();
      toast(set.has(key) ? 'Добавлено в избранное' : 'Убрано из избранного', 'success');
      break;
    }

    case 'copy-set': {
      if (!w) break;
      const item = getItem(w, el.dataset.item);
      const set = getSet(item, id);
      if (!item || !set) break;
      const idx = item.sets.findIndex((s) => s.id === set.id);
      // Факт не копируем: новый подход начинается пустым, цель остаётся подсказкой.
      const copy = blankSet(itemType(item));
      copy.goal = set.goal ? { ...set.goal } : null;
      copy.tag = setTag(set);
      item.sets.splice(idx + 1, 0, copy);
      saveData();
      render();
      toast('Добавлен пустой подход с той же целью');
      break;
    }

    case 'delete-set': {
      if (!w) break;
      const item = getItem(w, el.dataset.item);
      if (!item) break;
      const index = item.sets.findIndex((s) => s.id === id);
      if (index < 0) break;
      const removed = item.sets[index];
      confirmDialog('Удалить подход?', 'Подход будет удалён из тренировки.', 'Удалить', () => {
        item.sets.splice(index, 1);
        saveData();
        render();
        toast('Подход удалён', '', {
          label: 'Отменить',
          onClick: () => {
            item.sets.splice(Math.min(index, item.sets.length), 0, removed);
            saveData();
            render();
            toast('Подход восстановлен', 'success');
          }
        });
      });
      break;
    }

    case 'weight-adjust': {
      if (!w) break;
      const item = getItem(w, el.dataset.item);
      const set = getSet(item, id);
      if (!set) break;
      const delta = Number(el.dataset.delta);
      if (!Number.isFinite(delta)) break;
      // Если вес пустой, считаем от предыдущего подхода (или прошлой тренировки),
      // а не «0 + delta» — для разминки так удобнее. Отдых эти кнопки не запускают.
      let base = num(set.weight);
      if (base === null) {
        const idx = item.sets.indexOf(set);
        const prev = item.sets.slice(0, idx).reverse().find((s) => num(s.weight) !== null);
        const hint = lastSetFor(exerciseKey(item), w.id, w.date);
        base = (prev && num(prev.weight) !== null ? num(prev.weight) : null)
          ?? (hint ? num(hint.weight) : null) ?? 0;
      }
      const next = Math.max(0, Math.round((base + delta) * 100) / 100);
      set.weight = next;
      saveData();
      render();
      break;
    }

    case 'rest': {
      const item = w ? getItem(w, el.dataset.item) : null;
      const set = item ? (item.sets.slice().reverse().find((s) => filledSets({ sets: [s] }) > 0) || null) : null;
      const target = {
        workoutId: w?.id || ui.workoutId,
        itemId: item?.id || null,
        setId: set?.id || null
      };
      startRest(Number(el.dataset.seconds) || data.settings.restSeconds, el.dataset.name || '',
        item ? restDetails(item, set, w) : {}, target);
      break;
    }

    case 'save-as-template': {
      if (!w) break;
      openModal({
        title: 'Сохранить как шаблон',
        body: `<label class="field"><span>Название шаблона</span><input type="text" id="tpl-name" value="${esc(dayLabel(w.date))}" data-focus-key="tpl-name"></label>`,
        confirmText: 'Сохранить',
        onConfirm: (root) => {
          const name = $('#tpl-name', root).value.trim();
          if (!name) { toast('Введите название', 'error'); return false; }
          data.templates.push({
            id: uid(),
            name,
            warmup: cloneWarmup(w.warmup),
            items: cloneItemsWithSupersets(w.items.map((it) => ({
              exerciseId: it.exerciseId || null,
              name: it.name,
              type: itemType(it),
              equipment: exerciseEquipment(it),
              note: it.note || '',
              restSeconds: it.restSeconds ?? null,
              ...groupFieldsFor(it),
              supersetId: it.supersetId || null,
              supersetSlot: it.supersetSlot || null,
              sets: it.sets.map((s) => ({
                id: uid(), weight: s.weight, reps: s.reps,
                rir: '',
                durationSec: s.durationSec ?? null,
                speedKmh: s.speedKmh ?? null, inclinePct: s.inclinePct ?? null,
                distanceKm: s.distanceKm ?? null, paceSecPerKm: s.paceSecPerKm ?? null,
                profile: isCardioType(it) ? (s.profile || 'steady') : null,
                goal: s.goal ? { ...s.goal } : null,
                tag: setTag(s)
              }))
            })))
          });
          saveData();
          toast('Шаблон сохранён', 'success');
          return true;
        }
      });
      break;
    }

    case 'add-popular-one': {
      const ex = catalogByName(el.dataset.name);
      if (!ex || isCatalogDeclined(ex.name)) break;
      if (data.exercises.some((x) => catalogNameKey(x.name) === catalogNameKey(ex.name))) {
        toast('Такое упражнение уже есть');
        break;
      }
      data.exercises.push({
        id: uid(), name: ex.name, createdAt: dateStr(), type: ex.type || 'weight',
        ...catalogFields(ex), equipment: guessEquipment(ex.name, ex.type)
      });
      saveData();
      render();
      toast(`Добавлено: ${ex.name}`, 'success');
      break;
    }

    case 'toggle-popular-block': {
      data.showPopularExercises = data.showPopularExercises === false;
      saveData();
      render();
      toast(data.showPopularExercises
        ? 'Блок популярных упражнений показан'
        : 'Блок популярных упражнений скрыт — вернуть можно кнопкой «Показать популярные»', 'success');
      break;
    }

    case 'decline-popular': {
      const ex = catalogByName(el.dataset.name);
      if (!ex || isCatalogDeclined(ex.name)) break;
      data.declinedExercises.push(catalogNameKey(ex.name));
      saveData();
      render();
      toast(`«${ex.name}» больше не будет предлагаться`, 'success');
      break;
    }

    case 'restore-popular': {
      const key = catalogNameKey(el.dataset.name);
      if (!data.declinedExercises.includes(key)) break;
      data.declinedExercises = data.declinedExercises.filter((name) => name !== key);
      saveData();
      render();
      toast('Упражнение возвращено в предложения', 'success');
      break;
    }

    case 'add-popular-exercises': {
      const missing = catalogMissing();
      if (!missing.length) { toast('Все доступные популярные упражнения уже в списке'); break; }
      openModal({
        title: 'Популярные упражнения',
        body: `<p>Будет добавлено ${missing.length} упражнений с готовой разметкой мышц. Уже сохранённые названия не изменятся.</p>
          <div class="small muted">${missing.map((e) => esc(e.name)).join(' · ')}</div>`,
        confirmText: 'Добавить',
        onConfirm: () => {
          missing.forEach((e) => data.exercises.push({
            id: uid(), name: e.name, createdAt: dateStr(), type: e.type || 'weight',
            ...catalogFields(e), equipment: guessEquipment(e.name, e.type)
          }));
          saveData();
          render();
          toast(`Добавлено упражнений: ${missing.length}`, 'success');
          return true;
        }
      });
      break;
    }

    case 'new-exercise':
      openModal({
        title: 'Новое упражнение',
        body: `<label class="field"><span>Название</span><input type="text" id="new-ex-name" placeholder="Например, Жим гантелей сидя" data-focus-key="new-ex-name"></label>
          <label class="field mt-12"><span>Тип упражнения</span>
            <select id="new-ex-type">${EXERCISE_TYPES.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}</select>
          </label>
          ${groupEditorHtml()}`,
        confirmText: 'Добавить',
        onConfirm: (root) => {
          const name = $('#new-ex-name', root).value.trim();
          if (!name) { toast('Введите название', 'error'); return false; }
          if (data.exercises.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
            toast('Такое упражнение уже есть', 'error');
            return false;
          }
          const manual = readGroupEditor(root);
          const exact = catalogByName(name);
          const g = exact && !manual.groups.length && !manual.groupsManual ? catalogFields(exact) : manual;
          const type = $('#new-ex-type', root)?.value || 'weight';
          data.exercises.push({
            id: uid(), name, createdAt: dateStr(), type,
            groups: g.groups, primaries: g.primaries, primary: g.primary, groupsManual: g.groupsManual,
            equipment: guessEquipment(name, type)
          });
          saveData();
          render();
          toast('Упражнение сохранено', 'success');
          return true;
        }
      });
      break;

    case 'library-group-filter':
      ui.exerciseGroupFilter = el.dataset.group;
      render({ focusKey: 'library-search' });
      break;

    case 'exercise-more': {
      const ex = getExercise(id);
      if (!ex) break;
      const actions = [
        ['edit-exercise-groups', 'layers', 'Группы мышц'],
        ['rename-exercise', 'edit', 'Переименовать'],
        ['delete-exercise', 'trash', 'Удалить упражнение']
      ];
      openModal({
        title: 'Действия с упражнением',
        body: `<p class="small muted mb-12">${esc(ex.name)}</p>
          ${actions.map(([a, icon, label]) => `<button type="button" class="btn btn-soft btn-block mb-8 item-action-btn" data-action="exercise-extra" data-extra="${a}" data-id="${id}">${ic(icon, 'sm')} ${label}</button>`).join('')}`,
        hideCancel: true,
        confirmText: 'Закрыть'
      });
      break;
    }

    case 'exercise-extra': {
      const realAction = el.dataset.extra;
      const exerciseId = el.dataset.id;
      closeModal();
      handleAction(realAction, { dataset: { id: exerciseId, action: realAction } });
      break;
    }

    case 'toggle-exercise-groups': {
      if (ui.expandedExerciseGroups.has(id)) ui.expandedExerciseGroups.delete(id);
      else ui.expandedExerciseGroups.add(id);
      render();
      break;
    }

    case 'edit-exercise-type': {
      const ex = getExercise(id);
      if (!ex) break;
      openModal({
        title: `Тип: ${ex.name}`,
        body: `<div class="small muted mb-12">Тип влияет только на новые подходы: уже сохранённые веса и время не пересчитываются.</div>
          <label class="field"><span>Тип упражнения</span>
            <select id="ex-type">${EXERCISE_TYPES.map((t) => `<option value="${t.id}" ${itemType(ex) === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}</select>
          </label>`,
        confirmText: 'Сохранить',
        onConfirm: (root) => {
          ex.type = $('#ex-type', root)?.value || 'weight';
          saveData();
          render();
          toast('Тип упражнения обновлён', 'success');
          return true;
        }
      });
      break;
    }

    case 'edit-exercise-equipment': {
      const ex = getExercise(id);
      if (!ex) break;
      const current = exerciseEquipment(ex);
      openModal({
        title: `Оборудование: ${ex.name}`,
        body: `<div class="small muted mb-12">Нужно для подбора замены, когда тренажёр занят. Настройте подпись под своё упражнение.</div>
          <div class="picker-list">${EQUIPMENT.map((eq) => `
            <button type="button" class="btn ${eq.id === current ? 'btn-primary' : 'btn-soft'} btn-block" style="justify-content:flex-start" data-action="set-equipment" data-id="${ex.id}" data-equipment="${eq.id}">${esc(eq.label)}</button>`).join('')}</div>`,
        confirmText: 'Готово',
        hideCancel: true,
        onConfirm: () => true
      });
      break;
    }

    case 'set-equipment': {
      const ex = getExercise(id);
      if (ex && EQUIPMENT.some((e) => e.id === el.dataset.equipment)) {
        ex.equipment = el.dataset.equipment;
        saveData();
      }
      closeModal();
      render();
      break;
    }

    case 'edit-exercise-groups': {
      const ex = getExercise(id);
      if (!ex) break;
      openGroupEditor(`Группы: ${ex.name}`, ex.groups, ex.primaries, (g) => {
        ex.groups = g.groups;
        ex.primaries = g.primaries;
        ex.primary = g.primary;
        ex.groupsManual = g.groupsManual;
        // Обновляем только недавние тренировки? Нет — снимки остаются прежними.
        saveData();
        render();
        toast('Группы обновлены', 'success');
      });
      break;
    }

    case 'edit-item-groups': {
      const workout = getWorkout(ui.workoutId);
      const item = getItem(workout, id);
      if (!item) break;
      openGroupEditor(`Группы: ${item.name}`, item.groups, item.primaries, (g) => {
        item.groups = g.groups;
        item.primaries = g.primaries;
        item.primary = g.primary;
        item.groupsManual = g.groupsManual;
        saveData();
        render();
        toast('Группы обновлены', 'success');
      });
      break;
    }

    case 'edit-template-item-groups': {
      const tpl = getTemplate(ui.templateId);
      const item = tpl?.items.find((it) => it.id === id);
      if (!item) break;
      openGroupEditor(`Группы: ${item.name}`, item.groups, item.primaries, (g) => {
        item.groups = g.groups;
        item.primaries = g.primaries;
        item.primary = g.primary;
        item.groupsManual = g.groupsManual;
        saveData();
        render();
        toast('Группы обновлены', 'success');
      });
      break;
    }

    case 'rename-exercise': {
      const ex = getExercise(id);
      if (!ex) break;
      openModal({
        title: 'Переименовать',
        body: `<label class="field"><span>Название</span><input type="text" id="rename-ex" value="${esc(ex.name)}" data-focus-key="rename-ex"></label>`,
        confirmText: 'Сохранить',
        onConfirm: (root) => {
          const name = $('#rename-ex', root).value.trim();
          if (!name) return false;
          ex.name = name;
          data.workouts.forEach((x) => x.items.forEach((it) => { if (it.exerciseId === id) it.name = name; }));
          data.templates.forEach((t) => t.items.forEach((it) => { if (it.exerciseId === id) it.name = name; }));
          saveData();
          render();
          return true;
        }
      });
      break;
    }

    case 'delete-exercise': {
      const ex = getExercise(id);
      if (!ex) break;
      confirmDialog('Удалить упражнение?', `«${ex.name}» пропадёт из библиотеки и шаблонов. История тренировок и график останутся без изменений.`, 'Удалить', () => {
        data.exercises = data.exercises.filter((e) => e.id !== id);
        data.templates.forEach((t) => { t.items = t.items.filter((it) => it.exerciseId !== id); });
        saveData();
        render();
      });
      break;
    }

    case 'new-template':
      data.templates.push({ id: uid(), name: 'Новый шаблон', warmup: { enabled: false, done: [], items: [] }, items: [] });
      saveData();
      ui.templateId = data.templates[data.templates.length - 1].id;
      ui.view = 'template';
      render();
      break;

    case 'open-template':
      ui.templateId = id;
      ui.view = 'template';
      render();
      break;

    case 'back-to-templates':
      ui.view = 'templates';
      ui.templateId = null;
      render();
      break;

    case 'delete-template': {
      const t = getTemplate(id);
      if (!t) break;
      confirmDialog('Удалить шаблон?', `Шаблон «${t.name}» будет удалён. Тренировки не пострадают.`, 'Удалить', () => {
        data.templates = data.templates.filter((x) => x.id !== id);
        saveData();
        if (ui.templateId === id) { ui.view = 'templates'; ui.templateId = null; }
        render();
      });
      break;
    }

    case 'add-exercise-to-template':
      openExercisePicker((payload) => {
        const tpl = getTemplate(el.dataset.id);
        if (!tpl) return;
        tpl.items.push({
          id: uid(),
          exerciseId: payload.id || null,
          name: payload.name,
          type: payload.type || 'weight',
          equipment: payload.equipment || guessEquipment(payload.name, payload.type),
          ...groupFieldsFor(payload),
          note: '',
          restSeconds: null,
          sets: []
        });
        saveData();
        render();
      });
      break;

    case 'remove-template-item': {
      const tpl = getTemplate(ui.templateId);
      if (!tpl) break;
      clearSuperset(tpl.items, tpl.items.find((it) => it.id === id));
      tpl.items = tpl.items.filter((it) => it.id !== id);
      saveData();
      render();
      break;
    }

    case 'template-add-set': {
      const tpl = getTemplate(ui.templateId);
      const item = tpl?.items.find((it) => it.id === id);
      if (!item) break;
      // В шаблоне каждый новый подход — пустая цель, без копирования предыдущей.
      item.sets.push(blankSet(itemType(item)));
      saveData();
      render();
      break;
    }

    case 'template-copy-set': {
      const tpl = getTemplate(ui.templateId);
      const item = tpl?.items.find((it) => it.id === id);
      const set = item?.sets.find((s) => s.id === el.dataset.set);
      if (!item || !set) break;
      const idx = item.sets.findIndex((s) => s.id === set.id);
      const copy = blankSet(itemType(item));
      copy.tag = setTag(set);
      item.sets.splice(idx + 1, 0, copy);
      saveData();
      render();
      break;
    }

    case 'template-delete-set': {
      const tpl = getTemplate(ui.templateId);
      const item = tpl?.items.find((it) => it.id === id);
      if (!item) break;
      item.sets = item.sets.filter((s) => s.id !== el.dataset.set);
      saveData();
      render();
      break;
    }

    case 'use-template': {
      const tpl = getTemplate(id);
      if (!tpl) break;
      const nw = workoutFromTemplate(tpl);
      data.workouts.push(nw);
      saveData();
      closeModal();
      ui.workoutId = nw.id;
      ui.view = 'workout';
      render();
      toast('Тренировка создана из шаблона', 'success');
      break;
    }

    case 'plan-start': {
      const next = planNext();
      if (!next) { toast('Сначала настройте план', 'error'); ui.view = 'plan'; render(); break; }
      const nw = next.kind === 'groups'
        ? workoutFromGroupDay(next.group, { planSlot: next.slot })
        : workoutFromTemplate(next.template, {
          planTemplateId: next.template.id, planSlot: next.slot
        });
      data.workouts.push(nw);
      saveData();
      ui.workoutId = nw.id;
      ui.view = 'workout';
      render();
      toast(`Начата тренировка: ${next.group?.name || next.template?.name || ''}`, 'success');
      break;
    }

    case 'plan-mode':
      data.plan.mode = el.dataset.mode === 'weekdays' ? 'weekdays' : 'rotation';
      saveData();
      render();
      break;

    case 'plan-day': {
      const day = Number(el.dataset.day);
      if (!WEEKDAY_LABELS[day - 1]) break;
      const days = data.plan.days;
      const idx = days.indexOf(day);
      if (idx >= 0) {
        if (days.length === 1) { toast('Нужен хотя бы один тренировочный день', 'error'); break; }
        days.splice(idx, 1);
      } else {
        days.push(day);
        days.sort((a, b) => a - b);
      }
      saveData();
      render();
      break;
    }

    case 'plan-preset': {
      const ids = ensureFullbodyPreset();
      data.plan.slots = ids;
      data.plan.groupSlots = {};
      if (!data.plan.days.length) data.plan.days = [1, 3, 5];
      saveData();
      render();
      toast('План «Фулбоди A/B/C» установлен', 'success');
      break;
    }

    case 'plan-group-slot-add':
      openGroupDayEditor(planSlotCount());
      break;

    case 'plan-group-slot-edit':
      openGroupDayEditor(Number(el.dataset.slot) || 0);
      break;

    case 'plan-slot-pick': {
      const slot = Number(el.dataset.slot) || 0;
      if (!data.templates.length) {
        toast('Сначала создайте шаблон', 'error');
        ui.view = 'templates';
        render();
        break;
      }
      openModal({
        title: `Шаблон для слота ${slot + 1}`,
        body: `<div class="picker-list">${data.templates.map((t) => `<button type="button" data-action="plan-set-slot" data-slot="${slot}" data-id="${t.id}">${ic('layers', 'sm')} ${esc(t.name)}</button>`).join('')}</div>`,
        confirmText: 'Отмена',
        hideCancel: true,
        onConfirm: () => true
      });
      break;
    }

    case 'plan-set-slot': {
      const slot = Number(el.dataset.slot) || 0;
      const tpl = getTemplate(id);
      if (!tpl) break;
      while (data.plan.slots.length <= slot) data.plan.slots.push('');
      data.plan.slots[slot] = tpl.id;
      if (data.plan.groupSlots) delete data.plan.groupSlots[slot];
      closeModal();
      saveData();
      render();
      toast(`Слот ${slot + 1}: ${tpl.name}`, 'success');
      break;
    }

    case 'plan-slot-up':
    case 'plan-slot-down': {
      const slot = Number(el.dataset.slot) || 0;
      const target = action === 'plan-slot-up' ? slot - 1 : slot + 1;
      if (target < 0 || target >= planSlotCount()) break;
      while (data.plan.slots.length <= Math.max(slot, target)) data.plan.slots.push('');
      const gs = data.plan.groupSlots || (data.plan.groupSlots = {});
      const a = data.plan.slots[slot], b = data.plan.slots[target];
      data.plan.slots[slot] = b; data.plan.slots[target] = a;
      const ga = gs[slot], gb = gs[target];
      if (gb) gs[slot] = gb; else delete gs[slot];
      if (ga) gs[target] = ga; else delete gs[target];
      saveData();
      render();
      break;
    }

    case 'plan-slot-clear': {
      const slot = Number(el.dataset.slot) || 0;
      if (slot >= planSlotCount()) break;
      data.plan.slots.splice(slot, 1);
      const gs = data.plan.groupSlots || {};
      const next = {};
      Object.keys(gs).forEach((key) => {
        const index = Number(key);
        if (index < slot) next[index] = gs[key];
        else if (index > slot) next[index - 1] = gs[key];
      });
      data.plan.groupSlots = next;
      saveData();
      render();
      break;
    }

    case 'plan-slot-copy': {
      const slot = Number(el.dataset.slot);
      const grp = planGroupSlot(slot);
      if (!grp) break;
      const next = slot + 1;
      while (data.plan.slots.length <= next) data.plan.slots.push('');
      // Вставляем пустой маркер слота, сдвигая последующие слоты и их индексы.
      data.plan.slots.splice(next, 0, '');
      const gs = data.plan.groupSlots || (data.plan.groupSlots = {});
      const shifted = {};
      Object.keys(gs).forEach((key) => {
        const index = Number(key);
        if (!Number.isInteger(index)) return;
        shifted[index >= next ? index + 1 : index] = gs[key];
      });
      shifted[next] = {
        id: uid(),
        name: `${grp.name} (копия)`.slice(0, 80),
        targets: { ...grp.targets }
      };
      data.plan.groupSlots = shifted;
      saveData();
      render();
      toast(`Слот ${next + 1}: ${shifted[next].name}`, 'success');
      break;
    }

    case 'plan-deload': {
      const deload = data.plan.deload;
      const suggestion = planDeloadSuggestion();
      const key = suggestion.needed ? `${suggestion.name}|${suggestion.misses}` : null;
      if (planDeloadActive()) {
        deload.active = false;
        deload.until = null;
        deload.autoKey = key;
        toast('Делоад завершён', 'success');
      } else {
        const until = new Date();
        until.setDate(until.getDate() + 14);
        deload.active = true;
        deload.until = dateStr(until);
        deload.autoKey = key;
        toast('Делоад включён на 2 недели', 'success');
      }
      saveData();
      render();
      break;
    }

    case 'progress-tab':
      ui.progressTab = el.dataset.tab;
      render();
      break;

    case 'progress-picker-mode':
      ui.progressPickerMode = el.dataset.mode;
      ui.progressExerciseSearch = '';
      render({ focusKey: 'progress-exercise-search' });
      break;

    case 'pick-progress-exercise':
      ui.progressExerciseId = el.dataset.key;
      recordExerciseUse(el.dataset.key);
      saveData();
      render({ focusKey: 'progress-exercise-search' });
      break;

    case 'metric':
      ui.chartMetric = el.dataset.metric;
      render();
      break;

    case 'measure-save':
      saveMeasurementFromForm();
      break;

    case 'measure-edit':
      ui.editingMeasurementId = id;
      render();
      $('#measure-date')?.focus();
      break;

    case 'measure-cancel-edit':
      ui.editingMeasurementId = null;
      render();
      break;

    case 'measure-type':
      ui.measurementType = MEASUREMENT_ROUTINE_IDS.includes(el.dataset.type) ? el.dataset.type : 'weight';
      render();
      break;

    case 'measure-focus':
      ui.editingMeasurementId = null;
      if (MEASUREMENT_ROUTINE_IDS.includes(el.dataset.routine)) ui.measurementType = el.dataset.routine;
      render();
      $('#measure-date')?.focus();
      break;

    case 'measure-delete':
      confirmDialog('Удалить замер?', 'Запись исчезнет из истории и графиков. Остальные данные не пострадают.', 'Удалить', () => {
        data.measurements.entries = data.measurements.entries.filter((e) => e.id !== id);
        if (ui.editingMeasurementId === id) ui.editingMeasurementId = null;
        saveData();
        render();
        toast('Замер удалён', 'success');
      });
      break;

    case 'measure-reminder-toggle':
    case 'measure-routine-toggle': {
      const routineId = MEASUREMENT_ROUTINE_IDS.includes(el.dataset.routine) ? el.dataset.routine : 'body';
      const r = data.measurements.routines[routineId];
      r.enabled = !r.enabled;
      r.lastNotified = null;
      syncLegacyMeasurementReminder();
      saveData();
      render();
      toast(`${measurementRoutine(routineId).label}: напоминание ${r.enabled ? 'включено' : 'выключено'}`, 'success');
      break;
    }

    case 'measure-reminder-weeks':
    case 'measure-routine-weeks': {
      const routineId = MEASUREMENT_ROUTINE_IDS.includes(el.dataset.routine) ? el.dataset.routine : 'body';
      const routine = measurementRoutine(routineId);
      const weeks = Number(el.dataset.weeks);
      const r = data.measurements.routines[routineId];
      if (routine.options.includes(weeks)) r.weeks = weeks;
      r.lastNotified = null;
      syncLegacyMeasurementReminder();
      saveData();
      render();
      break;
    }

    case 'photo-add':
      $('#measurement-photo-file')?.click();
      break;

    case 'photo-edit':
      openPhotoDialog(photoById(id)?.dataUrl || '', id);
      break;

    case 'photo-delete':
      confirmDialog('Удалить фото?', 'Изображение будет удалено из данных приложения и из резервной копии после следующего сохранения.', 'Удалить', () => {
        data.measurements.photos = data.measurements.photos.filter((p) => p.id !== id);
        saveData();
        render();
        toast('Фото удалено', 'success');
      });
      break;

    case 'install-hint-dismiss':
      storageSet(INSTALL_HINT_KEY, '1');
      deferredInstallPrompt = null;
      render();
      break;

    case 'install-app': {
      const event = deferredInstallPrompt;
      deferredInstallPrompt = null;
      if (!event || typeof event.prompt !== 'function') {
        toast('Откройте меню браузера и выберите «Установить приложение»', 'error');
        render();
        break;
      }
      try {
        event.prompt();
        const choice = event.userChoice;
        if (choice && typeof choice.then === 'function') {
          choice.then((result) => {
            if (result && result.outcome === 'accepted') {
              storageSet(INSTALL_HINT_KEY, '1');
              toast('Приложение установлено', 'success');
            }
            render();
          }).catch(() => render());
        } else render();
      } catch (err) {
        toast('Не удалось открыть установку', 'error');
        render();
      }
      break;
    }

    case 'check-update':
      checkForUpdate();
      break;

    case 'reload-app':
      location.reload();
      break;

    case 'settings-tab':
      if (!SETTINGS_TABS.some((t) => t.id === el.dataset.tab)) break;
      ui.settingsTab = el.dataset.tab;
      render();
      break;

    case 'comparison-mode':
      data.settings.comparisonMode = el.dataset.mode === 'same_weekday' ? 'same_weekday' : 'last';
      saveData();
      render();
      toast(data.settings.comparisonMode === 'same_weekday'
        ? 'Сравнение: тот же день прошлой недели' : 'Сравнение: ближайшая предыдущая тренировка', 'success');
      break;

    case 'theme':
      if (!THEME_IDS.has(el.dataset.theme)) break;
      data.settings.theme = el.dataset.theme;
      saveData();
      render();
      break;

    case 'rest-preset':
      data.settings.restSeconds = Number(el.dataset.seconds);
      saveData();
      render();
      break;

    case 'auto-rest':
      data.settings.autoRest = !data.settings.autoRest;
      saveData();
      render();
      break;

    case 'auto-lock':
      storageSet(AUTO_LOCK_KEY, Number(el.dataset.seconds) || 0);
      storageRemove(HIDDEN_AT_KEY);
      render();
      break;

    case 'reminder-toggle':
      data.settings.reminderEnabled = !data.settings.reminderEnabled;
      saveData();
      syncReminder();
      render();
      if (data.settings.reminderEnabled && !notificationPermission()) requestNotifyPermission();
      toast(data.settings.reminderEnabled ? 'Напоминание включено' : 'Напоминание выключено', 'success');
      break;

    case 'auto-backup':
      data.settings.autoBackup = !data.settings.autoBackup;
      saveData();
      if (data.settings.autoBackup) maybeAutoBackup(true);
      render();
      toast(data.settings.autoBackup ? 'Автобэкап включён' : 'Автобэкап выключен', 'success');
      break;

    case 'backup-restore':
      confirmDialog('Восстановить из автобэкапа?', 'Текущие данные будут заменены локальной копией, созданной автоматически.', 'Восстановить', () => {
        const raw = localStorage.getItem(AUTO_BACKUP_KEY) || nativeAutoBackup();
        if (!raw) { toast('Автобэкап не найден', 'error'); return; }
        try {
          data = normalizeData(JSON.parse(raw));
          saveData();
          ui.view = 'workouts';
          ui.workoutId = null;
          ui.progressExerciseId = null;
          render();
          syncReminder();
          toast('Данные восстановлены из автобэкапа', 'success');
        } catch (err) { toast('Не удалось восстановить автобэкап', 'error'); }
      });
      break;

    case 'set-pin': {
      if (!subtleCrypto()) { toast('Браузер не поддерживает шифрование', 'error'); break; }
      openModal({
        title: 'Установить PIN-код',
        body: `<p class="small muted">Минимум 4 цифры. Ключ шифрования выводится из PIN, поэтому потерянный PIN восстановить нельзя — сохраните JSON-копию.</p>
          <label class="field mt-12"><span>PIN-код</span><input type="password" id="new-pin" inputmode="numeric" autocomplete="new-password"></label>
          <label class="field"><span>Повторите PIN-код</span><input type="password" id="new-pin-confirm" inputmode="numeric" autocomplete="new-password"></label>
          <div class="small error-text" id="pin-error"></div>`,
        confirmText: 'Включить',
        onConfirm: (root) => {
          if (modalState.busy) return false;
          const pin = $('#new-pin', root).value.trim();
          const again = $('#new-pin-confirm', root).value.trim();
          if (!/^\d{4,}$/.test(pin)) { pinError('PIN — минимум 4 цифры'); return false; }
          if (pin !== again) { pinError('PIN-коды не совпадают'); return false; }
          modalState.busy = true;
          clearSecureKeyCache();
          const seq = ++secureWriteSeq;
          makeSecureBlob(pin).then((blob) => {
            if (seq !== secureWriteSeq) return;
            writeSecureBlob(blob);
            securePin = pin;
            secureMode = true;
            secureUnlocked = true;
            disableBiometric();
            // Незашифрованные копии больше не нужны и небезопасны.
            localStorage.removeItem(DATA_KEY);
            localStorage.removeItem(BACKUP_KEY);
            localStorage.removeItem(AUTO_BACKUP_KEY);
            const bridge = nativeBridge();
            if (bridge && typeof bridge.clearAutoBackups === 'function') {
              try { bridge.clearAutoBackups(); } catch (err) { /* ignore */ }
            }
            closeModal();
            render();
            toast('PIN установлен — данные зашифрованы', 'success');
          }).catch(() => {
            if (modalState) modalState.busy = false;
            pinError('Не удалось включить шифрование');
          });
          return false;
        }
      });
      break;
    }

    case 'change-pin': {
      if (!subtleCrypto()) { toast('Браузер не поддерживает шифрование', 'error'); break; }
      openModal({
        title: 'Сменить PIN-код',
        body: `<label class="field"><span>Текущий PIN-код</span><input type="password" id="current-pin" inputmode="numeric" autocomplete="current-password"></label>
          <label class="field"><span>Новый PIN-код</span><input type="password" id="new-pin" inputmode="numeric" autocomplete="new-password"></label>
          <label class="field"><span>Повторите новый PIN</span><input type="password" id="new-pin-confirm" inputmode="numeric" autocomplete="new-password"></label>
          <div class="small error-text" id="pin-error"></div>`,
        confirmText: 'Сменить',
        onConfirm: (root) => {
          if (modalState.busy) return false;
          const wait = pinLockRemaining();
          if (wait > 0) {
            pinError(`Слишком много попыток. Повторите через ${Math.ceil(wait / 1000)} с.`);
            return false;
          }
          const current = $('#current-pin', root).value.trim();
          const pin = $('#new-pin', root).value.trim();
          const again = $('#new-pin-confirm', root).value.trim();
          if (!/^\d{4,}$/.test(pin)) { pinError('Новый PIN — минимум 4 цифры'); return false; }
          if (pin !== again) { pinError('PIN-коды не совпадают'); return false; }
          modalState.busy = true;
          clearSecureKeyCache();
          const seq = ++secureWriteSeq;
          decryptSecureBlob(current, secureBlob).then(() => makeSecureBlob(pin))
            .then((blob) => {
              if (seq !== secureWriteSeq) return;
              writeSecureBlob(blob);
              securePin = pin;
              disableBiometric();
              resetPinAttempts();
              closeModal();
              toast('PIN изменён', 'success');
            }).catch(() => {
              if (modalState) modalState.busy = false;
              const lockedFor = registerBadPin();
              pinError(lockedFor > 0
                ? `Слишком много попыток. Повторите через ${Math.ceil(lockedFor / 1000)} с.`
                : 'Неверный текущий PIN');
            });
          return false;
        }
      });
      break;
    }

    case 'disable-pin': {
      if (!subtleCrypto() || !secureBlob) { toast('Шифрование недоступно', 'error'); break; }
      openModal({
        title: 'Выключить PIN?',
        body: `<p class="small muted">Данные будут сохранены в открытом виде в этом браузере или приложении.</p>
          <label class="field mt-12"><span>Текущий PIN-код</span><input type="password" id="current-pin" inputmode="numeric" autocomplete="current-password"></label>
          <div class="small error-text" id="pin-error"></div>`,
        confirmText: 'Выключить',
        danger: true,
        onConfirm: (root) => {
          if (modalState.busy) return false;
          const wait = pinLockRemaining();
          if (wait > 0) {
            pinError(`Слишком много попыток. Повторите через ${Math.ceil(wait / 1000)} с.`);
            return false;
          }
          const current = $('#current-pin', root).value.trim();
          modalState.busy = true;
          decryptSecureBlob(current, secureBlob).then(() => {
            try { localStorage.setItem(DATA_KEY, JSON.stringify(data)); }
            catch (err) { throw new Error('storage'); }
            localStorage.removeItem(SECURE_KEY);
            secureMode = false;
            secureUnlocked = true;
            securePin = null;
            secureBlob = null;
            disableBiometric();
            clearSecureKeyCache();
            secureWriteSeq++;
            resetPinAttempts();
            maybeAutoBackup(true);
            closeModal();
            render();
            toast('PIN выключен — данные больше не зашифрованы', 'success');
          }).catch((err) => {
            if (modalState) modalState.busy = false;
            if (err?.message === 'storage') {
              pinError('Не удалось сохранить данные');
            } else {
              const lockedFor = registerBadPin();
              pinError(lockedFor > 0
                ? `Слишком много попыток. Повторите через ${Math.ceil(lockedFor / 1000)} с.`
                : 'Неверный PIN-код');
            }
          });
          return false;
        }
      });
      break;
    }

    case 'lock-now':
      lockNow();
      break;

    case 'unlock':
      unlockWithPin();
      break;

    case 'unlock-biometric': {
      const bio = biometricBridge();
      if (!bio || typeof bio.biometricUnlock !== 'function') { pinError('Биометрия недоступна'); break; }
      try { bio.biometricUnlock(); } catch (err) { pinError('Не удалось запустить проверку биометрии'); }
      break;
    }

    case 'biometric-toggle': {
      const bio = biometricBridge();
      if (!bio) break;
      if (biometricEnabled()) {
        disableBiometric();
        toast('Вход по биометрии выключен');
        render();
      } else if (!securePin) {
        toast('Сначала разблокируйте данные PIN-кодом', 'error');
      } else if (typeof bio.biometricEnable !== 'function') {
        toast('Биометрия недоступна', 'error');
      } else {
        try { bio.biometricEnable(securePin); } catch (err) { toast('Не удалось включить биометрию', 'error'); }
      }
      break;
    }

    case 'onboarding-goal':
      data.settings.fitnessGoal = ['strength', 'tone', 'health'].includes(el.dataset.goal) ? el.dataset.goal : null;
      saveData();
      render();
      break;

    case 'onboarding-next':
      ui.onboardingStep = Math.min(ONBOARDING_STEPS - 1, (Number(ui.onboardingStep) || 0) + 1);
      render();
      break;

    case 'onboarding-prev':
      ui.onboardingStep = Math.max(0, (Number(ui.onboardingStep) || 0) - 1);
      render();
      break;

    case 'onboarding-skip':
      finishOnboarding('workouts');
      break;

    case 'onboarding-open-plan':
      finishOnboarding('plan');
      break;

    case 'onboarding-finish':
      finishOnboarding('workouts');
      break;

    case 'alert':
      data.settings.alertType = el.dataset.alert;
      saveData();
      if (data.settings.alertType === 'notification' && !notificationPermission()) requestNotifyPermission();
      render();
      break;

    case 'lockscreen':
      data.settings.lockScreen = !data.settings.lockScreen;
      if (!data.settings.lockScreen) stopMediaSession(false);
      else if (timer) setupMediaSession();
      saveData();
      render();
      break;

    case 'keep-awake':
      setKeepAwake(!data.settings.keepAwake);
      render();
      break;

    case 'battery': {
      const bridge = nativeBridge();
      if (bridge && typeof bridge.requestIgnoreBatteryOptimizations === 'function') {
        try { bridge.requestIgnoreBatteryOptimizations(); }
        catch (err) { toast('Не удалось открыть настройки батареи', 'error'); }
      }
      break;
    }

    case 'ask-notify': {
      const bridge = nativeBridge();
      if (bridge && typeof bridge.hasNotifications === 'function') {
        if (notificationPermission() && typeof bridge.openNotificationSettings === 'function') {
          try { bridge.openNotificationSettings(); } catch (err) { /* ignore */ }
        } else {
          requestNotifyPermission();
        }
        break;
      }
      if (!('Notification' in window)) { toast('Браузер не поддерживает уведомления', 'error'); break; }
      if (Notification.permission === 'denied') {
        toast('Уведомления заблокированы — разрешите их в настройках браузера', 'error');
        break;
      }
      Notification.requestPermission().then(() => { saveData(); render(); });
      break;
    }

    case 'export': exportData(false); break;
    case 'share': exportData(true); break;
    case 'export-csv': exportCsv(false); break;
    case 'share-csv': exportCsv(true); break;
    case 'import': $('#import-file').click(); break;
    case 'import-csv': $('#import-csv-file').click(); break;

    case 'undo-import':
      confirmDialog('Отменить импорт?', 'Текущие данные будут заменены копией, сохранённой перед последним импортом.', 'Вернуть', () => {
        try {
          const raw = localStorage.getItem(BACKUP_KEY);
          if (!raw) { toast('Копия не найдена', 'error'); return; }
          data = normalizeData(JSON.parse(raw));
          localStorage.removeItem(BACKUP_KEY);
          saveData();
          // Импорт уже гасил таймер; на случай отдыха, запущенного после него.
          if (timer?.native) {
            const native = nativeTimer();
            if (native) { try { native.stopRest(); } catch (err) { /* ignore */ } }
          }
          timer = null;
          saveTimer();
          stopMediaSession(false);
          if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
          ui.view = 'workouts';
          ui.workoutId = null;
          ui.progressExerciseId = null;
          render();
          toast('Импорт отменён — данные восстановлены', 'success');
        } catch (err) { toast('Не удалось восстановить копию', 'error'); }
      });
      break;

    case 'reset':
      openModal({
        title: 'Сбросить все данные?',
        body: '<p>Все тренировки, упражнения, шаблоны и настройки будут удалены без возможности восстановления.</p><p>Если нужно — сначала скачайте резервную копию.</p>',
        confirmText: 'Да, сбросить',
        danger: true,
        onConfirm: () => {
          disableBiometric();
          data = defaults();
          data.settings.onboardingDone = true;
          saveData();
          stopMediaSession(false);
          timer = null;
          saveTimer();
          ui.view = 'workouts';
          ui.workoutId = null;
          ui.progressExerciseId = null;
          render();
          toast('Все данные сброшены');
          return true;
        }
      });
      break;

    case 'timer-plus':
      if (timer) {
        if (timer.paused) {
          timer.leftMs += 30000;
          if (timer.native) { try { nativeTimer()?.adjustRest(Date.now() + timer.leftMs); } catch (err) { /* ignore */ } }
        } else {
          timer.endAt += 30000;
          if (timer.native) { try { nativeTimer()?.adjustRest(timer.endAt); } catch (err) { /* ignore */ } }
        }
        timer.alerted = false;
        saveTimer(); tickTimer();
      }
      break;

    case 'timer-minus':
      if (timer) {
        if (timer.paused) {
          timer.leftMs = Math.max(1000, timer.leftMs - 30000);
          if (timer.native) { try { nativeTimer()?.adjustRest(Date.now() + timer.leftMs); } catch (err) { /* ignore */ } }
        } else {
          timer.endAt = Math.max(Date.now() + 1000, timer.endAt - 30000);
          if (timer.native) { try { nativeTimer()?.adjustRest(timer.endAt); } catch (err) { /* ignore */ } }
        }
        timer.alerted = false;
        saveTimer(); tickTimer();
      }
      break;

    case 'timer-pause':
      pauseRest();
      break;

    case 'timer-resume':
      resumeRest();
      break;

    case 'timer-edit': {
      if (!timer) break;
      const left = timer.paused
        ? Math.max(1, Math.ceil((timer.leftMs || 0) / 1000))
        : Math.max(1, Math.ceil((timer.endAt - Date.now()) / 1000));
      openModal({
        title: 'Время отдыха',
        body: `<label class="field"><span>Оставшееся время, секунд</span><input type="number" inputmode="numeric" min="1" max="600" id="timer-seconds" value="${left}" data-focus-key="timer-seconds"></label>`,
        confirmText: 'Применить',
        onConfirm: (root) => {
          const v = Math.min(600, Math.max(1, Number($('#timer-seconds', root).value) || 0));
          if (!v) return false;
          if (timer.paused) {
            timer.leftMs = v * 1000;
            if (timer.native) { try { nativeTimer()?.adjustRest(Date.now() + timer.leftMs); } catch (err) { /* ignore */ } }
          } else {
            timer.endAt = Date.now() + v * 1000;
            if (timer.native) { try { nativeTimer()?.adjustRest(timer.endAt); } catch (err) { /* ignore */ } }
          }
          timer.alerted = false;
          saveTimer();
          tickTimer();
          return true;
        }
      });
      break;
    }

    case 'timer-stop':
      stopRest(true);
      break;

    case 'timer-dismiss':
      stopRest(false);
      break;

    case 'rest-rir': {
      const target = timer?.rirTarget;
      const value = normalizeRir(el.dataset.value);
      const w = target?.workoutId ? getWorkout(target.workoutId) : getWorkout(ui.workoutId);
      const item = w && target?.itemId ? getItem(w, target.itemId) : null;
      const set = item && target?.setId ? getSet(item, target.setId) : null;
      if (set && value !== '' && value !== null) {
        set.rir = value;
        saveData();
        if (ui.view === 'workout') render();
        toast(`RIR ${value} сохранён для подхода${item?.name ? ` «${item.name}»` : ''}.`, 'success');
      } else {
        toast('Не удалось найти подход для RIR', 'error');
      }
      if (timer) {
        timer.alerted = true;
        timer.rirTarget = null;
        renderTimerBanner();
      }
      if (modalState) closeModal();
      break;
    }
  }
}

/* ---------- Глобальные обработчики ---------- */

document.addEventListener('click', (e) => {
  flushFieldTimers(false);
  checkReminder();
  const el = e.target.closest('[data-action]');
  if (!el) return;

  if (modalState) {
    const a = el.dataset.action;
    if (a === 'modal-overlay') { if (e.target === el) closeModal(); return; }
    if (a === 'modal-cancel') { closeModal(); return; }
    if (a === 'modal-extra') {
      const extra = modalState.extraActions?.[Number(el.dataset.extra)];
      if (extra) extra.onClick();
      return;
    }
    if (a === 'modal-confirm') {
      const result = modalState.onConfirm ? modalState.onConfirm(el.closest('.modal')) : true;
      if (result !== false) closeModal();
      return;
    }
    if (a === 'day-group-toggle') {
      el.classList.toggle('active');
      updateDayGroupHint(el.closest('.modal'));
      return;
    }
    if (a === 'day-preset') {
      const preset = groupDayPresetById(el.dataset.preset);
      if (!preset) return;
      const root = el.closest('.modal') || document;
      const nameInput = $('#day-name', root);
      if (nameInput) nameInput.value = preset.name;
      const targets = normalizeGroupTargets(preset.targets);
      $$('#day-group-chips .muscle-filter', root).forEach((btn) => {
        btn.classList.toggle('active', !!targets[btn.dataset.group]);
      });
      if (root.dataset) root.dataset.preset = preset.id;
      updateDayGroupHint(root);
      return;
    }
    if (a === 'group-toggle') {
      const box = $('#group-editor-chips');
      if (box) box.dataset.touched = 'true';
      el.classList.toggle('active');
      if (!el.classList.contains('active')) {
        const primary = $(`#group-primary-chips .muscle-filter[data-group="${el.dataset.group}"]`);
        if (primary) primary.classList.remove('active');
      }
      return;
    }
    if (a === 'primary-toggle') {
      const group = $(`#group-editor-chips .muscle-filter[data-group="${el.dataset.group}"]`);
      if (group && !group.classList.contains('active')) {
        group.classList.add('active');
        const box = $('#group-editor-chips');
        if (box) box.dataset.touched = 'true';
      }
      el.classList.toggle('active');
      return;
    }
    if (a === 'picker-group-filter') {
      ui.pickerGroupFilter = el.dataset.group;
      if ($('#pick-list')) updatePickerList($('#pick-search')?.value || '');
      const search = $('#pick-search');
      if (search) search.focus();
      return;
    }
    if (a === 'pick-exercise' || a === 'superset-pick') {
      const result = modalState.onPick ? modalState.onPick(el.dataset.id) : false;
      if (result !== false) closeModal();
      return;
    }
    // Действия внутри модалки должны доходить до handleAction — иначе списки
    // выбора (оборудование, замена упражнения и т.п.) выглядят, но не работают.
    const modalActions = new Set([
      'use-template', 'plan-set-slot', 'rest-rir',
      'set-equipment', 'replacement-pick', 'replacement-picker', 'item-extra', 'exercise-extra'
    ]);
    if (modalActions.has(a)) {
      handleAction(a, el);
      return;
    }
    return;
  }

  handleAction(el.dataset.action, el, e);
});

const liveFields = new Set([
  'weight', 'reps', 'rir', 'duration', 'duration-min', 'speed', 'incline',
  'template-weight', 'template-reps', 'template-rir', 'template-duration',
  'template-duration-min', 'template-speed', 'template-incline',
  'warmup-duration', 'template-warmup-duration',
  'item-note', 'workout-note', 'template-name', 'reminder-time', 'body-weight',
  'volume-min', 'volume-max', 'range-min', 'range-max',
  'distance', 'pace', 'cardio-profile',
  'template-distance', 'template-pace', 'template-cardio-profile'
]);
const fieldTimers = new Map();

function fieldKey(t) {
  if (!t.dataset.field) return '';
  return `${t.dataset.field}|${t.dataset.id || ''}|${t.dataset.set || ''}|${t.dataset.item || ''}`;
}

function applyField(t, announcePR = false) {
  const field = t.dataset.field;
  if (!field) return false;

  if (field === 'reminder-time') {
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(t.value)) {
      data.settings.reminderTime = t.value;
      data.settings.lastReminderDate = null;
      saveData();
      syncReminder();
    }
    return true;
  }
  if (field === 'volume-min' || field === 'volume-max') {
    const group = t.dataset.id;
    const target = data.plan.targets[group];
    if (!target) return true;
    const value = Math.min(60, Math.max(1, Math.round(Number(t.value) || target[field === 'volume-min' ? 'min' : 'max'])));
    target[field === 'volume-min' ? 'min' : 'max'] = value;
    if (target.min > target.max) {
      if (field === 'volume-min') target.max = value;
      else target.min = value;
    }
    t.value = value;
    saveData();
    return true;
  }
  if (field === 'range-min' || field === 'range-max') {
    const key = t.dataset.id;
    if (!key) return true;
    const current = planRange(key);
    const range = { ...current };
    const prop = field === 'range-min' ? 'min' : 'max';
    range[prop] = Math.min(50, Math.max(1, Math.round(Number(t.value) || current[prop])));
    if (range.min > range.max) range[prop === 'min' ? 'max' : 'min'] = range[prop];
    data.plan.ranges[key] = range;
    t.value = range[prop];
    saveData();
    return true;
  }
  if (field === 'workout-date') {
    const workout = getWorkout(t.dataset.id);
    if (workout && t.value) { workout.date = t.value; saveData(); render(); }
    return true;
  }
  if (field === 'workout-note') {
    const workout = getWorkout(t.dataset.id);
    if (workout) { workout.notes = t.value; saveData(); }
    return true;
  }
  if (field === 'item-note') {
    const workout = getWorkout(ui.workoutId);
    const item = getItem(workout, t.dataset.id);
    if (item) { item.note = t.value; saveData(); }
    return true;
  }
  if (field === 'template-name') {
    const tpl = getTemplate(t.dataset.id);
    if (tpl) { tpl.name = t.value.trim() || 'Шаблон'; saveData(); }
    return true;
  }
  if (field === 'body-weight') {
    const v = num(t.value);
    data.settings.bodyWeightKg = v !== null && v > 0 ? Math.min(500, Math.round(v * 10) / 10) : null;
    if (v !== null && data.settings.bodyWeightKg !== v) t.value = fmtNum(data.settings.bodyWeightKg);
    saveData();
    return true;
  }
  if (field === 'rest-seconds') {
    const v = Math.min(600, Math.max(10, Number(t.value) || 90));
    data.settings.restSeconds = v;
    t.value = v;
    saveData();
    render();
    return true;
  }
  if (field === 'item-rest') {
    const workout = getWorkout(ui.workoutId);
    const item = getItem(workout, t.dataset.id);
    if (!item) return true;
    item.restSeconds = t.value ? Math.min(600, Math.max(10, Number(t.value) || 90)) : null;
    saveData();
    render();
    return true;
  }
  if (field === 'set-tag' || field === 'template-set-tag') {
    const template = field === 'template-set-tag';
    const tpl = template ? getTemplate(ui.templateId) : null;
    const workout = template ? null : getWorkout(ui.workoutId);
    const item = template ? tpl?.items.find((it) => it.id === t.dataset.item) : getItem(workout, t.dataset.item);
    const set = getSet(item, t.dataset.id);
    if (!set) return true;
    set.tag = SET_TAGS.some((x) => x.id === t.value) ? t.value : 'normal';
    saveData();
    render();
    return true;
  }
  if (field === 'cardio-profile' || field === 'template-cardio-profile') {
    const template = field === 'template-cardio-profile';
    const host = template ? getTemplate(ui.templateId) : getWorkout(ui.workoutId);
    const item = template ? host?.items.find((it) => it.id === t.dataset.id) : getItem(host, t.dataset.item);
    const set = getSet(item, template ? t.dataset.set : t.dataset.id);
    if (!set) return true;
    set.profile = CARDIO_PROFILES.some((p) => p.id === t.value) ? t.value : 'steady';
    saveData();
    render();
    return true;
  }
  if (field === 'template-item-rest') {
    const item = getTemplate(ui.templateId)?.items.find((it) => it.id === t.dataset.id);
    if (!item) return true;
    item.restSeconds = t.value ? Math.min(600, Math.max(10, Number(t.value) || 90)) : null;
    saveData();
    render();
    return true;
  }
  if (field === 'warmup-done') {
    const host = ui.view === 'template' ? getTemplate(ui.templateId) : getWorkout(ui.workoutId);
    if (!host?.warmup) return true;
    const id = t.dataset.id;
    const done = new Set(host.warmup.done || []);
    if (t.checked) done.add(id); else done.delete(id);
    host.warmup.done = [...done];
    saveData();
    render();
    return true;
  }
  if (field === 'warmup-duration' || field === 'template-warmup-duration') {
    const host = ui.view === 'template' ? getTemplate(ui.templateId) : getWorkout(ui.workoutId);
    if (!host?.warmup) return true;
    const id = t.dataset.id;
    const minutes = num(t.value);
    const current = (host.warmup.items || []).find((e) => e.id === id);
    const catalog = WARMUP_CATALOG.find((c) => c.id === id);
    if (minutes === null || minutes <= 0 || minutes > 60) {
      t.value = fmtMinutes(current?.durationSec ?? catalog?.durationSec ?? 60);
      toast('Длительность — от 0,1 до 60 минут', 'error');
      return true;
    }
    const durationSec = Math.max(1, Math.round(minutes * 60));
    if (current) current.durationSec = durationSec;
    else host.warmup.items.push({ id, name: catalog?.name || 'Упражнение для разминки', durationSec });
    saveData();
    render();
    return true;
  }
  if (field === 'template-rir') {
    const tpl = getTemplate(ui.templateId);
    const item = tpl?.items.find((it) => it.id === t.dataset.id);
    const set = item?.sets.find((s) => s.id === t.dataset.set);
    if (!set) return true;
    const rir = normalizeRir(t.value);
    if (rir === null) {
      t.value = set.rir ?? '';
      toast('RIR — число от 0 до 10', 'error');
      return true;
    }
    set.rir = rir;
    saveData();
    return true;
  }
  if (field === 'template-weight' || field === 'template-reps' || field === 'template-duration' ||
      field === 'template-duration-min' || field === 'template-speed' || field === 'template-incline' ||
      field === 'template-distance' || field === 'template-pace') {
    const tpl = getTemplate(ui.templateId);
    const item = tpl?.items.find((it) => it.id === t.dataset.id);
    const set = item?.sets.find((s) => s.id === t.dataset.set);
    if (!set) return true;
    const key = field === 'template-weight' ? 'weight'
      : field === 'template-reps' ? 'reps'
        : field === 'template-speed' ? 'speedKmh'
          : field === 'template-incline' ? 'inclinePct'
            : field === 'template-distance' ? 'distanceKm'
              : field === 'template-pace' ? 'paceSecPerKm' : 'durationSec';
    const value = num(t.value);
    if (value === null && t.value !== '') {
      t.value = field === 'template-duration-min' ? fmtMinutes(set.durationSec)
        : field === 'template-pace' ? fmtMinutes(set.paceSecPerKm) : (set[key] ?? '');
      toast('Введите корректное число', 'error');
      return true;
    }
    if (field === 'template-duration-min') set.durationSec = value === null ? '' : Math.max(0, Math.round(value * 60));
    else if (field === 'template-pace') set.paceSecPerKm = value === null ? '' : Math.max(0, Math.round(value * 60));
    else set[key] = value === null ? '' : key === 'durationSec' ? Math.max(0, Math.round(value)) : value;
    saveData();
    return true;
  }

  if (field === 'rir') {
    const workout = getWorkout(ui.workoutId);
    const item = getItem(workout, t.dataset.item);
    const set = getSet(item, t.dataset.id);
    if (!set) return true;
    const rir = normalizeRir(t.value);
    if (rir === null) {
      t.value = set.rir ?? '';
      toast('RIR — число от 0 до 10', 'error');
      return true;
    }
    set.rir = rir;
    saveData();
    return true;
  }
  if (field === 'weight' || field === 'reps' || field === 'duration' ||
      field === 'duration-min' || field === 'speed' || field === 'incline' ||
      field === 'distance' || field === 'pace') {
    const workout = getWorkout(ui.workoutId);
    const item = getItem(workout, t.dataset.item);
    const set = getSet(item, t.dataset.id);
    if (!set) return true;
    const key = field === 'duration' || field === 'duration-min' ? 'durationSec'
      : field === 'speed' ? 'speedKmh' : field === 'incline' ? 'inclinePct'
        : field === 'distance' ? 'distanceKm' : field === 'pace' ? 'paceSecPerKm' : field;
    const value = num(t.value);
    if (value === null && t.value !== '') {
      t.value = field === 'duration-min' ? fmtMinutes(set.durationSec)
        : field === 'pace' ? fmtMinutes(set.paceSecPerKm) : (set[key] ?? '');
      toast('Введите корректное число', 'error');
      return true;
    }
    // Правка уже заполненного подхода не должна запускать отдых — только новый ввод.
    // Состояние поля запоминается на focusin: к моменту change/Enter set.reps уже
    // обновлён обработчиком input, и проверка по нему всегда давала false.
    const firstReps = (field === 'reps' || field === 'duration' || field === 'duration-min' ||
      field === 'pace' || field === 'distance') && t.dataset.repsWasEmpty === '1';
    if (field === 'duration-min') set.durationSec = value === null ? '' : Math.max(0, Math.round(value * 60));
    else if (field === 'pace') set.paceSecPerKm = value === null ? '' : Math.max(0, Math.round(value * 60));
    else set[key] = value === null ? '' : key === 'durationSec' ? Math.max(0, Math.round(value)) : value;
    if (value !== null && value > 0) {
      if (ensureWorkoutStarted(workout)) refreshWorkoutDurationCard(workout);
      recordExerciseUse(exerciseKey(item));
    }
    saveData();

    if (field === 'weight' || field === 'reps' || field === 'duration' || field === 'duration-min') {
      refreshWorkoutMuscleVolume(workout);
      refreshWorkoutGroupCard(workout);
    }

    if (announcePR && field === 'weight' && value !== null && value > 0 && !isWarmup(set)) {
      const key = exerciseKey(item);
      if (oneRepMax(set) > bestOtherOneRep(key, set.id) + 0.001) {
        toast('Новый личный рекорд!', 'success');
      }
    }
    // Автоотдых: только сегодняшняя тренировка, только рабочий подход,
    // только первое заполнение повторений. Кнопки ±2,5 и правка старых подходов отдых не запускают.
    if (announcePR && (field === 'reps' || field === 'duration' || field === 'duration-min') && firstReps && data.settings.autoRest &&
        value !== null && value > 0 && !timer && !modalState && !isWarmup(set) &&
        workout && workout.date === dateStr()) {
      startRestForSet(item, set, workout);
    }
    return true;
  }
  return false;
}

const instantFields = new Set([
  'weight', 'reps', 'rir', 'duration', 'template-weight', 'template-reps', 'template-rir', 'template-duration',
  'warmup-done'
]);

function flushFieldTimers(announce = false) {
  fieldTimers.forEach((entry, key) => {
    clearTimeout(entry.id);
    fieldTimers.delete(key);
    if (document.contains(entry.el)) applyField(entry.el, announce);
  });
}

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'pick-search') { updatePickerList(t.value); return; }
  if (t.id === 'new-ex-name' || t.id === 'pick-name') { applySuggestedGroups(t.value); return; }
  if (t.id === 'library-search') {
    ui.exerciseFilter = t.value;
    render({ focusKey: 'library-search' });
    return;
  }
  if (t.id === 'history-search') {
    ui.workoutSearch = t.value;
    render({ focusKey: 'history-search' });
    return;
  }
  if (t.id === 'progress-exercise-search') {
    ui.progressExerciseSearch = t.value;
    render({ focusKey: 'progress-exercise-search' });
    return;
  }
  const field = t.dataset.field;
  if (instantFields.has(field)) { applyField(t, false); return; }
  if (!liveFields.has(field)) return;
  const key = fieldKey(t);
  const prev = fieldTimers.get(key);
  if (prev) clearTimeout(prev.id);
  const id = setTimeout(() => {
    fieldTimers.delete(key);
    applyField(t, false);
  }, 300);
  fieldTimers.set(key, { id, el: t });
});

document.addEventListener('compositionend', (e) => {
  if (instantFields.has(e.target.dataset.field)) applyField(e.target, false);
});

// Повторения: запоминаем «было пусто» в момент фокуса — к change/Enter значение уже введено.
document.addEventListener('focusin', (e) => {
  const t = e.target;
  if (!t || !['reps', 'duration', 'duration-min'].includes(t.dataset.field)) return;
  const set = getSet(getItem(getWorkout(ui.workoutId), t.dataset.item), t.dataset.id);
  const fieldValue = t.dataset.field === 'reps' ? set?.reps : set?.durationSec;
  t.dataset.repsWasEmpty = !set || !fieldValue || Number(fieldValue) === 0 ? '1' : '0';
  // Поле создано до ввода — значит, это новый подход, даже если render ещё не прошёл.
  if (t.dataset.fresh === '1') t.dataset.repsWasEmpty = '1';
});

// Enter в повторениях: сохраняем значение и запускаем отдых одним движением.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const t = e.target;
  if (t?.id === 'unlock-pin') { e.preventDefault(); unlockWithPin(); return; }
  if (!t || !['reps', 'duration', 'duration-min'].includes(t.dataset.field)) return;
  e.preventDefault();
  const key = fieldKey(t);
  const prev = key && fieldTimers.get(key);
  if (prev) { clearTimeout(prev.id); fieldTimers.delete(key); }
  // Без состояния с focusin (например, программный ввод) считаем по сохранённым данным,
  // но до applyField — иначе set.reps уже перезаписан.
  if (!t.dataset.repsWasEmpty) {
    const set = getSet(getItem(getWorkout(ui.workoutId), t.dataset.item), t.dataset.id);
    const fieldValue = t.dataset.field === 'reps' ? set?.reps : set?.durationSec;
    t.dataset.repsWasEmpty = !set || !fieldValue || Number(fieldValue) === 0 ? '1' : '0';
  }
  applyField(t, true);
  // applyField уже запускает автоотдых, когда он включён; без автоотдыха —
  // подтверждаем ввод и запускаем отдых явно, чтобы Enter всегда работал одинаково.
  if (!data.settings.autoRest && !timer && !modalState) {
    const workout = getWorkout(ui.workoutId);
    const item = getItem(workout, t.dataset.item);
    const set = getSet(item, t.dataset.id);
    if (item && set && !isWarmup(set) && workout && workout.date === dateStr() &&
        (num(t.value) ?? 0) > 0) {
      startRestForSet(item, set, workout);
    }
  }
});

document.addEventListener('change', (e) => {
  const t = e.target;

  if (t.id === 'import-file' || t.id === 'import-csv-file') {
    const file = t.files && t.files[0];
    t.value = '';
    if (!file) return;
    const reader = new FileReader();
    if (t.id === 'import-csv-file') {
      reader.onload = () => handleCsvImport(String(reader.result));
    } else {
      reader.onload = () => handleImport(String(reader.result));
    }
    reader.onerror = () => toast('Не удалось прочитать файл', 'error');
    reader.readAsText(file);
    return;
  }

  if (t.id === 'library-equipment') { ui.exerciseEquipmentFilter = t.value; render(); return; }
  if (t.id === 'progress-group') { ui.progressGroupFilter = t.value; render(); return; }
  if (t.id === 'measurement-metric') { ui.measurementMetric = t.value; render(); return; }
  if (t.id === 'measurement-photo-file') {
    const file = t.files && t.files[0];
    t.value = '';
    if (file) handlePhotoFile(file);
    return;
  }

  const key = fieldKey(t);
  const prev = key && fieldTimers.get(key);
  if (prev) { clearTimeout(prev.id); fieldTimers.delete(key); }
  applyField(t, true);
});

// Состояние панели популярных упражнений живёт в ui: перерисовка экрана его не сбрасывает.
// Слушаем в фазе перехвата: toggle у details может не всплывать.
document.addEventListener('toggle', (e) => {
  const panel = e.target;
  if (!panel || typeof panel.matches !== 'function') return;
  if (panel.matches('.popular-panel')) ui.popularPanelOpen = panel.open;
  if (panel.matches('.muscle-volume-card')) ui.muscleVolumeOpen = panel.open;
}, true);

let hiddenAt = 0;

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    storageSet(HIDDEN_AT_KEY, hiddenAt);
    flushFieldTimers(false);
    persistSecure();
    return;
  }
  const limit = autoLockSeconds();
  const since = hiddenAt || Number(storageGet(HIDDEN_AT_KEY) || 0);
  storageRemove(HIDDEN_AT_KEY);
  hiddenAt = 0;
  if (limit > 0 && secureMode && secureUnlocked && since && Date.now() - since >= limit * 1000) {
    lockNow();
    return;
  }
  flushFieldTimers(false);
  checkReminder();
  syncNativeTimer();
  if (timer) { tickTimer(); renderTimerBanner(); }
});

window.addEventListener('focus', () => { flushFieldTimers(false); syncNativeTimer(); });

function flushOnExit() {
  flushFieldTimers(false);
  persistSecure();
  if (secureMode && secureUnlocked && autoLockSeconds() > 0) {
    hiddenAt = Date.now();
    storageSet(HIDDEN_AT_KEY, hiddenAt);
    lockNow();
  }
}

window.addEventListener('pagehide', flushOnExit);
window.addEventListener('beforeunload', () => {
  flushFieldTimers(false);
  persistSecure();
  if (timerInterval) clearInterval(timerInterval);
});

/* ---------- Запуск ---------- */

function startApp() {
  const native = nativeTimer();
  // Старый уже прочитанный таймер не должен держать плашку «Отдых завершён» до нажатия «Ок».
  // Недавние таймеры оставляем как есть — они ещё могут быть нужны пользователю.
  if (timer && timer.alerted && timer.endAt && Date.now() - timer.endAt > 60 * 60 * 1000) {
    stopRest(false);
  }
  if (timer && native) {
    try {
      const payload = JSON.stringify({
        avgRest: timer.details?.avgRest || data.settings.restSeconds,
        next: timer.details?.next || '',
        current: timer.details?.current || ''
      });
      if (timer.paused && typeof native.startPausedRest === 'function') {
        const left = Math.max(1, Math.ceil((timer.leftMs || 1000) / 1000));
        const result = Number(native.startPausedRest(left, timer.name || '', data.settings.alertType, payload));
        if (Number.isFinite(result) && result > 0) timer.leftMs = result;
        timer.native = true;
      } else if (!timer.paused && timer.endAt > Date.now()) {
        const left = Math.ceil((timer.endAt - Date.now()) / 1000);
        const result = Number(native.startRest(left, timer.name || '', data.settings.alertType, payload));
        if (Number.isFinite(result) && result > 0) timer.endAt = result;
        timer.native = true;
      }
    } catch (err) { /* ignore */ }
  }
  pruneEmptyWorkouts();
  const todayWorkout = data.workouts
    .filter((w) => w.date === dateStr() && workoutHasData(w))
    .sort((a, b) => b.id.localeCompare(a.id))[0];
  if (todayWorkout) { ui.view = 'workout'; ui.workoutId = todayWorkout.id; }
  render();
  syncNativeTimer();
  syncReminder();
  maybeAutoBackup();
  setKeepAwake(!!data.settings.keepAwake);

  if (timer?.paused) {
    renderTimerBanner();
  } else if (timer && Date.now() >= timer.endAt) {
    // Если уведомление уже показано до перезапуска — не повторяем его.
    if (!timer.alerted) {
      timer.alerted = true;
      saveTimer();
      fireAlert();
    }
    renderTimerBanner();
  } else if (timer) {
    timerInterval = setInterval(tickTimer, 500);
    renderTimerBanner();
  }

}

const LAUNCH_SPLASH_MIN_MS = 1000;

function launchSplashVisibleFor() {
  try {
    if (window.performance && performance.getEntriesByType) {
      const paints = performance.getEntriesByType('paint')
        .filter((e) => e.name === 'first-paint' || e.name === 'first-contentful-paint')
        .map((e) => e.startTime);
      if (paints.length) return performance.now() - Math.min(...paints);
    }
  } catch (err) { /* ignore */ }
  return window.performance ? performance.now() : LAUNCH_SPLASH_MIN_MS;
}

function setupLaunchSplash() {
  const splash = $('#launch-splash');
  if (!splash) return;
  splash.addEventListener('animationend', (event) => {
    if (event.target === splash && event.animationName === 'launchSplashOut') {
      splash.remove();
      syncNativeSystemBars(resolvedThemeId());
    }
  });
  // Анимация появления запускается сразу из CSS, поэтому сплэш с логотипом виден
  // с первого кадра страницы. Убираем его только после инициализации приложения
  // и не раньше, чем он пробудет на экране хотя бы LAUNCH_SPLASH_MIN_MS.
  const wait = Math.max(0, LAUNCH_SPLASH_MIN_MS - launchSplashVisibleFor());
  setTimeout(() => {
    if (splash.isConnected) {
      splash.classList.add('launch-done');
      // Переключаем значки системных баров заранее, на старте затухания сплэша,
      // чтобы к моменту появления светлого экрана они уже были контрастными.
      syncNativeSystemBars(resolvedThemeId());
    }
  }, wait);
}

function initCommon() {
  setupLaunchSplash();
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modalState) closeModal(); });

  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', () => { if (data.settings.theme === 'system') applyTheme(); });
  }

  if (serviceWorkerAvailable()) {
    navigator.serviceWorker.register('./sw.js').then(setupServiceWorker).catch(() => {});
  }

  if (!nativeBridge()) {
    window.addEventListener('beforeinstallprompt', (event) => {
      // Не даём браузеру показать собственную плашку: кнопка в приложении понятнее.
      try { event.preventDefault(); } catch (err) { /* ignore */ }
      deferredInstallPrompt = event;
      render();
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      storageSet(INSTALL_HINT_KEY, '1');
      render();
    });
  }
}

window.onBiometricEnrollResult = function (ok, message) {
  if (ok) { toast('Вход по биометрии включён', 'success'); render(); }
  else { toast(message || 'Не удалось включить биометрию', 'error'); render(); }
};

window.onBiometricUnlockResult = function (ok, value) {
  if (ok) {
    const input = $('#unlock-pin');
    if (input) input.value = value;
    resetPinAttempts();
    unlockWithPin();
  } else {
    const msg = typeof value === 'string' ? value : '';
    if (msg) pinError(msg);
    const input = $('#unlock-pin');
    if (input) input.focus();
  }
};

function init() {
  initCommon();
  if (secureMode && !secureUnlocked) { renderLockScreen(); return; }
  startApp();
}

init();
