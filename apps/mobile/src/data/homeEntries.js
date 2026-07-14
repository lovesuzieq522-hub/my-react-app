// 主页入口先放在本地数据里，方便你不懂 React Native 时也能快速改。
// 后续接后端时，可以把这个数组换成接口返回的数据。
export const homeEntries = [
  {
    id: "profile",
    title: "个人中心",
    description: "管理个人资料、账号信息和基础设置。",
    icon: "person-circle-outline",
    color: "#2563eb"
  },
  {
    id: "messages",
    title: "消息通知",
    description: "查看系统通知、提醒和待处理事项。",
    icon: "notifications-outline",
    color: "#16a34a"
  },
  {
    id: "tools",
    title: "功能工具",
    description: "后续可以把常用小工具集中放在这里。",
    icon: "construct-outline",
    color: "#f97316"
  },
  {
    id: "more",
    title: "更多功能",
    description: "预留扩展入口，方便以后继续增加模块。",
    icon: "grid-outline",
    color: "#7c3aed"
  }
];

