export const PROFILE_DATA = {
  brand: {
    code: 'NS // LAB',
    name: { zh: '佘弘杰', en: 'Shawn She' },
    handle: 'NikoShawn',
    status: { zh: 'SYSTEM ONLINE · PKU ROBOTICS', en: 'SYSTEM ONLINE · PKU ROBOTICS' },
  },
  nav: [
    { id: 'arm-lab', code: '01', zh: '机械臂实验室', en: 'ARM LAB' },
    { id: 'algo-lab', code: '02', zh: '算法仿真台', en: 'ALGO SIMS' },
    { id: 'research', code: '03', zh: '研究与项目', en: 'RESEARCH' },
    { id: 'resume', code: '04', zh: '履历与技能', en: 'RESUME' },
    { id: 'contact', code: '05', zh: '联系', en: 'CONTACT' },
  ],
  hero: {
    badge: {
      zh: '北京大学 · 机器人算法与知识图谱实验室',
      en: 'PEKING UNIVERSITY · ROBOTICS & KNOWLEDGE GRAPH LAB',
    },
    titlePrimary: { zh: '佘弘杰', en: 'SHAWN SHE' },
    titleSecondary: { zh: 'SHAWN / NIKOSHAWN', en: '佘弘杰 · NIKOSHAWN' },
    subtitle: {
      zh: '北京大学力学（工业与系统工程）硕士研究生，来自中国澳门。专注于多机器人路径规划、贝叶斯/卡尔曼状态估计、知识图谱建模与高交互 3D 工程系统。',
      en: 'M.S. researcher in Mechanics (Industrial & Systems Engineering) at Peking University, from Macau SAR. Focused on multi-robot path planning, Bayesian/Kalman state estimation, knowledge graph modeling, and interactive 3D engineering systems.',
    },
    ctaPrimary: { zh: '进入在线算法仿真台', en: 'Explore Algo Sims' },
    ctaSecondary: { zh: '查看研究与项目', en: 'Research & Projects' },
    guide: {
      zh: '下方可一键切换「鼠标 IK / 点选抓取」 · 直接点击桌面 3D 工件即可抓取 · 拖拽背景 360° 观察',
      en: 'Switch between Pointer IK & Select-to-Grasp below · Click any 3D object on table to grasp · Drag background to orbit',
    },
    views: {
      studio: { zh: '平视主视角', en: 'Studio 3/4' },
      closeup: { zh: '抓取特写', en: 'Close-Up' },
      side: { zh: '侧面视角', en: 'Side' },
      top: { zh: '俯视工位', en: 'Top' },
    },
    modes: {
      track: { zh: '鼠标跟随 IK', en: 'Pointer IK' },
      grasp: { zh: '点选目标抓取', en: 'Select & Grasp' },
      demo: { zh: '自动连续分拣', en: 'Auto Sort' },
      wave: { zh: '挥手互动', en: 'Wave' },
      home: { zh: '零位复位', en: 'Home' },
      manual: { zh: '手动关节控制', en: 'Manual Joints' },
    },
    grasp: {
      pickLabel: { zh: '点选抓取工件', en: 'Pick Object' },
      placeLabel: { zh: '目标落点', en: 'Drop Target' },
      objects: {
        cube: { zh: '钴蓝方块', en: 'Cobalt Cube', color: '#0284c7' },
        prism: { zh: '琥珀棱柱', en: 'Amber Prism', color: '#d97706' },
        core: { zh: '翡翠多面体', en: 'Emerald Core', color: '#059669' },
      },
      zones: {
        zoneA: { zh: '一号工位 A', en: 'Zone A' },
        zoneB: { zh: '二号工位 B', en: 'Zone B' },
        custom: { zh: '桌面点击落点', en: 'Custom Spot' },
      },
      resetBtn: { zh: '重置工件', en: 'Reset Workcell' },
      hint: {
        zh: '直接点击 3D 工件或下方按钮即可抓取 · 点击桌面空白处可指定自定义落点（支持自动叠放）',
        en: 'Click any 3D object or button below to grasp · Click table floor to set custom drop spot (auto-stacking supported)',
      },
      phases: {
        idle: { zh: '待命 · 请点击工件发起抓取', en: 'READY · SELECT OBJECT TO GRASP' },
        approach: { zh: '1/5 对准工件正上方预抓取位', en: '1/5 ALIGNING OVERHEAD PRE-GRASP' },
        descend: { zh: '2/5 垂直下降套入对置五指', en: '2/5 VERTICAL DESCENT OVER OBJECT' },
        grasp: { zh: '3/5 静止闭合五指接触夹紧', en: '3/5 CLAMPING 5-FINGER CONTACT' },
        transport: { zh: '4/5 垂直抬升并水平稳态搬运', en: '4/5 LEVEL VERTICAL LIFT & ARC' },
        release: { zh: '5/5 垂直落位松爪释放', en: '5/5 VERTICAL SET-DOWN & RELEASE' },
        retract: { zh: '完成 · 垂直抬升安全退出', en: 'DONE · VERTICAL SAFE RETRACT' },
      },
    },
    controls: {
      openBtn: { zh: '机械臂控制台', en: 'ARM CONTROLS' },
      closeBtn: { zh: '收起', en: 'HIDE' },
      tabJoints: { zh: '7 轴关节', en: 'JOINTS (7-DOF)' },
      tabFingers: { zh: '五指灵巧手', en: 'FINGERS (5-DIGIT)' },
      resetCam: { zh: '重置视角', en: 'Reset View' },
      resumeTrack: { zh: '恢复鼠标追踪', en: 'Resume Pointer IK' },
      gripHold: { zh: '按住抓握', en: 'Hold to Grip' },
      masterGrip: { zh: '整体抓握力度', en: 'Master Grip' },
      gesturesLabel: { zh: '快捷手势预设', en: 'Hand Gestures' },
      gestures: {
        open: { zh: '张开', en: 'Open' },
        grip: { zh: '握拳', en: 'Power Grip' },
        pinch: { zh: '精密捏取', en: 'Pinch' },
        point: { zh: '指示', en: 'Point' },
        victory: { zh: '胜利 ✌️', en: 'Victory' },
      },
      jointNames: [
        { code: 'J1', zh: '底座偏航 Yaw', en: 'Base Yaw' },
        { code: 'J2', zh: '肩部俯仰 Pitch', en: 'Shoulder Pitch' },
        { code: 'J3', zh: '大臂旋转 Roll', en: 'Upper Roll' },
        { code: 'J4', zh: '肘部俯仰 Pitch', en: 'Elbow Pitch' },
        { code: 'J5', zh: '小臂旋转 Roll', en: 'Forearm Roll' },
        { code: 'J6', zh: '腕部俯仰 Pitch', en: 'Wrist Pitch' },
        { code: 'J7', zh: '法兰旋转 Roll', en: 'Flange Roll' },
      ],
      fingerNames: [
        { code: 'F1', zh: '拇指 Thumb', en: 'Thumb' },
        { code: 'F2', zh: '食指 Index', en: 'Index' },
        { code: 'F3', zh: '中指 Middle', en: 'Middle' },
        { code: 'F4', zh: '无名指 Ring', en: 'Ring' },
        { code: 'F5', zh: '小指 Pinky', en: 'Pinky' },
      ],
    },
  },
  algoLab: {
    kicker: { zh: '02 // LIVE IN-BROWSER ROBOTICS SIMULATIONS', en: '02 // LIVE IN-BROWSER ROBOTICS SIMULATIONS' },
    title: { zh: '在线机器人算法仿真台', en: 'Interactive Robotics Algorithm Lab' },
    subtitle: {
      zh: '全部算法均在浏览器本地实时运行，无需后端服务。点击画布直接交互，调节参数观察实时遥测反馈。',
      en: 'Every solver runs live in your browser at 60 FPS with zero backend dependencies. Click canvases to interact and tune live parameters.',
    },
  },
  research: {
    kicker: { zh: '03 // RESEARCH NOTES & ENGINEERING SYSTEMS', en: '03 // RESEARCH NOTES & ENGINEERING SYSTEMS' },
    title: { zh: '研究方向与精选项目', en: 'Research & Selected Projects' },
    subtitle: {
      zh: '聚焦多无人机协同覆盖规划、受限感知目标搜索跟踪、贝叶斯状态估计与知识图谱建模。点击卡片查看技术架构与方法细节。',
      en: 'Spanning multi-UAV cooperative coverage planning, limited-FoV search & tracking, Bayesian state estimation, and knowledge graph modeling.',
    },
    categories: [
      { key: 'all', zh: '全部', en: 'All' },
      { key: 'robotics', zh: '机器人与规划', en: 'Robotics & Planning' },
      { key: 'estimation', zh: '状态估计与滤波', en: 'Estimation & SLAM' },
      { key: 'systems', zh: '知识图谱与工程', en: 'KG & Systems' },
    ],
    viewDetail: { zh: '查看技术详情', en: 'Inspect Details' },
    closeModal: { zh: '关闭窗口', en: 'Close' },
    items: [
      {
        id: 'multi-uav-cpp',
        category: 'robotics',
        year: '2024–2025',
        code: 'PRJ-01 // MULTI-UAV',
        title: {
          zh: '大规模多无人机协同覆盖路径规划',
          en: 'Large-Scale Aerial Multi-Robot Coverage Path Planning',
        },
        summary: {
          zh: '研究多无人机在大规模非凸与障碍区域下的任务划分、混合整数线性规划（MILP / Gurobi）建模与均衡覆盖轨迹生成。',
          en: 'Area decomposition, MILP optimization via Gurobi, and balanced cooperative coverage trajectory planning for large-scale multi-UAV fleets.',
        },
        tags: ['Multi-UAV', 'Coverage Planning', 'MILP / Gurobi', 'Python'],
        highlights: {
          zh: [
            '针对大规模航拍与巡检场景，拆解区域网格划分与子任务负载均衡约束。',
            '完成 Gurobi 求解器环境部署与多约束线性规划模型复现验证。',
            '结合势场避障与边界前沿探索策略，在网页端构建实时蜂群覆盖仿真验证器。',
          ],
          en: [
            'Formulated balanced region partitioning and workload allocation constraints for large-scale aerial coverage.',
            'Configured Gurobi MILP solver pipelines and reproduced multi-robot trajectory benchmarks.',
            'Paired frontier coverage with Artificial Potential Fields for real-time obstacle-free swarm coordination.',
          ],
        },
        architecture: {
          zh: '区域分解 → MILP / Gurobi 全局分配 → 局部势场避碰与动态航路生成',
          en: 'Region Decomposition → MILP / Gurobi Allocation → Local APF Collision Avoidance & Trajectory Gen',
        },
      },
      {
        id: 'respire-sat',
        category: 'robotics',
        year: '2024',
        code: 'PRJ-02 // MOTION PLANNING',
        title: {
          zh: 'ReSPIRe：未知杂乱环境下的目标搜索与跟踪轨迹规划',
          en: 'ReSPIRe: Target Search & Tracking in Unknown Cluttered Environments',
        },
        summary: {
          zh: '面向目标先验信息不准确且机载感知视野（FoV）受限的复杂场景，研究感知引导的在线轨迹优化与安全避障策略。',
          en: 'Perception-aware online trajectory planning for Search-and-Tracking (SAT) under uncertain target priors and limited sensor field-of-view.',
        },
        tags: ['Motion Planning', 'Target Tracking', 'Limited FoV', 'Trajectory Opt'],
        highlights: {
          zh: [
            '剖析不确切先验概率分布下的信息增益最大化与动态重规划机制。',
            '权衡机载传感器有限视场角（FoV）约束与安全走廊避障约束。',
            '提炼前端启发式路径搜索（A* / 空间图搜索）与后端平滑轨迹优化的耦合范式。',
          ],
          en: [
            'Analyzed information-gain-driven replanning under uncertain prior target belief distributions.',
            'Balanced limited-FoV visibility constraints with safe flight corridor obstacle avoidance.',
            'Connected front-end graph search (A*) with smooth back-end trajectory refinement.',
          ],
        },
        architecture: {
          zh: '先验置信地图 → 有限 FoV 信息增益评估 → 前端启发搜索 + 安全轨迹平滑',
          en: 'Target Belief Grid → Limited-FoV Information Gain → Heuristic Front-End + Smooth Corridor Opt',
        },
      },
      {
        id: 'bayesian-kalman-slam',
        category: 'estimation',
        year: '2024',
        code: 'PRJ-03 // ESTIMATION',
        title: {
          zh: '贝叶斯滤波、卡尔曼滤波与粒子滤波状态估计体系',
          en: 'Bayesian, Kalman & Particle Filtering for Robot State Estimation',
        },
        summary: {
          zh: '系统推导信号滤波、高斯线性卡尔曼滤波（KF）、粒子滤波（PF）与 SLAM 状态估计数学原理，并实现交互式协方差与丢包鲁棒性验证。',
          en: 'Mathematical derivation and interactive simulation of signal filtering, Kalman Filter (KF), Particle Filter (PF), and SLAM state estimation.',
        },
        tags: ['Kalman Filter', 'Particle Filter', 'Bayesian Inference', 'SLAM'],
        highlights: {
          zh: [
            '完整梳理平滑滤波、递推贝叶斯估计、线性卡尔曼增益最优性与协方差传播公式。',
            '对比高斯假设下的 KF 与非高斯多模态场景下的序贯蒙特卡洛（粒子滤波）。',
            '构建网页端实时 4 状态卡尔曼滤波器，支持动态调节噪声矩阵 Q/R 与传感器丢包压测。',
          ],
          en: [
            'Derived recursive Bayesian filtering, optimal Kalman gain, and covariance propagation equations.',
            'Contrasted Gaussian linear/extended KF against non-Gaussian multi-modal Particle Filtering.',
            'Built a live 4-state browser KF testbed with tunable Q/R noise and simulated GPS blackout recovery.',
          ],
        },
        architecture: {
          zh: '运动学预测 (F, Q) → 观测残差与卡尔曼增益 K → Joseph 形式协方差更新 (P)',
          en: 'Kinematic Prediction (F, Q) → Innovation & Optimal Gain K → Joseph-Form Covariance Update (P)',
        },
      },
      {
        id: 'kg-fullstack',
        category: 'systems',
        year: '2023–2026',
        code: 'PRJ-04 // KG & FULL-STACK',
        title: {
          zh: '领域知识图谱建模与高交互全栈可视化系统',
          en: 'Domain Knowledge Graph Modeling & Interactive Full-Stack Systems',
        },
        summary: {
          zh: '结合工业系统工程与软件全栈能力，构建面向复杂工业/科研领域的结构化知识图谱本体、语义推理流程与现代 Web 3D 交互平台。',
          en: 'Combining industrial systems engineering with full-stack development to model domain ontologies, structured knowledge graphs, and 3D WebGL interfaces.',
        },
        tags: ['Knowledge Graph', 'React / Vue', 'Three.js', 'Python / Docker'],
        highlights: {
          zh: [
            '擅长从异构工程文档中抽取实体-关系-属性结构，构建可演化的领域知识图谱。',
            '具备 Python / Java / Node.js / Docker 后端与 React / Vue / Three.js / Flutter 前端一条龙交付能力。',
            '将 3D 工业机械臂数字孪生与算法仿真直接融入零后端浏览器工作台。',
          ],
          en: [
            'Structured entity-relation-attribute ontologies from complex industrial and scientific domains.',
            'Full-stack engineering across Python, Java, Node.js, Docker, React, Vue, Three.js, and Flutter.',
            'Integrated 3D industrial robot arm kinematics and browser physics directly into zero-backend web apps.',
          ],
        },
        architecture: {
          zh: '知识本体抽取与图谱建模 → 算法与服务层 (Python/Docker) → WebGL / React 交互终端',
          en: 'Ontology & KG Modeling → Python / Docker Services → Interactive WebGL / React Client',
        },
      },
    ],
  },
  resume: {
    kicker: { zh: '04 // EDUCATION & TECHNICAL CAPABILITIES', en: '04 // EDUCATION & TECHNICAL CAPABILITIES' },
    title: { zh: '教育履历与技术栈', en: 'Education & Capabilities' },
    timelineTitle: { zh: '成长与学术轨迹', en: 'Academic & Engineering Trajectory' },
    skillsTitle: { zh: '工程与科研能力矩阵', en: 'Technical Capability Matrix' },
    timeline: [
      {
        period: '2024 — PRESENT',
        org: { zh: '北京大学 · 工学院', en: 'Peking University' },
        role: {
          zh: '硕士研究生 · 力学（工业与系统工程）',
          en: 'M.S. Student · Mechanics (Industrial & Systems Engineering)',
        },
        detail: {
          zh: '研究聚焦于知识图谱建模、机器人运动规划与多智能体协同算法设计，探索复杂工程系统的智能决策与可视化交互。',
          en: 'Researching knowledge graph modeling, robotic motion planning, and multi-agent optimization for intelligent engineering systems.',
        },
      },
      {
        period: 'UNDERGRADUATE',
        org: { zh: '北京理工大学', en: 'Beijing Institute of Technology' },
        role: {
          zh: '工业工程与力学工程基础 · 校园与升学内容创作者',
          en: 'Engineering Foundation · Industrial Engineering & Mechanics',
        },
        detail: {
          zh: '打下扎实的数学建模、运筹优化（线性规划）与软件工程基础；撰写《港澳台大学生内地升学指南》并制作校园介绍影像帮助澳门学弟学妹。',
          en: 'Built core foundations in mathematical modeling, linear optimization, and software engineering; authored study guides for Macau students entering mainland universities.',
        },
      },
      {
        period: 'BASE // MACAU SAR',
        org: { zh: '中国澳门特别行政区 · 独立开发者', en: 'Macau SAR · Independent Developer' },
        role: {
          zh: 'ENFP 行动派 · 数码科技、智能家居与全栈探索者',
          en: 'ENFP Builder · Robotics, Smart Home & Full-Stack Explorer',
        },
        detail: {
          zh: '热衷于用工程化思维解决实际问题：从机器人算法仿真、个人博客系统搭建，到日常健身自律与数码硬件折腾。',
          en: 'Passionate about turning engineering ideas into tangible products—spanning robotics simulations, web platforms, smart home automation, and fitness.',
        },
      },
    ],
    skillGroups: [
      {
        code: 'SYS-01',
        title: { zh: '机器人算法与规划', en: 'Robotics & Planning' },
        items: ['A* / RRT* Planning', 'Multi-UAV Coverage', 'Kalman / Particle Filter', 'SLAM', 'Inverse Kinematics', 'MILP / Gurobi'],
      },
      {
        code: 'SYS-02',
        title: { zh: '知识图谱与科学计算', en: 'Knowledge Graph & Modeling' },
        items: ['Knowledge Graph Modeling', 'Python Scientific Stack', 'Linear Optimization', 'Bayesian Estimation', 'Systems Engineering'],
      },
      {
        code: 'SYS-03',
        title: { zh: '全栈开发与 3D Web', en: 'Full-Stack & 3D Web' },
        items: ['React', 'Vue / Pinia', 'Three.js / WebGL', 'Vite / Node.js', 'Java / Flutter', 'Docker / Git'],
      },
    ],
    motto: {
      zh: '“Success is not final, failure is not fatal: it is the courage to continue that counts.”',
      en: '“Success is not final, failure is not fatal: it is the courage to continue that counts.”',
    },
  },
  contact: {
    kicker: { zh: '05 // ESTABLISH UPLINK', en: '05 // ESTABLISH UPLINK' },
    title: { zh: '联系与交流', en: 'Get in Touch' },
    subtitle: {
      zh: '欢迎交流机器人路径规划、具身智能、知识图谱建模或全栈项目合作。',
      en: 'Open to discussions on robotic planning, embodied AI, knowledge graph modeling, and engineering collaborations.',
    },
    copySuccess: { zh: '已复制邮箱', en: 'Email Copied' },
    copyBtn: { zh: '复制邮箱', en: 'Copy Email' },
    backTop: { zh: '返回机械臂实验室 ↑', en: 'Back to Arm Lab ↑' },
    email: '8800niko@gmail.com',
    github: 'https://github.com/NikoShawn',
    bilibili: 'https://space.bilibili.com/261712509',
    location: { zh: '北京（北京大学） / 中国澳门', en: 'Beijing (PKU) / Macau SAR' },
  },
};
