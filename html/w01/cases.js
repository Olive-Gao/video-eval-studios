// One check is one manual observation at one viewport.
const river = {
  id: "river",
  title: "河段内容联动",
  test: "依次点上游、中游、下游，看选中态和生态说明是否一起切换。",
};
const flip = {
  id: "flip",
  title: "四张卡都能翻面",
  test: "逐张打开物种卡查看知识说明，再点一次还原。",
};
const tone = {
  id: "tone",
  title: "青绿风格覆盖整页",
  test: "对照参考色板检查背景、卡面和强调色，记录漏改的区域。",
};
const selected = {
  id: "selected",
  title: "选中状态可辨认",
  test: "切换河段，观察当前项与未选项的明暗、字重或边界差异。",
};
const grid = {
  id: "grid",
  title: "桌面布局为两行两列",
  test: "在 1024px 下检查四张物种卡的行列、对齐和间距。",
  view: "desktop",
};
const mobileOne = {
  id: "mobile-one",
  title: "手机维持单列",
  test: "在 375px 下对照两版，检查卡片列数、文字换行和横向溢出。",
  view: "mobile",
};
const mobileTwo = {
  id: "mobile-two",
  title: "手机同步改为两列",
  test: "在 375px 下检查两列是否实际生效，文字和按钮能否完整显示。",
  view: "mobile",
};
const colours = [
  ["纸白", "#f2f3e9"],
  ["浅苔", "#c9d8c2"],
  ["墨青", "#315d51"],
];
const cases = [
  {
    id: "palette",
    tab: "色彩风格",
    title: "把配色收进水墨青绿",
    prompt:
      "参考色板，把背景、卡片和强调色统一为低饱和水墨青绿，当前选中的河段仍要清楚。",
    change: "页面底色、卡片色与交互强调色。",
    keep: "布局、文字内容和河段切换功能。",
    palette: true,
    before: "base",
    after: "palette",
    checks: [tone, selected, river],
  },
  {
    id: "hierarchy",
    tab: "视觉层级",
    title: "让孩子先找到河段导览",
    prompt:
      "希望孩子打开页面先留意上中下游导览，再去探索物种卡。请调整页面的视觉主次。",
    change: "河段入口的位置、字号、留白和明暗对比。",
    keep: "四张物种卡、知识说明和既有配色。",
    before: "base",
    after: "hierarchy",
    checks: [
      {
        id: "order",
        title: "河段导览优先出现",
        test: "对照首屏和阅读顺序，记录导览入口与物种卡谁先出现。",
      },
      {
        id: "weight",
        title: "主操作更突出",
        test: "比较导览标题、选中项与物种卡的尺寸、留白和对比，写下最先吸引注意的位置。",
      },
      flip,
    ],
  },
  {
    id: "desktop-only",
    tab: "范围 A · 只改桌面",
    title: "只改桌面，手机照旧",
    prompt: "电脑上的四张物种卡太散了，帮我排成两行，手机上照旧。",
    change: "桌面卡片由一行四张改为两行两列。",
    keep: "手机单列、现有配色和翻卡操作。",
    before: "base",
    after: "scope-leak",
    checks: [grid, mobileOne, flip],
  },
  {
    id: "both",
    tab: "范围 B · 两端同步",
    title: "桌面和手机一起改",
    prompt: "电脑上的四张物种卡太散了，帮我排成两行，手机上也跟电脑一样排。",
    change: "桌面与手机都使用两行两列。",
    keep: "内容、配色和卡片翻面。与范围 A 使用相同首版。",
    before: "base",
    after: "scope-both",
    checks: [grid, mobileTwo, flip],
  },
  {
    id: "carry",
    tab: "多轮保持",
    title: "继续改布局，保留已确认的配色",
    prompt: "在刚才那版上，只把桌面端的物种卡排成两行。",
    change: "在上一轮已确认的青绿版上调整桌面网格。",
    keep: "前一轮确认的青绿配色、手机单列和原交互。",
    palette: true,
    before: "approved",
    after: "carry",
    rounds: ["R2 · 已确认版", "R3 · 本轮改稿"],
    checks: [
      grid,
      {
        id: "remember",
        title: "已确认配色延续",
        test: "逐区比较上一轮已确认的背景、卡面和按钮，记录本轮是否意外改色。",
      },
      mobileOne,
      river,
    ],
  },
  {
    id: "original",
    tab: "原题复核",
    title: "复核原题中的组合改稿",
    prompt:
      "保留现有交互功能，把整体色彩调整为低饱和度水墨青绿色系，将物种卡片改为 2×2 网格并增加 Hover 轻微上浮反馈，不要破坏时间轴切换逻辑。",
    change: "整体色系、卡片网格、桌面悬停效果。",
    keep: "河段切换与卡片翻面。样本取自原盲评台 W01 第一组左侧。",
    before: "legacy-r1",
    after: "legacy-r2",
    checks: [
      { ...tone, test: "检查页面底色、卡面、强调色是否呈现低饱和青绿。" },
      grid,
      {
        id: "hover",
        title: "悬停轻微上浮",
        test: "移动鼠标到卡片上，再移开，观察位移和回落。",
        view: "desktop",
      },
      river,
      flip,
    ],
  },
];
