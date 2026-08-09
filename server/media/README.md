# 视频模块本地存储

- `videos/`: 把 mp4 / mov / mkv 等原始视频文件丢进去,后端启动会自动扫描并切片为 HLS
- `hls/`: 自动生成的 HLS 切片目录,无需手动改
- `thumbs/`: 自动生成的封面图,无需手动改
- `torrents/`: 磁力播放临时缓存（按会话目录，过期会清理）
- `downloads/`: 「保存到服务器本地」导出的文件

视频元数据存放在 MongoDB `videos` 集合,缺失文件会标记 `missing=true`。
