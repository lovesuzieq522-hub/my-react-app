# RN Node Home App

这是一个前后端分离的 App 项目:
- `apps/mobile`: React Native / Expo 前端
- `server`: Node.js / Express 后端
- `MongoDB`: 保存用户、Refresh Token 哈希和主页自定义模块

## 已实现功能
- 注册:前端提交邮箱/手机号 + 用户名 + 密码,后端用 bcrypt 哈希密码后入库
- 登录:支持**邮箱 / 手机号 / 用户名**任一凭证 + 密码,后端校验密码并签发 Access Token,把 Refresh Token 写入 HttpOnly Cookie
- Token 刷新:Access Token 过期时,Axios 拦截器自动调用 `/api/auth/refresh` 静默刷新
- 主页模块:登录后展示默认入口和 MongoDB 中保存的自定义模块
- 上传模块:填写项目名称,从 Ionicons 图标库中选择图标,保存后回主页可见
- 退出登录:二次确认后撤销当前 Refresh Token 并清 Cookie

## 启动 MongoDB

本地需要先启动 MongoDB,默认连接地址:
```
mongodb://127.0.0.1:27017/rn_node_home_app
```

如果你的 MongoDB 地址不同,修改:
```
server/.env
```

## 安装依赖

```bash
cd /d D:\项目\rn-node-home-app
npm run install:all
```

## 启动后端

```bash
cd /d D:\项目\rn-node-home-app\server
npm run dev
```

成功后会看到:
```
MongoDB connected
Server is running at http://localhost:3000
```

## 启动前端

```bash
cd /d D:\项目\rn-node-home-app\apps\mobile
npx.cmd expo start --lan --clear
```

Web 端按 `w`。手机 Expo Go 需要和电脑在同一 Wi-Fi。
手机真机调试后端接口时,请在:
```
apps/mobile/.env
```

写入电脑局域网 IP:
```
EXPO_PUBLIC_API_BASE_URL=http://你的电脑IP:3000
```

## 排错:无法连接后端服务

1. 确认后端进程在跑:看终端有没有 `Server is running at http://localhost:3000`,或浏览器访问 `http://localhost:3000/` 看到 JSON。
2. 确认手机和电脑在同一 Wi-Fi。
3. 用 `ipconfig`(Windows)/ `ifconfig`(macOS) 看电脑当前的局域网 IP,把它写到 `apps/mobile/.env` 的 `EXPO_PUBLIC_API_BASE_URL`,改完重启 Expo(`--clear`)。
4. 先在手机浏览器里访问 `http://电脑IP:3000/`,能开就说明网络通;不能开多半是 Windows 防火墙拦截 3000 端口,需要放行 `node.exe` 或 3000 端口。
5. Expo Web 走 `Platform.OS === "web"` 分支,会用 `http://localhost:3000`,只在浏览器和后端同机时可用。
