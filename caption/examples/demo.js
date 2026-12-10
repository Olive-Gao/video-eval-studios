const DEFAULT_TASKS = [
  {
    "task_id": "CAP_DEMO_001",
    "title": "01｜林间小径慢跑",
    "batch": "素材复核示例",
    "duration": 13,
    "entities": [
      {
        "id": "主体1",
        "desc": "穿粉红色拉链运动上衣的跑者",
        "shots": "片段 1",
        "note": "面朝镜头，位于小径中央附近。"
      },
      {
        "id": "环境",
        "desc": "落叶小径与树干",
        "shots": "片段 1",
        "note": "小径从人物身后延伸向画面右后方。"
      }
    ],
    "shots": [
      {
        "id": "S1",
        "label": "片段 1",
        "start": 0,
        "end": 13,
        "visual_raw": "镜头从背后拍摄跑者。她穿粉红色运动上衣，屈肘交替摆臂，沿铺着落叶的小径跑动。树间的阳光交替照亮她的脸和衣袖。",
        "visual_cur": "镜头从正面拍摄跑者。她穿粉红色运动上衣，屈肘交替摆臂，沿铺着落叶的小径跑动。树间的阳光交替照亮她的脸和衣袖。",
        "audio_raw": "可听见脚踩落叶的沙沙声。",
        "audio_cur": "源视频无音轨。"
      }
    ],
    "feedbacks": [
      {
        "id": "FB_1_1",
        "shot_id": "S1",
        "track": "visual",
        "category": "拍摄方位",
        "old_text": "镜头从背后拍摄跑者",
        "new_text": "镜头从正面拍摄跑者",
        "reason": "跑者的脸和上衣前襟的拉链持续可见。",
        "status": "pending"
      },
      {
        "id": "FB_1_2",
        "shot_id": "S1",
        "track": "audio",
        "category": "音轨核验",
        "old_text": "可听见脚踩落叶的沙沙声。",
        "new_text": "源视频无音轨。",
        "reason": "文件中只有视频流。画面中的落叶不能作为脚步声的依据。",
        "status": "pending"
      }
    ]
  },
  {
    "task_id": "CAP_DEMO_002",
    "title": "02｜雪山上的闪光与烟尘",
    "batch": "素材复核示例",
    "duration": 10.625,
    "entities": [
      {
        "id": "环境",
        "desc": "积雪覆盖的山脊与裸露的岩面",
        "shots": "片段 1–2",
        "note": "左侧尖峰与中央山脊可用来定位闪光。"
      },
      {
        "id": "主体1",
        "desc": "亮点与随后扬起的灰色烟尘",
        "shots": "片段 2",
        "note": "亮点从右上方向左下方移动，烟尘在近处山坡上扩开。"
      }
    ],
    "shots": [
      {
        "id": "S1",
        "label": "片段 1",
        "start": 0,
        "end": 2,
        "visual_raw": "画面俯瞰连绵的雪山。左侧尖峰露出深色岩石，山脊向画面中央延伸。白色积雪与背光坡面上的橙红色阴影相间。",
        "visual_cur": "画面俯瞰连绵的雪山。左侧尖峰露出深色岩石，山脊向画面中央延伸。白色积雪与背光坡面上的蓝灰色阴影相间。",
        "audio_raw": "源视频无音轨。",
        "audio_cur": "源视频无音轨。"
      },
      {
        "id": "S2",
        "label": "片段 2",
        "start": 2,
        "end": 10.625,
        "visual_raw": "一个亮点从画面左下方向右上方划过，身后拖着细长的亮线。近处山坡短暂闪亮，随后灰色烟尘向外扩散，遮住部分岩面。",
        "visual_cur": "一个亮点从画面右上方向左下方划过，身后拖着细长的亮线。近处山坡短暂闪亮，随后灰色烟尘向外扩散，遮住部分岩面。",
        "audio_raw": "闪光后传来一声巨响。",
        "audio_cur": "源视频无音轨。"
      }
    ],
    "feedbacks": [
      {
        "id": "FB_2_1",
        "shot_id": "S1",
        "track": "visual",
        "category": "明暗与色调",
        "old_text": "背光坡面上的橙红色阴影",
        "new_text": "背光坡面上的蓝灰色阴影",
        "reason": "对照亮部的白雪，背光坡面呈蓝灰色。",
        "status": "pending"
      },
      {
        "id": "FB_2_2",
        "shot_id": "S2",
        "track": "visual",
        "category": "运动方向",
        "old_text": "从画面左下方向右上方划过",
        "new_text": "从画面右上方向左下方划过",
        "reason": "对照亮点最先出现的位置与近处山坡的闪光位置，可以确认移动方向。",
        "status": "pending"
      },
      {
        "id": "FB_2_3",
        "shot_id": "S2",
        "track": "audio",
        "category": "音轨核验",
        "old_text": "闪光后传来一声巨响。",
        "new_text": "源视频无音轨。",
        "reason": "画面可见闪光和烟尘，源文件没有可供核对的声音。",
        "status": "pending"
      }
    ]
  },
  {
    "task_id": "CAP_DEMO_003",
    "title": "03｜逆光下的公园道路跑步",
    "batch": "素材复核示例",
    "duration": 8.76,
    "entities": [
      {
        "id": "主体1",
        "desc": "穿深色运动服和亮粉色跑鞋的跑者",
        "shots": "片段 1",
        "note": "面朝镜头，沿道路中央的白线跑动。"
      },
      {
        "id": "环境",
        "desc": "道路白线、路灯与两侧灌木",
        "shots": "片段 1",
        "note": "白线从画面下缘通向人物脚下，长影落向画面右侧。"
      }
    ],
    "shots": [
      {
        "id": "S1",
        "label": "片段 1",
        "start": 0,
        "end": 8.76,
        "visual_raw": "全景中，跑者背对镜头沿路中央的白线跑去，双臂交替摆动，亮粉色跑鞋在深色路面上格外醒目。金色光线从画面左侧照入，长影斜落在左侧路面。",
        "visual_cur": "全景中，跑者面朝镜头沿路中央的白线跑来，双臂交替摆动，亮粉色跑鞋在深色路面上格外醒目。金色光线从画面左侧照入，长影斜落在右侧路面。",
        "audio_raw": "源视频无音轨。",
        "audio_cur": "源视频无音轨。"
      }
    ],
    "feedbacks": [
      {
        "id": "FB_3_1",
        "shot_id": "S1",
        "track": "visual",
        "category": "人物朝向",
        "old_text": "跑者背对镜头沿路中央的白线跑去",
        "new_text": "跑者面朝镜头沿路中央的白线跑来",
        "reason": "人物正面可见，两脚沿白线交替向镜头方向迈步。",
        "status": "pending"
      },
      {
        "id": "FB_3_2",
        "shot_id": "S1",
        "track": "visual",
        "category": "光影方位",
        "old_text": "长影斜落在左侧路面",
        "new_text": "长影斜落在右侧路面",
        "reason": "从跑者脚下沿影子看，长影向画面右侧延伸。",
        "status": "pending"
      }
    ]
  }
];
const demoSources = {
  "CAP_DEMO_001": "forest-run.mp4",
  "CAP_DEMO_002": "snow-mountain.mp4",
  "CAP_DEMO_003": "park-run.mp4"
};